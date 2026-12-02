import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { CalendarDays, Check, ChevronRight, Plus, RotateCcw, Save, WifiOff } from 'lucide-react';
import { cn } from 'cn';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Field, FieldLabel } from '@/components/ui/field';
import { inputClassName } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { CategoryForm, KindTabs } from './categories';
import { CurrencyInput } from './currency-input';
import { checked, readDuplicates, saveCategoryItem } from './data';
import {
  dateKey,
  itemNameLimit,
  memberName,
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

type Step = 'form' | 'category' | 'new-category' | 'item' | 'duplicate';
const starters = {
  expense: ['Mercado', 'Alimentação', 'Transporte', 'Moradia', 'Saúde'],
  income: ['Salário', 'Reembolso', 'Freelance', 'Investimentos'],
};
const transactionDateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const calendarDateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' });
const itemQuickPickLimit = 5;

function TransactionDateField({ day, onChange }: { day: string; onChange: (day: string) => void }) {
  const [open, setOpen] = useState(false);
  const selected = new Date(`${day}T12:00:00`);
  return (
    <Field>
      <FieldLabel id="transaction-date-label" htmlFor="transaction-date">
        Data
      </FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            id="transaction-date"
            className={cn(inputClassName, 'flex h-12 items-center gap-1.5 tabular-nums')}
            aria-labelledby="transaction-date-label transaction-date-value"
          >
            <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
            <span id="transaction-date-value">{transactionDateFormat.format(selected)}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-labelledby="transaction-date-label"
          className="w-auto max-w-[calc(100vw-1rem)] p-0"
          onOpenAutoFocus={(event) => {
            const selectedDay = (
              event.currentTarget as HTMLElement
            ).querySelector<HTMLButtonElement>('[data-selected-single="true"]');
            if (selectedDay) {
              event.preventDefault();
              selectedDay.focus();
            }
          }}
        >
          <Calendar
            mode="single"
            required
            locale={ptBR}
            labels={{
              labelNav: () => 'Navegação do calendário',
              labelPrevious: () => 'Mês anterior',
              labelNext: () => 'Próximo mês',
              labelDayButton: (date, modifiers) => {
                const label = calendarDateFormat.format(date);
                return `${modifiers.today ? 'Hoje, ' : ''}${label}${modifiers.selected ? ', selecionado' : ''}`;
              },
            }}
            selected={selected}
            defaultMonth={selected}
            showOutsideDays={false}
            className="p-2 [--cell-size:clamp(2rem,9vw,2.75rem)]"
            onSelect={(value) => {
              onChange(format(value, 'yyyy-MM-dd'));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </Field>
  );
}

function filterName(name: string) {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR');
}

export function TransactionForm({
  current,
  categories: initialCategories,
  items: initialItems,
  members,
  wallet,
  userId,
  online,
  authorized,
  accountIsCurrent,
  client,
  rankedRows,
  itemUsage,
  close,
  onSaved,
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
  close: () => void;
  onSaved: () => void;
  onMembershipChanged: () => void;
}) {
  const [kind, setKind] = useState<Kind>(
    initialCategories.find((category) => category.id === current?.category_id)?.type ?? 'expense',
  );
  const [categoryId, setCategoryId] = useState(current?.category_id ?? '');
  const [itemId, setItemId] = useState<string | null>(current?.category_item_id ?? null);
  const [day, setDay] = useState(current?.occurred_at ?? dateKey(new Date()));
  const [amount, setAmount] = useState(current?.amount_cents ?? 0);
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
  const [description, setDescription] = useState(current?.description ?? '');
  const [categories, setCategories] = useState(initialCategories);
  const [items, setItems] = useState(initialItems);
  const [step, setStep] = useState<Step>('form');
  const sheetTitle = useRef<HTMLHeadingElement>(null);
  const [search, setSearch] = useState('');
  const [duplicates, setDuplicates] = useState<Transaction[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'failed' | 'conflict' | 'beneficiary' | null>(null);
  const pending = useRef(false);
  const activeWrite = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    if (step === 'category' || step === 'item') sheetTitle.current?.focus();
  }, [step]);
  useLayoutEffect(() => {
    const cancel = () => activeWrite.current?.abort();
    window.addEventListener('offline', cancel);
    return () => {
      window.removeEventListener('offline', cancel);
      cancel();
    };
  }, [online, authorized]);
  const creationId = useRef(crypto.randomUUID());
  const category = categories.find((value) => value.id === categoryId);
  const categoryUsage = new Map<string, number>();
  for (const row of rankedRows) {
    categoryUsage.set(row.category_id, (categoryUsage.get(row.category_id) ?? 0) + 1);
  }
  const matchingCategories = categories
    .filter((value) => value.type === kind && !value.archived_at)
    .sort(
      (a, b) =>
        (categoryUsage.get(b.id) ?? 0) - (categoryUsage.get(a.id) ?? 0) ||
        a.name.localeCompare(b.name, 'pt-BR'),
    );
  const matchingItems = items
    .filter((value) => value.category_id === categoryId && !value.archived_at)
    .sort(
      (a, b) =>
        (itemUsage?.get(b.id) ?? 0) - (itemUsage?.get(a.id) ?? 0) ||
        a.name.localeCompare(b.name, 'pt-BR'),
    );
  const query = filterName(search.trim());
  const typedDescription = search.trim();
  const itemName = typedDescription.toLocaleLowerCase('pt-BR');
  const itemResults = itemName
    ? matchingItems
        .filter((value) => value.name.toLocaleLowerCase('pt-BR').includes(itemName))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    : matchingItems.slice(itemQuickPickLimit);
  const exactItem = items.find(
    (value) =>
      value.category_id === categoryId && value.name.toLocaleLowerCase('pt-BR') === itemName,
  );
  const filtered = matchingCategories.filter((value) => filterName(value.name).includes(query));
  const archived = categories.filter(
    (value) => value.type === kind && value.archived_at && filterName(value.name).includes(query),
  );
  const mostUsed = filtered.filter((value) => categoryUsage.has(value.id)).slice(0, 5);
  const rest = filtered.filter((value) => !mostUsed.includes(value));
  const canSave =
    online &&
    authorized &&
    !!category &&
    !!day &&
    amount > 0 &&
    !busy &&
    !unavailableBeneficiary &&
    !historicalBeneficiary;

  function move(next: Step, value = '') {
    setError(null);
    setSearch(value);
    setStep(next);
  }
  function selectCategory(value: Category) {
    setItemId(null);
    setCategoryId(value.id);
    move('form');
  }
  function selectItem(value: CategoryItem) {
    setItemId(value.id);
    setDescription(value.name);
    if (!amount && value.default_amount_cents) setAmount(value.default_amount_cents);
    move('form');
  }
  function saveSuggestedItem() {
    void run(async (signal) => {
      const saved = await saveCategoryItem(
        client,
        wallet.id,
        categoryId,
        exactItem ? { archived_at: null } : { name: typedDescription, recurrence: 'none' },
        signal,
        exactItem?.id,
      );
      if (!canWrite(signal)) return;
      setItems((list) => [...list.filter((item) => item.id !== saved.id), saved]);
      selectItem(saved);
      onSaved();
    });
  }
  function canWrite(signal?: AbortSignal) {
    return (
      online && authorized && navigator.onLine !== false && accountIsCurrent() && !signal?.aborted
    );
  }
  async function run(action: (signal: AbortSignal) => Promise<void>) {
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
      if (message === 'on_behalf_of must be a member of the wallet') {
        setError('beneficiary');
        onMembershipChanged();
      } else {
        setError(message === 'web_transaction_retry_conflict' ? 'conflict' : 'failed');
      }
    } finally {
      activeWrite.current = null;
      pending.current = false;
      setBusy(false);
    }
  }
  function save(confirmed = false) {
    if (!canSave) return;
    void run(async (signal) => {
      if (!current && !confirmed) {
        const matches = (
          await readDuplicates(client, wallet.id, categoryId, day, amount, signal)
        ).filter((value) => value.id !== creationId.current);
        if (!canWrite(signal)) return;
        if (matches.length) {
          setDuplicates(matches);
          move('duplicate');
          return;
        }
      }
      if (!canWrite(signal)) return;
      const transactionId = current?.id ?? creationId.current;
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
      close();
    });
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    save();
  }

  function categoryChoices(values: Category[]) {
    return values.map((value) => (
      <CommandItem key={value.id} value={value.id} onSelect={() => selectCategory(value)}>
        {value.name}
      </CommandItem>
    ));
  }
  function itemChoices(values: CategoryItem[]) {
    return values.map((value) => (
      <CommandItem
        key={value.id}
        value={value.id}
        className="justify-between"
        disabled={busy}
        aria-label={itemId === value.id ? `${value.name}, item atual` : undefined}
        onSelect={() => selectItem(value)}
      >
        <span className="min-w-0 break-words">{value.name}</span>
        {itemId === value.id && (
          <Check aria-hidden="true" className="size-4 shrink-0 text-positive" />
        )}
      </CommandItem>
    ));
  }
  const title = {
    form: current ? 'Editar transação' : 'Nova transação',
    category: 'Escolher categoria',
    'new-category': 'Nova categoria',
    item: 'Para quê?',
    duplicate: 'Possível duplicidade',
  }[step];
  if (online && !authorized) return null;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !pending.current) close();
      }}
    >
      <SheetContent onCloseAutoFocus={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle ref={sheetTitle} tabIndex={-1} className="outline-none">
            {title}
          </SheetTitle>
          <SheetDescription>
            {step === 'duplicate'
              ? 'Já existe um registro com a mesma data, categoria e valor.'
              : wallet.name}
          </SheetDescription>
        </SheetHeader>
        {!online && (
          <Alert role="status">
            <WifiOff aria-hidden="true" />
            <AlertDescription>
              Você está offline. Reconecte-se para salvar alterações.
            </AlertDescription>
          </Alert>
        )}
        {error && (
          <FinanceState
            kind="error"
            title="Não foi possível concluir"
            description={
              error === 'conflict'
                ? 'Já existe uma versão salva desta transação. Feche o rascunho e abra a transação na lista para alterá-la.'
                : error === 'beneficiary'
                  ? 'A lista de participantes mudou. Confira o beneficiário e tente novamente.'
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
        {step === 'form' && (
          <form className="space-y-5" onSubmit={submit}>
            <KindTabs
              value={kind}
              noun
              fullWidth
              onChange={(value) => {
                setKind(value);
                setCategoryId('');
                setItemId(null);
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <TransactionDateField day={day} onChange={setDay} />
              <Field>
                <FieldLabel htmlFor="transaction-amount">Valor</FieldLabel>
                <CurrencyInput
                  id="transaction-amount"
                  currency={wallet.currency}
                  value={amount}
                  onChange={setAmount}
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="transaction-category">
                {kind === 'income' ? 'Entradas' : 'Gastos'}
              </FieldLabel>
              <Button
                type="button"
                id="transaction-category"
                aria-label={
                  category ? `Selecionar categoria, ${category.name}` : 'Selecionar categoria'
                }
                variant="outline"
                className="justify-between"
                onClick={() => move('category')}
              >
                <span className="truncate">{category?.name || 'Selecionar categoria'}</span>
                <ChevronRight />
              </Button>
              <div className="flex flex-wrap gap-2">
                {matchingCategories.slice(0, 5).map((value) => (
                  <Button
                    key={value.id}
                    type="button"
                    size="sm"
                    variant={categoryId === value.id ? 'selected' : 'outline'}
                    aria-pressed={categoryId === value.id}
                    onClick={() => selectCategory(value)}
                  >
                    {value.name}
                  </Button>
                ))}
                {!matchingCategories.length &&
                  starters[kind].map((value) => (
                    <Button
                      type="button"
                      key={value}
                      size="sm"
                      variant="outline"
                      disabled={!online}
                      onClick={() => move('new-category', value)}
                    >
                      {value}
                    </Button>
                  ))}
              </div>
            </Field>
            {(members.length > 1 || unavailableBeneficiary || departedHistoricalBeneficiary) && (
              <Field>
                <span className="text-sm font-medium">Em nome de</span>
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
                <div className="flex flex-wrap gap-2" role="group" aria-label="Em nome de">
                  {current && (departedHistoricalBeneficiary || unavailableBeneficiary) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setBeneficiary(null);
                        setError(null);
                      }}
                    >
                      Remover beneficiário
                    </Button>
                  )}
                  {members.map((value) => (
                    <Button
                      type="button"
                      key={value.user_id}
                      size="sm"
                      variant={beneficiary === value.user_id ? 'selected' : 'outline'}
                      aria-pressed={beneficiary === value.user_id}
                      onClick={() => {
                        setBeneficiary(value.user_id);
                        setError(null);
                      }}
                    >
                      {value.user_id === userId ? 'Eu' : memberName(value)}
                    </Button>
                  ))}
                </div>
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="transaction-description">Para quê?</FieldLabel>
              <Button
                type="button"
                id="transaction-description"
                aria-label={description ? `Para quê? ${description}` : 'Adicionar descrição'}
                variant="outline"
                className="justify-between"
                disabled={!categoryId}
                onClick={() => move('item')}
              >
                <span className="truncate">{description || 'Dê um nome'}</span>
                <ChevronRight />
              </Button>
              {!!matchingItems.length && (
                <div className="flex flex-wrap gap-2">
                  {matchingItems.slice(0, itemQuickPickLimit).map((value) => (
                    <Button
                      type="button"
                      key={value.id}
                      size="sm"
                      variant={itemId === value.id ? 'selected' : 'outline'}
                      aria-pressed={itemId === value.id}
                      onClick={() => selectItem(value)}
                    >
                      {value.name}
                    </Button>
                  ))}
                </div>
              )}
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={close} disabled={busy}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!canSave}>
                {busy ? 'Salvando…' : 'Salvar'}
              </Button>
            </div>
          </form>
        )}
        {step === 'category' && (
          <div className="space-y-3">
            <Command label="Buscar categoria" shouldFilter={false}>
              <CommandInput
                placeholder="Buscar categoria"
                value={search}
                onValueChange={setSearch}
              />
              <CommandList label="Categorias">
                <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
                {!!mostUsed.length && (
                  <CommandGroup heading="Mais usadas">{categoryChoices(mostUsed)}</CommandGroup>
                )}
                {!!rest.length && (
                  <CommandGroup heading="Categorias">{categoryChoices(rest)}</CommandGroup>
                )}
                {!!archived.length && (
                  <CommandGroup heading="Arquivadas">
                    {archived.map((value) => (
                      <CommandItem
                        key={value.id}
                        value={value.id}
                        disabled={!online || busy}
                        onSelect={() =>
                          void run(async () => {
                            const restored = checked(
                              await client
                                .from('categories')
                                .update({ archived_at: null })
                                .eq('wallet_id', wallet.id)
                                .eq('id', value.id)
                                .select('id,name,type,archived_at')
                                .single<Category>(),
                            );
                            setCategories((list) =>
                              list.map((entry) => (entry.id === restored.id ? restored : entry)),
                            );
                            selectCategory(restored);
                            onSaved();
                          })
                        }
                      >
                        {value.name} · Restaurar
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
            <Button
              variant="outline"
              disabled={!online}
              onClick={() => move('new-category', search)}
            >
              <Plus /> Nova categoria
            </Button>
            <Button variant="ghost" onClick={() => move('form')}>
              Voltar
            </Button>
          </div>
        )}
        {step === 'new-category' && (
          <CategoryForm
            type={kind}
            fixedType
            wallet={wallet}
            client={client}
            name={search}
            online={online}
            onCancel={() => move('category')}
            onSaved={(value) => {
              setCategories((list) => [...list, value]);
              selectCategory(value);
              onSaved();
            }}
          />
        )}
        {step === 'item' && (
          <div className="space-y-3">
            <Command label="Descrição" shouldFilter={false}>
              <CommandInput
                placeholder="Buscar ou dar um nome"
                value={search}
                maxLength={transactionDescriptionLimit}
                onValueChange={setSearch}
              />
              {typedDescription && (
                <div
                  className="grid gap-2 p-2"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.stopPropagation();
                  }}
                >
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-w-0 justify-start gap-3 p-3 text-left whitespace-normal"
                    disabled={busy}
                    onClick={() => {
                      setItemId(null);
                      setDescription(typedDescription);
                      move('form');
                    }}
                  >
                    <Plus aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      Usar “{typedDescription}”
                      <span className="block text-xs font-normal text-muted-foreground">
                        Usa este nome só nesta transação.
                      </span>
                    </span>
                  </Button>
                  {(!exactItem || exactItem.archived_at) && (
                    <Button
                      type="button"
                      variant="selected"
                      className="h-auto min-w-0 justify-start gap-3 p-3 text-left whitespace-normal"
                      disabled={
                        !online || busy || (!exactItem && typedDescription.length > itemNameLimit)
                      }
                      onClick={saveSuggestedItem}
                    >
                      {exactItem ? <RotateCcw aria-hidden="true" /> : <Save aria-hidden="true" />}
                      <span className="min-w-0 break-words">
                        {exactItem
                          ? `Desarquivar “${exactItem.name}”`
                          : 'Usar e salvar como sugestão'}
                        {!exactItem && (
                          <span className="block text-xs font-normal">
                            {typedDescription.length > itemNameLimit
                              ? `Sugestões podem ter até ${itemNameLimit} caracteres.`
                              : 'Salva este nome como sugestão para esta categoria.'}
                          </span>
                        )}
                      </span>
                    </Button>
                  )}
                </div>
              )}
              {!typedDescription && !matchingItems.length && (
                <p className="px-3 py-4 text-sm text-muted-foreground">
                  Digite para que foi e salve para reutilizar na próxima vez em {category?.name}.
                </p>
              )}
              <CommandList
                label="Descrições salvas"
                hidden={itemName ? !itemResults.length : !matchingItems.length}
              >
                {!itemName && !!matchingItems.length && (
                  <CommandGroup heading="Mais usados">
                    {itemChoices(matchingItems.slice(0, itemQuickPickLimit))}
                  </CommandGroup>
                )}
                {!!itemResults.length && (
                  <CommandGroup heading="Todos os itens">{itemChoices(itemResults)}</CommandGroup>
                )}
              </CommandList>
            </Command>
            <Button variant="ghost" disabled={busy} onClick={() => move('form')}>
              Voltar
            </Button>
          </div>
        )}
        {step === 'duplicate' && (
          <>
            <TransactionList
              rows={duplicates}
              categories={categories}
              currency={wallet.currency}
              members={members}
              showMembers={wallet.memberIds.length > 1}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => move('form')}>
                Voltar
              </Button>
              <Button disabled={!canSave} onClick={() => save(true)}>
                Salvar mesmo assim
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
