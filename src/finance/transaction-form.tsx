import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CircleCheck,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  TriangleAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldTitle } from '@/components/ui/field';
import { Form, FormField } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { QuickPick } from '@/components/ui/quick-pick';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { KindTabs } from './categories';
import { CurrencyField } from './currency-input';
import { QuickDateField } from './date-field';
import { checked, readDuplicates, saveCategory, saveCategoryItem } from './data';
import {
  dateKey,
  dayLabel,
  itemNameLimit,
  memberName,
  money,
  transactionDescriptionLimit,
  type Category,
  type CategoryItem,
  type Kind,
  type Member,
  type Transaction,
  type Wallet,
} from './model';
import { FinanceState } from './state';
import { TransactionList } from './transactions';

const starters = {
  expense: ['Mercado', 'Alimentação', 'Transporte', 'Moradia', 'Saúde'],
  income: ['Salário', 'Reembolso', 'Freelance', 'Investimentos'],
};
const categoryNameLimit = 40;
const categoryQuickPickLimit = 6;
const itemQuickPickLimit = 5;
const itemSearchLimit = 8;

function filterName(name: string) {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR');
}

function lower(name: string) {
  return name.toLocaleLowerCase('pt-BR');
}

type Draft = {
  kind: Kind;
  categoryId: string;
  itemId: string | null;
  day: string;
  amount: number;
  description: string;
};

export function TransactionForm({
  current,
  categories,
  items,
  members,
  wallet,
  userId,
  online,
  authorized,
  accountIsCurrent,
  client,
  rankedRows,
  itemUsage,
  onItemUsageNeeded,
  close,
  onSaved,
  onCategorySaved,
  onItemSaved,
  onMembershipChanged,
}: {
  current?: Transaction;
  categories: Category[];
  items: CategoryItem[];
  members: Member[];
  wallet: Wallet;
  userId: string;
  online: boolean;
  authorized: boolean;
  accountIsCurrent: () => boolean;
  client: SupabaseClient;
  rankedRows: Transaction[];
  itemUsage?: ReadonlyMap<string, number>;
  onItemUsageNeeded: () => void;
  close: () => void;
  onSaved: () => void;
  onCategorySaved: (category: Category) => void;
  onItemSaved: (item: CategoryItem) => void;
  onMembershipChanged: () => void;
}) {
  const [baseline, setBaseline] = useState<Draft>(() => ({
    kind: categories.find((category) => category.id === current?.category_id)?.type ?? 'expense',
    categoryId: current?.category_id ?? '',
    itemId: current?.category_item_id ?? null,
    day: current?.occurred_at ?? dateKey(new Date()),
    amount: current?.amount_cents ?? 0,
    description: current?.description ?? '',
  }));
  const [kind, setKind] = useState(baseline.kind);
  const [categoryId, setCategoryId] = useState(baseline.categoryId);
  const [itemId, setItemId] = useState(baseline.itemId);
  const [day, setDay] = useState(baseline.day);
  const [amount, setAmount] = useState(baseline.amount);
  const [description, setDescription] = useState(baseline.description);
  const [chosenBeneficiary, setBeneficiary] = useState<string | null>();
  const beneficiary =
    chosenBeneficiary === undefined
      ? (current?.on_behalf_of ?? current?.created_by ?? userId)
      : chosenBeneficiary;
  const unavailableBeneficiary =
    online &&
    !!chosenBeneficiary &&
    !members.some((member) => member.user_id === chosenBeneficiary);
  const departedHistoricalBeneficiary =
    online &&
    !!current?.on_behalf_of &&
    !members.some((member) => member.user_id === current.on_behalf_of);
  const historicalBeneficiary = departedHistoricalBeneficiary && chosenBeneficiary === undefined;
  const [categorySearch, setCategorySearch] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<{
    key: string;
    rows: Transaction[];
    again: boolean;
  } | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [intent, setIntent] = useState<'save' | 'again' | 'delete'>('save');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<
    | 'failed'
    | 'conflict'
    | 'beneficiary'
    | 'category-exists'
    | 'delete-failed'
    | 'delete-denied'
    | null
  >(null);
  const [creationId, setCreationId] = useState(() => crypto.randomUUID());
  const pending = useRef(false);
  const activeWrite = useRef<AbortController | null>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const categoryField = useRef<HTMLDivElement>(null);
  const duplicateNotice = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const cancel = () => activeWrite.current?.abort();
    window.addEventListener('offline', cancel);
    return () => {
      window.removeEventListener('offline', cancel);
      cancel();
    };
  }, [online, authorized]);

  const dirty =
    kind !== baseline.kind ||
    categoryId !== baseline.categoryId ||
    itemId !== baseline.itemId ||
    day !== baseline.day ||
    amount !== baseline.amount ||
    description !== baseline.description ||
    chosenBeneficiary !== undefined;
  const category = categories.find((value) => value.id === categoryId);
  const duplicateKey = `${categoryId}|${day}|${amount}`;
  const visibleDuplicates = duplicates?.key === duplicateKey ? duplicates : null;
  useLayoutEffect(() => {
    if (visibleDuplicates) duplicateNotice.current?.scrollIntoView?.({ block: 'nearest' });
  }, [visibleDuplicates]);

  const categoryUsage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rankedRows) {
      counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
    }
    return counts;
  }, [rankedRows]);
  const matchingCategories = useMemo(
    () =>
      categories
        .filter((value) => value.type === kind && !value.archived_at)
        .sort(
          (a, b) =>
            (categoryUsage.get(b.id) ?? 0) - (categoryUsage.get(a.id) ?? 0) ||
            a.name.localeCompare(b.name, 'pt-BR'),
        ),
    [categories, kind, categoryUsage],
  );
  const matchingItems = useMemo(
    () =>
      items
        .filter((value) => value.category_id === categoryId && !value.archived_at)
        .sort(
          (a, b) =>
            (itemUsage?.get(b.id) ?? 0) - (itemUsage?.get(a.id) ?? 0) ||
            a.name.localeCompare(b.name, 'pt-BR'),
        ),
    [items, categoryId, itemUsage],
  );

  // Category chips: the most used ones, plus the selection when it is not among them.
  const topCategories = matchingCategories.slice(0, categoryQuickPickLimit);
  const categoryChips =
    category && !topCategories.includes(category) ? [...topCategories, category] : topCategories;
  const searchName = (categorySearch ?? '').trim();
  const searchQuery = filterName(searchName);
  const searchResults =
    categorySearch === null
      ? []
      : matchingCategories.filter((value) => filterName(value.name).includes(searchQuery));
  const archivedResults =
    categorySearch !== null && searchQuery
      ? categories.filter(
          (value) =>
            value.type === kind &&
            value.archived_at &&
            filterName(value.name).includes(searchQuery),
        )
      : [];
  const exactCategory = searchQuery
    ? categories.find((value) => value.type === kind && filterName(value.name) === searchQuery)
    : undefined;
  const canCreateCategory =
    !!searchName && !exactCategory && searchName.length <= categoryNameLimit;

  // Description suggestions follow what is typed, or show the most used ones.
  const linkedItem = items.find((value) => value.id === itemId);
  const typed = description.trim();
  const typedName = lower(typed);
  const searchingItems = !!typedName && !itemId;
  // Offer to save or restore a suggestion only for text typed in this draft.
  const offerSuggestion = searchingItems && description !== baseline.description;
  const topItems = matchingItems.slice(0, itemQuickPickLimit);
  const itemChips = !categoryId
    ? []
    : searchingItems
      ? matchingItems
          .filter((value) => lower(value.name).includes(typedName))
          .slice(0, itemSearchLimit)
      : linkedItem && !topItems.includes(linkedItem)
        ? [...topItems, linkedItem]
        : topItems;
  const exactItem =
    searchingItems && categoryId
      ? items.find((value) => value.category_id === categoryId && lower(value.name) === typedName)
      : undefined;

  const complete = !!category && amount > 0 && !!day;
  const amountError = attempted && amount <= 0 ? 'Informe um valor.' : undefined;
  const categoryError = attempted && !category ? 'Escolha uma categoria.' : undefined;
  const canSubmit =
    online && authorized && !busy && !unavailableBeneficiary && !historicalBeneficiary;
  const canDelete = online && authorized && !busy;
  const showSaved = savedCount > 0 && !dirty;

  function changeKind(value: Kind) {
    setKind(value);
    setCategoryId('');
    setItemId(null);
    setCategorySearch(null);
  }
  function selectCategory(value: Category) {
    onItemUsageNeeded();
    if (value.id !== categoryId) setItemId(null);
    setCategoryId(value.id);
    setCategorySearch(null);
    setError(null);
  }
  function selectItem(value: CategoryItem) {
    setItemId(value.id);
    setDescription(value.name);
    if (!amount && value.default_amount_cents) setAmount(value.default_amount_cents);
    setError(null);
  }
  function changeDescription(value: string) {
    setDescription(value);
    if (itemId && value.trim() !== linkedItem?.name) setItemId(null);
  }
  function createCategory(name: string) {
    void run(async (signal) => {
      const saved = await saveCategory(client, wallet.id, { name, type: kind }, signal);
      if (!canWrite(signal)) return;
      onCategorySaved(saved);
      selectCategory(saved);
    });
  }
  function restoreCategory(value: Category) {
    void run(async (signal) => {
      const restored = await saveCategory(
        client,
        wallet.id,
        { archived_at: null },
        signal,
        value.id,
      );
      if (!canWrite(signal)) return;
      onCategorySaved(restored);
      selectCategory(restored);
    });
  }
  function saveSuggestedItem() {
    void run(async (signal) => {
      const saved = await saveCategoryItem(
        client,
        wallet.id,
        categoryId,
        exactItem ? { archived_at: null } : { name: typed, recurrence: 'none' },
        signal,
        exactItem?.id,
      );
      if (!canWrite(signal)) return;
      onItemSaved(saved);
      selectItem(saved);
    });
  }
  function canWrite(signal?: AbortSignal) {
    return (
      online && authorized && navigator.onLine !== false && accountIsCurrent() && !signal?.aborted
    );
  }
  async function run(
    action: (signal: AbortSignal) => Promise<void>,
    failure: 'failed' | 'delete-failed' = 'failed',
  ) {
    if (!canWrite() || pending.current) return;
    const controller = new AbortController();
    activeWrite.current = controller;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await action(controller.signal);
    } catch (cause) {
      if (controller.signal.aborted) return;
      const message =
        cause && typeof cause === 'object' && 'message' in cause ? cause.message : undefined;
      const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
      if (message === 'on_behalf_of must be a member of the wallet') {
        setError('beneficiary');
        onMembershipChanged();
      } else if (message === 'web_transaction_retry_conflict') {
        setError('conflict');
      } else if (message === 'web_transaction_delete_denied') {
        setError('delete-denied');
      } else {
        setError(code === '23505' ? 'category-exists' : failure);
      }
    } finally {
      activeWrite.current = null;
      pending.current = false;
      setBusy(false);
    }
  }
  function startNext() {
    const next: Draft = { kind, categoryId: '', itemId: null, day, amount: 0, description: '' };
    setBaseline(next);
    setCategoryId('');
    setItemId(null);
    setAmount(0);
    setDescription('');
    setBeneficiary(undefined);
    setDuplicates(null);
    setAttempted(false);
    setCategorySearch(null);
    setCreationId(crypto.randomUUID());
    setSavedCount((count) => count + 1);
    requestAnimationFrame(() => amountInput.current?.focus());
  }
  function save({ confirmed = false, again = false } = {}) {
    if (!canSubmit) return;
    if (!complete) {
      setAttempted(true);
      if (amount <= 0) amountInput.current?.focus();
      else categoryField.current?.querySelector<HTMLElement>('input, button')?.focus();
      return;
    }
    setIntent(again ? 'again' : 'save');
    void run(async (signal) => {
      if (!current && !confirmed) {
        const matches = (
          await readDuplicates(client, wallet.id, categoryId, day, amount, signal)
        ).filter((value) => value.id !== creationId);
        if (!canWrite(signal)) return;
        if (matches.length) {
          setDuplicates({ key: duplicateKey, rows: matches, again });
          return;
        }
      }
      if (!canWrite(signal)) return;
      const transactionId = current?.id ?? creationId;
      const saved = checked(
        await client
          .rpc('save_web_transaction', {
            p_expected_actor: userId,
            p_transaction_id: transactionId,
            p_wallet_id: wallet.id,
            p_edit: !!current,
            p_draft: {
              category_id: categoryId,
              occurred_at: day,
              amount_cents: amount,
              description: description.trim(),
              category_item_id: itemId,
              ...(!current || chosenBeneficiary !== undefined
                ? {
                    on_behalf_of:
                      beneficiary === (current ? current.created_by : userId) ? null : beneficiary,
                  }
                : {}),
            },
          })
          .abortSignal(signal),
      );
      if (!canWrite(signal)) return;
      if (saved !== transactionId) throw new Error('Transação indisponível.');
      onSaved();
      if (again) startNext();
      else close();
    });
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    save();
  }
  function deleteTransaction() {
    if (!current || !canDelete) return;
    setIntent('delete');
    void run(async (signal) => {
      const deleted = checked(
        await client
          .rpc('delete_web_transaction', {
            p_expected_actor: userId,
            p_transaction_id: current.id,
            p_wallet_id: wallet.id,
          })
          .abortSignal(signal),
      );
      if (!canWrite(signal)) return;
      if (deleted !== current.id) throw new Error('Transação indisponível.');
      onSaved();
      close();
    }, 'delete-failed');
  }
  function requestClose() {
    if (pending.current) return;
    if (dirty) setConfirmDiscard(true);
    else close();
  }

  if (online && !authorized) return null;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <SheetContent
        onOpenAutoFocus={(event) => {
          if (current) return;
          event.preventDefault();
          amountInput.current?.focus();
        }}
        onEscapeKeyDown={(event) => {
          if (categorySearch === null) return;
          event.preventDefault();
          setCategorySearch(null);
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <SheetHeader className="flex-row items-start justify-between gap-2 text-left sm:text-left">
          <div className="grid gap-1">
            <SheetTitle>{current ? 'Editar transação' : 'Nova transação'}</SheetTitle>
            <SheetDescription>{wallet.name}</SheetDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mt-2.5 -mr-2.5 size-11 rounded-full text-muted-foreground"
            aria-label="Fechar"
            disabled={busy}
            onClick={requestClose}
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        </SheetHeader>
        {!online && (
          <Alert role="status">
            <WifiOff aria-hidden="true" />
            <AlertDescription>
              Você está offline. Reconecte-se para salvar alterações.
            </AlertDescription>
          </Alert>
        )}
        <Form onSubmit={submit} className="gap-5">
          <KindTabs value={kind} noun fullWidth onChange={changeKind} />
          <CurrencyField
            id="transaction-amount"
            label="Valor"
            size="lg"
            currency={wallet.currency}
            value={amount}
            error={amountError}
            inputRef={amountInput}
            onChange={setAmount}
          />
          <Field ref={categoryField}>
            <FieldTitle id="transaction-category-label">Categoria</FieldTitle>
            {categorySearch === null ? (
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-labelledby="transaction-category-label"
                aria-describedby={categoryError ? 'transaction-category-error' : undefined}
              >
                {categoryChips.map((value) => (
                  <QuickPick
                    key={value.id}
                    selected={categoryId === value.id}
                    onClick={() => selectCategory(value)}
                  >
                    {value.name}
                  </QuickPick>
                ))}
                {!matchingCategories.length &&
                  starters[kind].map((value) => (
                    <QuickPick
                      key={value}
                      disabled={!online || busy}
                      aria-label={`Criar categoria ${value}`}
                      onClick={() => createCategory(value)}
                    >
                      <Plus aria-hidden="true" />
                      {value}
                    </QuickPick>
                  ))}
                <QuickPick
                  className="text-muted-foreground"
                  aria-label={
                    matchingCategories.length > categoryQuickPickLimit
                      ? `Todas as categorias (${matchingCategories.length})`
                      : 'Nova categoria'
                  }
                  onClick={() => setCategorySearch('')}
                >
                  {matchingCategories.length > categoryQuickPickLimit ? (
                    <>
                      <Search aria-hidden="true" />
                      Todas ({matchingCategories.length})
                    </>
                  ) : (
                    <>
                      <Plus aria-hidden="true" />
                      Nova
                    </>
                  )}
                </QuickPick>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      autoFocus
                      aria-label="Buscar categoria"
                      placeholder="Buscar ou criar"
                      className="pl-9"
                      autoComplete="off"
                      enterKeyHint="go"
                      maxLength={categoryNameLimit}
                      value={categorySearch}
                      onChange={(event) => setCategorySearch(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        if (searchResults[0]) selectCategory(searchResults[0]);
                        else if (archivedResults[0]) restoreCategory(archivedResults[0]);
                        else if (canCreateCategory && online) createCategory(searchName);
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 rounded-full"
                    aria-label="Fechar busca de categoria"
                    onClick={() => setCategorySearch(null)}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="Resultados da busca de categoria"
                >
                  {searchResults.map((value) => (
                    <QuickPick
                      key={value.id}
                      selected={categoryId === value.id}
                      onClick={() => selectCategory(value)}
                    >
                      {value.name}
                    </QuickPick>
                  ))}
                  {archivedResults.map((value) => (
                    <QuickPick
                      key={value.id}
                      className="text-muted-foreground"
                      disabled={!online || busy}
                      aria-label={`Restaurar ${value.name}`}
                      onClick={() => restoreCategory(value)}
                    >
                      <RotateCcw aria-hidden="true" />
                      {value.name} · restaurar
                    </QuickPick>
                  ))}
                  {canCreateCategory && (
                    <QuickPick
                      className="border-dashed"
                      disabled={!online || busy}
                      onClick={() => createCategory(searchName)}
                    >
                      <Plus aria-hidden="true" />
                      Criar “{searchName}”
                    </QuickPick>
                  )}
                </div>
                {!searchName && !matchingCategories.length && (
                  <FieldDescription>Digite o nome da nova categoria.</FieldDescription>
                )}
              </>
            )}
            {categoryError && (
              <FieldError id="transaction-category-error">{categoryError}</FieldError>
            )}
          </Field>
          <FormField id="transaction-description" label="Descrição (opcional)">
            <Input
              id="transaction-description"
              placeholder="Para quê?"
              autoComplete="off"
              enterKeyHint="done"
              maxLength={transactionDescriptionLimit}
              value={description}
              onChange={(event) => changeDescription(event.target.value)}
            />
            {!categoryId ? (
              <FieldDescription>Escolha a categoria para ver sugestões.</FieldDescription>
            ) : (
              (!!itemChips.length ||
                (offerSuggestion && (!exactItem || exactItem.archived_at))) && (
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label={`Sugestões de ${category?.name ?? 'descrição'}`}
                >
                  {itemChips.map((value) => (
                    <QuickPick
                      key={value.id}
                      selected={itemId === value.id}
                      onClick={() => selectItem(value)}
                    >
                      {value.name}
                    </QuickPick>
                  ))}
                  {offerSuggestion && !exactItem && (
                    <QuickPick
                      className="border-dashed"
                      disabled={!online || busy || typed.length > itemNameLimit}
                      onClick={saveSuggestedItem}
                    >
                      <Save aria-hidden="true" />
                      <span className="truncate">Salvar “{typed}” como sugestão</span>
                    </QuickPick>
                  )}
                  {offerSuggestion && exactItem?.archived_at && (
                    <QuickPick
                      className="border-dashed"
                      disabled={!online || busy}
                      onClick={saveSuggestedItem}
                    >
                      <RotateCcw aria-hidden="true" />
                      Desarquivar “{exactItem.name}”
                    </QuickPick>
                  )}
                </div>
              )
            )}
            {offerSuggestion && !exactItem && typed.length > itemNameLimit && (
              <FieldDescription>
                Sugestões podem ter até {itemNameLimit} caracteres.
              </FieldDescription>
            )}
          </FormField>
          <QuickDateField id="transaction-date" label="Data" value={day} onChange={setDay} />
          {(members.length > 1 || unavailableBeneficiary || departedHistoricalBeneficiary) && (
            <Field>
              <FieldTitle id="transaction-beneficiary-label">Em nome de</FieldTitle>
              {unavailableBeneficiary && (
                <p role="alert">
                  O beneficiário selecionado saiu da carteira. Selecione um participante atual.
                </p>
              )}
              {historicalBeneficiary && (
                <p role="status">
                  O beneficiário original saiu da carteira. Para salvar, escolha um participante
                  atual ou remova a atribuição.
                </p>
              )}
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-labelledby="transaction-beneficiary-label"
              >
                {current && (departedHistoricalBeneficiary || unavailableBeneficiary) && (
                  <QuickPick
                    onClick={() => {
                      setBeneficiary(null);
                      setError(null);
                    }}
                  >
                    Remover beneficiário
                  </QuickPick>
                )}
                {members.map((value) => (
                  <QuickPick
                    key={value.user_id}
                    selected={beneficiary === value.user_id}
                    onClick={() => {
                      setBeneficiary(value.user_id);
                      setError(null);
                    }}
                  >
                    {value.user_id === userId ? 'Eu' : memberName(value)}
                  </QuickPick>
                ))}
              </div>
            </Field>
          )}
          {visibleDuplicates && (
            <div
              ref={duplicateNotice}
              role="alert"
              className="grid scroll-mb-32 gap-2 rounded-xl border border-amber-300/40 bg-amber-950/40 p-3"
            >
              <div className="flex gap-2">
                <TriangleAlert
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0 text-amber-300"
                />
                <div>
                  <h3 className="font-semibold text-amber-200">Possível duplicidade</h3>
                  <p className="text-sm text-amber-100/80">
                    Já existe um registro com a mesma data, categoria e valor. Mude algum campo ou
                    salve mesmo assim.
                  </p>
                </div>
              </div>
              <TransactionList
                rows={visibleDuplicates.rows}
                categories={categories}
                currency={wallet.currency}
                members={members}
                showMembers={wallet.memberIds.length > 1}
              />
            </div>
          )}
          <div className="sheet-footer grid gap-3">
            {error && (
              <FinanceState
                kind="error"
                title="Não foi possível concluir"
                description={
                  error === 'conflict'
                    ? 'Já existe uma versão salva desta transação. Feche o rascunho e abra a transação na lista para alterá-la.'
                    : error === 'beneficiary'
                      ? 'A lista de participantes mudou. Confira o beneficiário e tente novamente.'
                      : error === 'category-exists'
                        ? 'Já existe uma categoria com esse nome. Procure por ela na busca.'
                        : error === 'delete-denied'
                          ? 'Você não tem permissão para excluir esta transação.'
                          : error === 'delete-failed'
                            ? 'A transação não foi excluída. Confira a conexão e tente novamente.'
                            : 'Seu rascunho continua aqui. Confira a conexão e tente novamente.'
                }
                action={
                  error === 'conflict'
                    ? {
                        label: 'Voltar à lista',
                        run: () => {
                          onSaved();
                          close();
                        },
                      }
                    : undefined
                }
              />
            )}
            {showSaved && (
              <p role="status" className="flex items-center gap-2 text-sm text-positive">
                <CircleCheck aria-hidden="true" className="size-4" />
                Transação salva. Registre a próxima.
              </p>
            )}
            <div className="flex gap-2">
              {visibleDuplicates ? (
                <Button
                  type="button"
                  className="h-12 flex-1"
                  disabled={!canSubmit}
                  onClick={() => save({ confirmed: true, again: visibleDuplicates.again })}
                >
                  {busy ? 'Salvando…' : 'Salvar mesmo assim'}
                </Button>
              ) : (
                <>
                  {current && (
                    <Button
                      type="button"
                      variant="destructive"
                      className="h-12 shrink-0 px-4"
                      disabled={!canDelete}
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 aria-hidden="true" />
                      {busy && intent === 'delete' ? 'Excluindo…' : 'Excluir'}
                    </Button>
                  )}
                  {!current && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 flex-1"
                      disabled={!canSubmit}
                      onClick={() => save({ again: true })}
                    >
                      {busy && intent === 'again' ? 'Salvando…' : 'Salvar e nova'}
                    </Button>
                  )}
                  <Button type="submit" className="h-12 flex-1" disabled={!canSubmit}>
                    {busy && intent === 'save' ? 'Salvando…' : 'Salvar'}
                  </Button>
                </>
              )}
            </div>
          </div>
        </Form>
        <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
          <AlertDialogContent className="bg-card">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {current ? 'Descartar alterações?' : 'Descartar esta transação?'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {current
                  ? 'As alterações nesta transação não serão salvas.'
                  : 'Você já preencheu alguns campos. Se sair agora, o rascunho será perdido.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction variant="destructive" className="h-11" onClick={close}>
                Descartar
              </AlertDialogAction>
              <AlertDialogCancel variant="default" className="h-11">
                Continuar editando
              </AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {current && (
          <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
            <AlertDialogContent className="bg-card">
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir esta transação?</AlertDialogTitle>
                <AlertDialogDescription>
                  {money(current.amount_cents, wallet.currency)} em{' '}
                  {categories.find((value) => value.id === current.category_id)?.name ??
                    'categoria indisponível'}
                  , {dayLabel(current.occurred_at).toLocaleLowerCase('pt-BR')}. Ela será removida
                  para todos da carteira e não poderá ser recuperada.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogAction
                  variant="destructive"
                  className="h-11"
                  onClick={deleteTransaction}
                >
                  Excluir
                </AlertDialogAction>
                <AlertDialogCancel variant="default" className="h-11">
                  Cancelar
                </AlertDialogCancel>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </SheetContent>
    </Sheet>
  );
}
