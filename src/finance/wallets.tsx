import { useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Pencil, Plus, Wallet as WalletIcon } from 'lucide-react';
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
import { Form, SelectField, TextField } from '@/components/ui/form';
import { Item, ItemGroup } from '@/components/ui/item';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { checked } from './data';
import { currencies, type Currency, type Wallet } from './model';
import { FinanceState } from './state';

type WalletEditorProps = {
  wallet?: Wallet;
  online: boolean;
  onSave: (name: string, currency: Currency, id: string) => Promise<void>;
  onDelete?: () => Promise<void>;
};
const currencyOptions = currencies.map((value) => ({ value, label: value }));

function WalletEditor({ wallet, online, onSave, onDelete }: WalletEditorProps) {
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

export function Wallets({
  wallets,
  activeId,
  userId,
  client,
  online,
  status,
  onSelect,
  change,
}: {
  wallets: Wallet[];
  activeId?: string;
  userId: string;
  client: SupabaseClient;
  online: boolean;
  status: ReactNode;
  onSelect: (id: string) => void;
  change: (id?: string) => void;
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
          <ItemGroup className="overflow-hidden rounded-xl border bg-card">
            {wallets.map((wallet) => {
              const isActive = wallet.id === activeId;
              return (
                <Item
                  key={wallet.id}
                  asChild
                  variant={isActive ? 'muted' : 'default'}
                  className="gap-1 rounded-none border-x-0 border-t-0 border-border px-3 py-2 last:border-b-0 sm:gap-3 sm:px-4"
                >
                  <li tabIndex={-1}>
                    <WalletIcon
                      aria-hidden="true"
                      className="hidden size-5 shrink-0 text-muted-foreground sm:block"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold wrap-anywhere">{wallet.name}</h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-xs text-muted-foreground">{wallet.currency}</span>
                        {isActive && <Badge variant="secondary">Carteira ativa</Badge>}
                      </div>
                    </div>
                    {!isActive && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 px-2"
                        aria-label={`Usar carteira ${wallet.name}`}
                        disabled={!online}
                        onClick={(event) => {
                          const row = event.currentTarget.closest('li');
                          onSelect(wallet.id);
                          requestAnimationFrame(() => row?.focus());
                        }}
                      >
                        Usar carteira
                      </Button>
                    )}
                    <WalletEditor
                      wallet={wallet}
                      online={online}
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
                  </li>
                </Item>
              );
            })}
          </ItemGroup>
        </div>
      )}
      {!status && wallets.length === 0 && (
        <FinanceState title="Nenhuma carteira" description="Crie uma carteira para começar." />
      )}
    </div>
  );
}
