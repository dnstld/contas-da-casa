import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CurrentProfile } from '@/profile/currentProfile';
import { FinanceFilters, FinanceNavbar } from './chrome';
import { Categories } from './categories';
import {
  readCashFlowHistory,
  readItemUsage,
  readTransactions,
  readWalletData,
  readWallets,
} from './data';
import { FinanceLoading } from './loading';
import {
  periodRange,
  viewLabels,
  walletMembers,
  type Category,
  type CategoryItem,
  type Period,
  type Transaction,
  type View,
  type Wallet,
} from './model';
import { FinanceOverview } from './overview';
import { FinanceState, LoadError } from './state';
import { TransactionForm } from './transaction-form';
import { Totals, TotalsSkeleton, TransactionList } from './transactions';
import { useOnline, useResource } from './use-resource';
import { Wallets } from './wallets';

function upsert<T extends { id: string }>(rows: T[], row: T) {
  return [...rows.filter(({ id }) => id !== row.id), row];
}

export function FinanceWorkspace({
  client,
  userId,
  account,
  profile,
  connected = true,
  accountIsCurrent,
}: {
  client: SupabaseClient;
  userId: string;
  account: ReactNode;
  profile: CurrentProfile | null;
  connected?: boolean;
  accountIsCurrent: () => boolean;
}) {
  const online = useOnline() && connected;
  const [view, setView] = useState<View>('transactions');
  const [period, setPeriod] = useState<Period>('month');
  const [access, setAccess] = useState({ online, epoch: 0 });
  if (access.online !== online) setAccess({ online, epoch: access.epoch + 1 });
  const [selected, setSelected] = useState<string>();
  const list = useResource(
    `${userId}:${access.epoch}`,
    online,
    useCallback((signal) => readWallets(client, userId, signal), [client, userId]),
    { fresh: true, timeout: 10_000 },
  );
  const { retry: revalidateAccess, poll: pollAccess } = list;
  const wallets = list.data ?? [];
  const active = wallets.find((wallet) => wallet.id === selected) ?? wallets[0];
  const range = periodRange(period);
  const { start, end } = range;
  const activeId = active?.id;
  const walletKey = active ? `${access.epoch}:${active.id}:${active.memberIds.join(',')}` : null;
  const details = useResource(
    walletKey,
    online,
    useCallback(
      (signal) =>
        activeId
          ? readWalletData(client, activeId, signal)
          : Promise.reject(new Error('Nenhuma carteira selecionada.')),
      [activeId, client],
    ),
  );
  const members = active && details.data && walletMembers(active, details.data.members, profile);
  const transactions = useResource(
    walletKey ? `${walletKey}:${start}:${end}` : null,
    online,
    useCallback(
      (signal) =>
        activeId
          ? readTransactions(client, activeId, { start, end }, signal)
          : Promise.reject(new Error('Nenhuma carteira selecionada.')),
      [activeId, client, start, end],
    ),
    { fresh: true },
  );
  const history = useResource(
    walletKey,
    online,
    useCallback(
      (signal) =>
        activeId
          ? readCashFlowHistory(client, activeId, signal)
          : Promise.reject(new Error('Nenhuma carteira selecionada.')),
      [activeId, client],
    ),
    { enabled: view === 'overview', fresh: true, reuse: true },
  );
  // Keeps an open draft's category ranking steady while the list reloads after a save.
  const [rankedRows, setRankedRows] = useState<Transaction[]>([]);
  if (transactions.data && transactions.data !== rankedRows) setRankedRows(transactions.data);
  const opener = useRef<HTMLElement | null>(null);
  const [draft, setDraft] = useState<{
    wallet: Wallet;
    current?: Transaction;
  }>();
  const [needsItemUsage, setNeedsItemUsage] = useState(false);
  const draftRevoked =
    draft && list.data && !wallets.some((wallet) => wallet.id === draft.wallet.id);
  if (draftRevoked) setDraft(undefined);
  const visibleDraft = draftRevoked ? undefined : draft;
  const itemUsage = useResource(
    walletKey,
    online,
    useCallback(
      (signal) =>
        activeId
          ? readItemUsage(client, activeId, signal)
          : Promise.reject(new Error('Nenhuma carteira selecionada.')),
      [activeId, client],
    ),
    { enabled: !!visibleDraft && needsItemUsage, fresh: true, reuse: true },
  );
  const invalidateHistory = history.retry;
  const invalidateItemUsage = itemUsage.retry;
  useEffect(() => {
    if (!online) return;
    const refreshOnForeground = () => {
      if (document.visibilityState !== 'visible') return;
      revalidateAccess();
      invalidateHistory();
      invalidateItemUsage();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') pollAccess();
    }, 30_000);
    window.addEventListener('focus', refreshOnForeground);
    document.addEventListener('visibilitychange', refreshOnForeground);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshOnForeground);
      document.removeEventListener('visibilitychange', refreshOnForeground);
    };
  }, [online, revalidateAccess, pollAccess, invalidateHistory, invalidateItemUsage]);

  const closeDraft = () => {
    setDraft(undefined);
    requestAnimationFrame(() => opener.current?.focus());
  };

  function edit(current?: Transaction) {
    if (!online || !active || !details.data || !transactions.data) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setNeedsItemUsage(!!current);
    setDraft({ wallet: active, current });
  }

  function navigate(next: View) {
    if (next === 'transactions' && view !== 'transactions' && view !== 'overview') {
      setPeriod('month');
    }
    setView(next);
  }

  function selectWallet(id: string) {
    setDraft(undefined);
    setSelected(id);
  }

  function updateWallets(id?: string) {
    if (id) setSelected(id);
    list.retry();
  }

  const loadingWallets = online && !list.error && !list.data;
  const loadingRecords =
    online &&
    !!active &&
    !details.error &&
    !transactions.error &&
    (!details.data || !transactions.data);
  const unavailable = !online ? (
    <FinanceState
      kind="offline"
      title="Você está offline"
      description="Sua sessão continua aberta. Reconecte-se para carregar dados e salvar alterações."
    />
  ) : list.error ? (
    <LoadError retry={list.retry} />
  ) : !list.data ? (
    <FinanceLoading message="Carregando carteiras…" view={view} />
  ) : !active ? (
    <FinanceState
      title="Nenhuma carteira"
      description="Crie uma carteira para começar a registrar suas transações."
      action={{ label: 'Gerenciar carteiras', run: () => navigate('wallets') }}
    />
  ) : details.error ? (
    <LoadError retry={details.retry} />
  ) : transactions.error ? (
    <LoadError retry={transactions.retry} />
  ) : !details.data || !transactions.data ? (
    <FinanceLoading message="Carregando registros…" view={view} />
  ) : null;

  const ready = online && active && details.data && transactions.data;
  function refreshTransactions() {
    details.retry();
    transactions.retry();
    invalidateHistory();
    invalidateItemUsage();
  }

  function saveCategory(category: Category) {
    if (!accountIsCurrent()) return;
    details.update((data) => ({ ...data, categories: upsert(data.categories, category) }));
  }

  function saveItem(item: CategoryItem) {
    details.update((data) => ({ ...data, items: upsert(data.items, item) }));
  }

  function removeItem(itemId: string) {
    details.update((data) => ({ ...data, items: data.items.filter(({ id }) => id !== itemId) }));
  }

  return (
    <div className="finance-shell flex h-dvh min-h-0 flex-col overflow-clip bg-background">
      <FinanceNavbar view={view} onNavigate={navigate} onAdd={() => edit()} canAdd={!!ready} />
      <FinanceFilters
        view={view}
        wallets={wallets}
        active={active}
        onWallet={selectWallet}
        period={period}
        onPeriod={setPeriod}
        firstYear={details.data?.firstYear ?? new Date().getFullYear()}
      />
      <main
        className="finance-column flex min-h-0 flex-1 flex-col pt-4"
        aria-label={viewLabels[view]}
        data-view={view}
      >
        {view === 'overview' && <h1 className="mb-3 shrink-0 text-2xl font-bold">Visão geral</h1>}
        {view === 'transactions' && ready && (
          <Totals
            rows={transactions.data!}
            categories={details.data!.categories}
            currency={active.currency}
          />
        )}
        {view === 'transactions' && (loadingWallets || loadingRecords) && <TotalsSkeleton />}
        {view === 'account' ? (
          account
        ) : view === 'wallets' ? (
          <Wallets
            wallets={online ? wallets : []}
            activeId={activeId}
            activeMembers={members}
            profile={profile}
            userId={userId}
            client={client}
            online={online && !!list.data}
            status={!online || list.error || !list.data ? unavailable : null}
            onSelect={selectWallet}
            change={updateWallets}
            onMemberRemoved={(walletId, memberId) => {
              list.update((wallets) =>
                wallets.map((wallet) =>
                  wallet.id === walletId
                    ? { ...wallet, memberIds: wallet.memberIds.filter((id) => id !== memberId) }
                    : wallet,
                ),
              );
            }}
          />
        ) : view === 'overview' ? (
          online && active && details.data ? (
            <FinanceOverview
              key={active.id}
              rows={transactions.data}
              categories={details.data.categories}
              currency={active.currency}
              range={range}
              history={history.data}
              periodError={
                transactions.error ? <LoadError retry={transactions.retry} /> : undefined
              }
              historyError={history.error ? <LoadError retry={history.retry} /> : undefined}
            />
          ) : (
            unavailable
          )
        ) : view === 'transactions' ? (
          <>
            {unavailable ??
              (transactions.data?.length === 0 && (
                <FinanceState
                  title="Nenhuma transação no período"
                  description="Registre uma transação ou escolha outro período."
                  action={{
                    label: 'Nova transação',
                    run: () => edit(),
                    className: 'hidden md:flex',
                  }}
                />
              ))}
            {active && details.data && (
              <TransactionList
                key={`${active.id}:${start}:${end}`}
                rows={ready ? transactions.data : undefined}
                categories={details.data.categories}
                currency={active.currency}
                members={members!}
                showMembers={active.memberIds.length > 1}
                showDayTotals
                onEdit={edit}
              />
            )}
          </>
        ) : (
          (unavailable ??
          (ready && (
            <Categories
              key={active.id}
              categories={details.data!.categories}
              items={details.data!.items}
              wallet={active}
              client={client}
              online={online}
              accountIsCurrent={accountIsCurrent}
              rows={transactions.data!}
              members={members!}
              period={period}
              onCategorySaved={saveCategory}
              onItemSaved={saveItem}
              onItemRemoved={removeItem}
            />
          )))
        )}
      </main>
      {visibleDraft && (
        <TransactionForm
          current={visibleDraft.current}
          categories={details.data?.categories ?? []}
          items={details.data?.items ?? []}
          members={online ? (members ?? []) : []}
          wallet={active ?? visibleDraft.wallet}
          userId={userId}
          online={online}
          authorized={
            visibleDraft.wallet.id === activeId &&
            !!members?.some((member) => member.user_id === userId)
          }
          accountIsCurrent={accountIsCurrent}
          client={client}
          rankedRows={rankedRows}
          itemUsage={itemUsage.data}
          onItemUsageNeeded={() => setNeedsItemUsage(true)}
          close={closeDraft}
          onSaved={refreshTransactions}
          onCategorySaved={saveCategory}
          onItemSaved={saveItem}
          onMembershipChanged={revalidateAccess}
        />
      )}
    </div>
  );
}
