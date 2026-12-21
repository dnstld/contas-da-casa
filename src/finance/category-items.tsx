import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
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
import { Form, SelectField, TextField } from '@/components/ui/form';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CurrencyField } from './currency-input';
import { checked, saveCategoryItem } from './data';
import { DateField } from './date-field';
import {
  dateKey,
  itemNameLimit,
  itemRecurrences,
  money,
  type Category,
  type CategoryItem,
  type ItemRecurrence,
  type Wallet,
} from './model';

const recurrenceLabels: Record<ItemRecurrence, string> = {
  none: 'Sem repetição',
  daily: 'Todos os dias',
  weekly: 'Toda semana',
  monthly: 'Todo mês',
  yearly: 'Todo ano',
};
const recurrenceOptions = itemRecurrences.map((value) => ({
  value,
  label: recurrenceLabels[value],
}));
const shortDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });

function ItemEditor({
  item,
  wallet,
  busy,
  canEdit,
  onSave,
  onArchive,
  onDelete,
  onBack,
  onChangedChange,
}: {
  item?: CategoryItem;
  wallet: Wallet;
  busy: boolean;
  canEdit: boolean;
  onSave: (
    change: Pick<CategoryItem, 'name' | 'default_amount_cents' | 'recurrence' | 'next_due_on'>,
  ) => void;
  onArchive: () => void;
  onDelete: () => void;
  onBack: () => void;
  onChangedChange: (changed: boolean) => void;
}) {
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(item?.default_amount_cents ?? 0);
  const [recurrence, setRecurrence] = useState(item?.recurrence ?? 'none');
  const [nextDue, setNextDue] = useState(item?.next_due_on ?? dateKey(new Date()));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty =
    name.trim() !== item?.name ||
    amount !== (item?.default_amount_cents ?? 0) ||
    recurrence !== item?.recurrence ||
    (recurrence !== 'none' && nextDue !== item?.next_due_on);
  // Unsaved input the sheet must not drop when it is dismissed.
  const changed = item ? dirty : !!name.trim() || amount !== 0 || recurrence !== 'none';
  // Reported during commit so a dismissal right after typing already sees it.
  useLayoutEffect(() => onChangedChange(changed), [changed, onChangedChange]);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canEdit || busy || confirmDelete || !name.trim()) return;
    onSave({
      name: name.trim(),
      default_amount_cents: amount || null,
      recurrence,
      next_due_on: recurrence === 'none' ? null : nextDue,
    });
  }
  return (
    <Form onSubmit={submit}>
      <TextField
        id="item-name"
        label="Nome do item"
        value={name}
        maxLength={itemNameLimit}
        required
        disabled={!canEdit || busy}
        onChange={(event) => setName(event.target.value)}
      />
      <CurrencyField
        id="item-amount"
        label="Valor padrão"
        currency={wallet.currency}
        value={amount}
        disabled={!canEdit || busy}
        onChange={setAmount}
      />
      <SelectField
        id="item-recurrence"
        label="Repetição"
        value={recurrence}
        options={recurrenceOptions}
        disabled={!canEdit || busy}
        onChange={setRecurrence}
      />
      {recurrence !== 'none' && (
        <DateField
          id="item-next-due"
          label="Próxima data"
          value={nextDue}
          disabled={!canEdit || busy}
          onChange={setNextDue}
        />
      )}
      {confirmDelete ? (
        <div className="space-y-2">
          <p>Excluir “{item?.name}” das sugestões desta categoria?</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirmDelete(false)}
            >
              Cancelar
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={onDelete}>
              Confirmar exclusão
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={onBack}>
            Voltar
          </Button>
          {item && canEdit && (
            <>
              <Button type="button" variant="outline" disabled={busy || dirty} onClick={onArchive}>
                {item.archived_at ? 'Desarquivar' : 'Arquivar'}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                Excluir
              </Button>
            </>
          )}
          {canEdit && (
            <Button type="submit" disabled={busy || !name.trim()}>
              Salvar item
            </Button>
          )}
        </div>
      )}
    </Form>
  );
}

export function CategoryItems({
  category,
  items,
  wallet,
  client,
  accountIsCurrent,
  onClose,
  onSaved,
  onRemoved,
}: {
  category: Category;
  items: CategoryItem[];
  wallet: Wallet;
  client: SupabaseClient;
  accountIsCurrent: () => boolean;
  onClose: () => void;
  onSaved: (item: CategoryItem) => void;
  onRemoved: (id: string) => void;
}) {
  const [segment, setSegment] = useState('active');
  const [editing, setEditing] = useState<{ id: string } | 'new' | null>(null);
  const item =
    typeof editing === 'object' && editing ? items.find(({ id }) => id === editing.id) : undefined;
  const showEditor = editing === 'new' || !!item;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editorChanged = useRef(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const activeWrite = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const canEdit = !category.archived_at;
  useLayoutEffect(() => {
    const cancel = () => activeWrite.current?.abort();
    window.addEventListener('offline', cancel);
    return () => {
      window.removeEventListener('offline', cancel);
      cancel();
    };
  }, []);
  useLayoutEffect(() => {
    title.current?.focus();
  }, [editing]);
  function edit(value: { id: string } | 'new' | null) {
    setError('');
    editorChanged.current = false;
    setEditing(value);
  }
  function reportEditorChange(changed: boolean) {
    editorChanged.current = changed;
  }
  function requestClose() {
    if (activeWrite.current) return;
    if (showEditor && editorChanged.current) setConfirmDiscard(true);
    else onClose();
  }
  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (!canEdit || activeWrite.current || navigator.onLine === false || !accountIsCurrent())
      return;
    const controller = new AbortController();
    activeWrite.current = controller;
    setBusy(true);
    setError('');
    try {
      await action(controller.signal);
    } catch (cause) {
      if (controller.signal.aborted) return;
      const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
      setError(
        code === '23503'
          ? 'Este item está vinculado a transações. Você pode arquivá-lo.'
          : code === '23505'
            ? 'Já existe um item com esse nome nesta categoria.'
            : 'Não foi possível concluir. Tente novamente.',
      );
    } finally {
      activeWrite.current = null;
      setBusy(false);
    }
  }
  function save(change: Parameters<typeof saveCategoryItem>[3], item?: CategoryItem) {
    void run(async (signal) => {
      const saved = await saveCategoryItem(
        client,
        wallet.id,
        category.id,
        change,
        signal,
        item?.id,
      );
      if (signal.aborted || !accountIsCurrent()) return;
      onSaved(saved);
      setSegment(saved.archived_at ? 'archived' : 'active');
      edit(null);
    });
  }
  function remove(item: CategoryItem) {
    void run(async (signal) => {
      checked(
        await client
          .from('category_items')
          .delete()
          .eq('wallet_id', wallet.id)
          .eq('category_id', category.id)
          .eq('id', item.id)
          .select('id')
          .abortSignal(signal)
          .single(),
      );
      if (signal.aborted || !accountIsCurrent()) return;
      onRemoved(item.id);
      edit(null);
    });
  }
  const visible = items
    .filter(
      (item) => item.category_id === category.id && !!item.archived_at === (segment === 'archived'),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <SheetContent>
        <SheetHeader>
          <SheetTitle ref={title} tabIndex={-1} className="outline-none">
            {editing === 'new' ? 'Novo item' : item ? 'Editar item' : `Itens de ${category.name}`}
          </SheetTitle>
          <SheetDescription>
            {showEditor ? category.name : 'Gerencie as sugestões de “Para quê?” nesta categoria.'}
          </SheetDescription>
        </SheetHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {showEditor ? (
          <ItemEditor
            key={item?.id ?? 'new'}
            item={item}
            wallet={wallet}
            busy={busy}
            canEdit={canEdit}
            onSave={(change) => save(change, item)}
            onArchive={() =>
              item &&
              save({ archived_at: item.archived_at ? null : new Date().toISOString() }, item)
            }
            onDelete={() => item && remove(item)}
            onBack={() => edit(null)}
            onChangedChange={reportEditorChange}
          />
        ) : (
          <>
            <Tabs value={segment} onValueChange={setSegment}>
              <TabsList aria-label="Status dos itens" fullWidth>
                <TabsTrigger value="active">Ativos</TabsTrigger>
                <TabsTrigger value="archived">Arquivados</TabsTrigger>
              </TabsList>
            </Tabs>
            {visible.length > 0 ? (
              <ul className="divide-y rounded-md border">
                {visible.map((value) => (
                  <li key={value.id}>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto w-full justify-between px-3 py-2 text-left whitespace-normal"
                      onClick={() => edit({ id: value.id })}
                    >
                      <span className="min-w-0 break-words">
                        {value.name}
                        {value.recurrence !== 'none' && value.recurrence && (
                          <span className="block text-xs text-muted-foreground">
                            {recurrenceLabels[value.recurrence]}
                            {value.next_due_on &&
                              ` · ${shortDate.format(new Date(`${value.next_due_on}T12:00:00`))}`}
                          </span>
                        )}
                      </span>
                      {value.default_amount_cents != null && (
                        <span className="shrink-0">
                          {money(value.default_amount_cents, wallet.currency)}
                        </span>
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {segment === 'active' ? 'Nenhum item salvo ainda.' : 'Nenhum item arquivado.'}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                Fechar
              </Button>
              {canEdit && <Button onClick={() => edit('new')}>Adicionar item</Button>}
            </div>
          </>
        )}
        <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
          <AlertDialogContent className="bg-card">
            <AlertDialogHeader>
              <AlertDialogTitle>Descartar alterações do item?</AlertDialogTitle>
              <AlertDialogDescription>
                O que você digitou neste item não será salvo.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction variant="destructive" className="h-11" onClick={onClose}>
                Descartar
              </AlertDialogAction>
              <AlertDialogCancel variant="default" className="h-11">
                Continuar editando
              </AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
