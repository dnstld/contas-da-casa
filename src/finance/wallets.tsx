import {
  useCallback,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CurrentProfile } from '@/profile/currentProfile';
import { Pencil, Plus, Wallet as WalletIcon } from 'lucide-react';
import AvatarGroupIndicator from '@/components/shadcn-studio/avatar/avatar-21';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardHeader } from '@/components/ui/card';
import { Form, SelectField, TextField } from '@/components/ui/form';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { checked, readWalletMembers } from './data';
import {
  currencies,
  memberInitials,
  memberName,
  walletMembers,
  type Currency,
  type Member,
  type Wallet,
} from './model';
import { FinanceState } from './state';
import { useResource } from './use-resource';

type WalletEditorProps = {
  wallet?: Wallet;
  online: boolean;
  onSave: (name: string, currency: Currency, id: string) => Promise<void>;
  onDelete?: () => Promise<void>;
};
const currencyOptions = currencies.map((value) => ({ value, label: value }));

type MemberManagementProps = {
  wallet: Wallet;
  client: SupabaseClient;
  userId: string;
  onMemberRemoved: (memberId: string) => void;
};

function WalletEditor({
  wallet,
  online,
  onSave,
  onDelete,
  management,
}: WalletEditorProps & { management?: MemberManagementProps }) {
  const [open, setOpen] = useState(false);
  const lockRef = useRef(false);
  return (
    <Sheet open={open} onOpenChange={(nextOpen) => !lockRef.current && setOpen(nextOpen)}>
      <SheetTrigger asChild>
        {wallet ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={`Editar ${wallet.name}`}
            disabled={!online}
          >
            <Pencil />
          </Button>
        ) : (
          <Button type="button" className="min-h-11" disabled={!online}>
            <Plus aria-hidden="true" /> Nova carteira
          </Button>
        )}
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{wallet ? 'Editar carteira' : 'Nova carteira'}</SheetTitle>
          <SheetDescription>
            {wallet
              ? `Gerencie a carteira ${wallet.name}.`
              : 'Escolha o nome e a moeda da carteira.'}
          </SheetDescription>
        </SheetHeader>
        <WalletForm
          wallet={wallet}
          online={online}
          lockRef={lockRef}
          onCancel={() => setOpen(false)}
          onSave={async (name, currency, id) => {
            await onSave(name, currency, id);
            setOpen(false);
          }}
          onDelete={
            onDelete &&
            (async () => {
              await onDelete();
              setOpen(false);
            })
          }
        />
        {management && (
          <WalletMemberManagement
            {...management}
            online={online}
            lockRef={lockRef}
            onMemberRemoved={(memberId) => {
              setOpen(false);
              management.onMemberRemoved(memberId);
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function WalletForm({
  wallet,
  online,
  onSave,
  onDelete,
  onCancel,
  lockRef,
}: WalletEditorProps & { onCancel: () => void; lockRef: RefObject<boolean> }) {
  const [name, setName] = useState(wallet?.name ?? '');
  const [currency, setCurrency] = useState(wallet?.currency ?? 'BRL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const creation = useRef<{ id: string; name: string; currency: Currency } | null>(null);
  async function run(action: () => Promise<void>) {
    if (!online || navigator.onLine === false || lockRef.current) return;
    lockRef.current = true;
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      lockRef.current = false;
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === wallet?.name) return;
    void run(async () => {
      if (
        !wallet &&
        (!creation.current ||
          creation.current.name !== trimmed ||
          creation.current.currency !== currency)
      ) {
        creation.current = { id: crypto.randomUUID(), name: trimmed, currency };
      }
      await onSave(trimmed, currency, wallet?.id ?? creation.current!.id);
    });
  }

  return (
    <Form onSubmit={save} aria-label={wallet ? `Gerenciar ${wallet.name}` : 'Criar carteira'}>
      <TextField
        id="wallet-name"
        label="Nome da carteira"
        required
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
        disabled={!online || busy}
      />
      {wallet ? (
        <TextField id="wallet-currency" label="Moeda" value={currency} readOnly />
      ) : (
        <SelectField
          id="wallet-currency"
          label="Moeda"
          value={currency}
          options={currencyOptions}
          onChange={setCurrency}
          disabled={!online || busy}
        />
      )}
      {error && !confirm && (
        <FinanceState
          kind="error"
          title="Carteira não salva"
          description="Confira a conexão e tente novamente."
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onDelete && (
          <AlertDialog
            open={confirm}
            onOpenChange={(open) => {
              if (!busy) {
                setError(false);
                setConfirm(open);
              }
            }}
          >
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                disabled={!online || busy}
                className="text-destructive"
              >
                Excluir carteira
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir {wallet?.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  A carteira e seus registros serão excluídos permanentemente. A exclusão também
                  aparece no Contas.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {error && (
                <FinanceState
                  kind="error"
                  title="Não foi possível excluir a carteira"
                  description="Confirme que esta é uma carteira pessoal e tente novamente."
                />
              )}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
                <Button
                  variant="destructive"
                  disabled={!online || busy}
                  onClick={() => void run(onDelete)}
                >
                  Excluir carteira
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button
          type="submit"
          className="ml-auto"
          disabled={!online || busy || !name.trim() || name.trim() === wallet?.name}
        >
          {wallet ? 'Salvar' : 'Criar carteira'}
        </Button>
      </div>
    </Form>
  );
}

function WalletMemberManagement({
  wallet,
  client,
  userId,
  online,
  lockRef,
  onMemberRemoved,
}: MemberManagementProps & { online: boolean; lockRef: RefObject<boolean> }) {
  const { id, memberIds } = wallet;
  const { data, error, retry } = useResource(
    `${id}:${memberIds.join(',')}`,
    online,
    useCallback((signal) => readWalletMembers(client, id, signal), [client, id]),
    { fresh: true, timeout: 10_000 },
  );
  const members = data?.filter(
    (member) => member.user_id !== userId && memberIds.includes(member.user_id),
  );

  return (
    <section className="space-y-2 border-t pt-4">
      <h3 className="font-semibold">Participantes</h3>
      {error ? (
        <FinanceState
          kind="error"
          title="Não foi possível carregar os participantes"
          description="Confira a conexão e tente novamente."
          action={{ label: 'Tentar novamente', run: retry }}
        />
      ) : members ? (
        <ul role="list" className="divide-y">
          {members.map((member) => (
            <li key={member.user_id} className="flex items-center justify-between gap-3 py-1">
              <span className="min-w-0 wrap-anywhere">{memberName(member)}</span>
              <RemoveWalletMember
                name={memberName(member)}
                online={online}
                lockRef={lockRef}
                remove={async (deleteTransactions) => {
                  checked(
                    await client.rpc('remove_web_wallet_member', {
                      p_wallet_id: id,
                      p_member_id: member.user_id,
                      p_expected_actor: userId,
                      p_delete_transactions: deleteTransactions,
                    }),
                  );
                  onMemberRemoved(member.user_id);
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          Carregando participantes…
        </p>
      )}
    </section>
  );
}

function RemoveWalletMember({
  name,
  online,
  lockRef,
  remove,
}: {
  name: string;
  online: boolean;
  lockRef: RefObject<boolean>;
  remove: (deleteTransactions: boolean) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function confirm(deleteTransactions: boolean) {
    if (!online || navigator.onLine === false || lockRef.current) return;
    lockRef.current = true;
    setBusy(true);
    setError(false);
    try {
      await remove(deleteTransactions);
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      lockRef.current = false;
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (lockRef.current) return;
        setError(false);
        setOpen(nextOpen);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 text-destructive"
          aria-label={`Remover ${name}`}
          disabled={!online}
        >
          Remover
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>Remover {name} da carteira?</AlertDialogTitle>
          <AlertDialogDescription>
            Essa pessoa perderá o acesso à carteira. Você pode manter ou excluir permanentemente
            todas as transações atribuídas a ela nesta carteira.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <FinanceState
            kind="error"
            title="Não foi possível remover a pessoa"
            description="Confira a conexão e tente novamente."
          />
        )}
        <AlertDialogFooter className="sm:flex-wrap">
          <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
          <Button variant="outline" disabled={!online || busy} onClick={() => void confirm(false)}>
            Remover e manter transações
          </Button>
          <Button
            variant="destructive"
            disabled={!online || busy}
            onClick={() => void confirm(true)}
          >
            Remover e excluir transações
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function WalletMemberIndicator({
  wallet,
  isActive,
  activeMembers,
  profile,
  client,
  online,
}: {
  wallet: Wallet;
  isActive: boolean;
  activeMembers?: Member[];
  profile: CurrentProfile | null;
  client: SupabaseClient;
  online: boolean;
}) {
  const { id, memberIds } = wallet;
  const { data } = useResource(
    isActive ? null : `${id}:${memberIds.join(',')}`,
    online,
    useCallback((signal) => readWalletMembers(client, id, signal), [client, id]),
    { fresh: true, timeout: 10_000 },
  );
  const members = isActive ? (activeMembers ?? []) : walletMembers(wallet, data ?? [], profile);
  const avatars = members.slice(0, 4).map((member) => ({
    id: member.user_id,
    name: member.display_name?.trim() || 'Participante',
    src: member.avatar_url ?? undefined,
    fallback: memberInitials(member.display_name),
  }));

  return (
    <AvatarGroupIndicator avatars={avatars}>
      <strong className="font-medium text-foreground">{memberIds.length}</strong>{' '}
      {memberIds.length === 1 ? 'pessoa' : 'pessoas'}
    </AvatarGroupIndicator>
  );
}

export function Wallets({
  wallets,
  activeId,
  activeMembers,
  profile,
  userId,
  client,
  online,
  status,
  onSelect,
  change,
  onMemberRemoved,
}: {
  wallets: Wallet[];
  activeId?: string;
  activeMembers?: Member[];
  profile: CurrentProfile | null;
  userId: string;
  client: SupabaseClient;
  online: boolean;
  status: ReactNode;
  onSelect: (id: string) => void;
  change: (id?: string) => void;
  onMemberRemoved: (walletId: string, memberId: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Carteiras</h1>
        <WalletEditor
          online={online}
          onSave={async (name, currency, id) => {
            const created = checked(
              await client.rpc('create_web_wallet', {
                p_wallet_id: id,
                p_name: name,
                p_currency: currency,
              }),
            );
            change(created);
          }}
        />
      </div>
      {status}
      {wallets.length > 0 && (
        <div className="finance-scroll">
          <ul role="list" className="grid gap-3 md:grid-cols-2">
            {wallets.map((wallet) => {
              const isActive = wallet.id === activeId;
              const hasMembers = wallet.memberIds.length > 0;
              return (
                <li
                  key={wallet.id}
                  tabIndex={-1}
                  className="min-w-0 rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <Card
                    className={`h-full gap-3 p-3 sm:p-4 ${isActive ? 'border-positive/40 bg-positive-surface/20' : ''}`}
                  >
                    <CardHeader className="flex items-start gap-3 p-0">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                        <WalletIcon aria-hidden="true" className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="font-semibold wrap-anywhere">{wallet.name}</h2>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs text-muted-foreground">{wallet.currency}</span>
                          {isActive && <Badge variant="secondary">Carteira ativa</Badge>}
                        </div>
                      </div>
                      <WalletEditor
                        wallet={wallet}
                        online={online}
                        management={
                          wallet.created_by === userId && wallet.memberIds.length > 1
                            ? {
                                wallet,
                                client,
                                userId,
                                onMemberRemoved: (memberId) => onMemberRemoved(wallet.id, memberId),
                              }
                            : undefined
                        }
                        onSave={async (name) => {
                          checked(
                            await client
                              .from('wallets')
                              .update({ name })
                              .eq('id', wallet.id)
                              .select('id')
                              .single(),
                          );
                          change();
                        }}
                        onDelete={
                          wallet.memberIds.length === 1 && wallet.memberIds[0] === userId
                            ? async () => {
                                checked(
                                  await client.rpc('delete_web_personal_wallet', {
                                    p_wallet_id: wallet.id,
                                    p_expected_actor: userId,
                                  }),
                                );
                                change();
                              }
                            : undefined
                        }
                      />
                    </CardHeader>
                    {(hasMembers || !isActive) && (
                      <CardFooter className="mt-auto flex-wrap gap-2 p-0">
                        {hasMembers && (
                          <WalletMemberIndicator
                            wallet={wallet}
                            isActive={isActive}
                            activeMembers={isActive ? activeMembers : undefined}
                            profile={profile}
                            client={client}
                            online={online}
                          />
                        )}
                        {!isActive && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="ml-auto min-h-11"
                            aria-label={`Usar carteira ${wallet.name}`}
                            disabled={!online}
                            onClick={(event) => {
                              const card = event.currentTarget.closest('li');
                              onSelect(wallet.id);
                              requestAnimationFrame(() => card?.focus());
                            }}
                          >
                            Usar carteira
                          </Button>
                        )}
                      </CardFooter>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!status && wallets.length === 0 && (
        <FinanceState title="Nenhuma carteira" description="Crie uma carteira para começar." />
      )}
    </div>
  );
}
