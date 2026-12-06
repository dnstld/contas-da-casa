import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ArrowDownLeft, ArrowUpRight, List, Pencil, Plus, Tags } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Form, TextField } from '@/components/ui/form';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CategoryItems } from './category-items';
import { saveCategory } from './data';
import {
  money,
  periodLabel,
  summarize,
  type Category,
  type CategoryItem,
  type Kind,
  type Member,
  type Period,
  type Transaction,
  type Wallet,
} from './model';
import { FinanceState } from './state';
import { TransactionList } from './transactions';

export function KindTabs({
  value,
  onChange,
  noun = false,
  fullWidth = false,
  variant = 'default',
}: {
  value: Kind;
  onChange: (value: Kind) => void;
  noun?: boolean;
  fullWidth?: boolean;
  variant?: 'default' | 'line';
}) {
  return (
    <Tabs value={value} onValueChange={(value) => onChange(value as Kind)}>
      <TabsList
        aria-label={noun ? 'Tipo de registro' : 'Tipos de categoria'}
        fullWidth={fullWidth}
        variant={variant}
        className={
          variant === 'line'
            ? 'border-b p-0 group-data-[orientation=horizontal]/tabs:h-11 [&_[data-slot=tabs-trigger]]:after:-bottom-px'
            : undefined
        }
      >
        <TabsTrigger value="expense">{noun ? 'Despesa' : 'Gastos'}</TabsTrigger>
        <TabsTrigger value="income">{noun ? 'Receita' : 'Entradas'}</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

export function CategoryForm({
  category,
  type,
  name: initialName = '',
  fixedType,
  online,
  client,
  wallet,
  onCancel,
  onSaved,
}: {
  category?: Category;
  type: Kind;
  name?: string;
  fixedType?: boolean;
  online: boolean;
  client: SupabaseClient;
  wallet: Wallet;
  onCancel: () => void;
  onSaved: (category: Category) => void;
}) {
  const [name, setName] = useState(category?.name ?? initialName);
  const [kind, setKind] = useState(category?.type ?? type);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    const cancel = () => saving.current?.abort();
    window.addEventListener('offline', cancel);
    return () => {
      window.removeEventListener('offline', cancel);
      cancel();
    };
  }, [online]);
  async function save(archive?: boolean) {
    if (!online || navigator.onLine === false || saving.current || !name.trim()) return;
    const controller = new AbortController();
    saving.current = controller;
    setBusy(true);
    setError('');
    try {
      const change =
        archive !== undefined
          ? { archived_at: archive ? new Date().toISOString() : null }
          : category
            ? { name: name.trim() }
            : { name: name.trim(), type: kind };
      const saved = await saveCategory(client, wallet.id, change, controller.signal, category?.id);
      if (!controller.signal.aborted) onSaved(saved);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(
        typeof cause === 'object' && cause && 'code' in cause && cause.code === '23505'
          ? 'Já existe uma categoria com esse nome.'
          : 'Não foi possível salvar a categoria. Tente novamente.',
      );
    } finally {
      saving.current = null;
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void save();
  }
  return (
    <Form onSubmit={submit}>
      {!category && !fixedType && <KindTabs value={kind} onChange={setKind} noun fullWidth />}
      <TextField
        id="category-name"
        label="Nome da categoria"
        autoFocus
        maxLength={40}
        required
        value={name}
        disabled={busy}
        onChange={(event) => setName(event.target.value)}
      />
      {error && <FinanceState kind="error" title="Categoria não salva" description={error} />}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {category && (
          <Button
            type="button"
            className="mr-auto"
            variant="outline"
            disabled={!online || busy}
            onClick={() => void save(!category.archived_at)}
          >
            {category.archived_at ? 'Restaurar' : 'Arquivar'}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!online || busy || !name.trim()}>
          {category ? 'Salvar' : 'Criar categoria'}
        </Button>
      </div>
    </Form>
  );
}

export function Categories({
  categories,
  items,
  wallet,
  client,
  online,
  accountIsCurrent,
  rows,
  members,
  period,
  onCategorySaved,
  onItemSaved,
  onItemRemoved,
}: {
  categories: Category[];
  items: CategoryItem[];
  wallet: Wallet;
  client: SupabaseClient;
  online: boolean;
  accountIsCurrent: () => boolean;
  rows: Transaction[];
  members: Member[];
  period: Period;
  onCategorySaved: (category: Category) => void;
  onItemSaved: (item: CategoryItem) => void;
  onItemRemoved: (id: string) => void;
}) {
  const [kind, setKind] = useState<Kind>('expense');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [managingId, setManagingId] = useState<string | null>(null);
  const managing = categories.find(({ id }) => id === managingId);
  const [showArchived, setShowArchived] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const activity = summarize(rows);
  const ordered = categories
    .filter((category) => category.type === kind && (showArchived || !category.archived_at))
    .sort(
      (a, b) =>
        (activity.get(b.id)?.amount ?? 0) - (activity.get(a.id)?.amount ?? 0) ||
        a.name.localeCompare(b.name, 'pt-BR'),
    );
  function open(category: Category | 'new') {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditing(category);
  }
  function closeItems() {
    setManagingId(null);
    requestAnimationFrame(() => opener.current?.focus());
  }
  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Categorias</h1>
        <Button className="min-h-11" disabled={!online} onClick={() => open('new')}>
          <Plus aria-hidden="true" /> Nova categoria
        </Button>
      </div>
      <KindTabs value={kind} onChange={setKind} fullWidth variant="line" />
      {categories.some((category) => category.type === kind && category.archived_at) && (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 self-start"
          aria-pressed={showArchived}
          onClick={() => setShowArchived((value) => !value)}
        >
          {showArchived ? 'Ocultar arquivadas' : 'Mostrar arquivadas'}
        </Button>
      )}
      {ordered.length === 0 ? (
        <FinanceState
          title="Nenhuma categoria"
          description="Crie uma categoria para organizar suas transações."
        />
      ) : (
        <div className="finance-scroll grid gap-3 sm:grid-cols-2">
          {ordered.map((category) => {
            const total = activity.get(category.id);
            const count = total?.count ?? 0;
            const isIncome = category.type === 'income';
            return (
              <Card className="min-w-0 gap-3 p-3 sm:p-4" key={category.id}>
                <CardHeader className="flex items-start gap-3 p-0">
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                      isIncome
                        ? 'bg-positive-surface/50 text-positive'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {isIncome ? (
                      <ArrowDownLeft aria-hidden="true" className="size-4" />
                    ) : (
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold wrap-anywhere">{category.name}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-xs text-muted-foreground">
                        {count === 1 ? '1 transação' : `${count} transações`}
                      </p>
                      {category.archived_at && <Badge variant="outline">Arquivada</Badge>}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <p
                    className={`text-xl font-semibold wrap-anywhere tabular-nums ${isIncome ? 'text-positive' : ''}`}
                  >
                    {money(total?.amount ?? 0, wallet.currency)}
                  </p>
                </CardContent>
                <CardFooter className="mt-auto flex-wrap gap-1 border-t p-0 pt-2">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        aria-label={`Ver transações de ${category.name}`}
                      >
                        <List aria-hidden="true" /> Transações
                      </Button>
                    </DialogTrigger>
                    <DialogContent showCloseButton={false} className="flex max-h-[85dvh] flex-col">
                      <DialogHeader className="shrink-0">
                        <DialogTitle>{category.name}</DialogTitle>
                        <DialogDescription>{periodLabel(period)}</DialogDescription>
                      </DialogHeader>
                      {count ? (
                        <TransactionList
                          rows={rows.filter((row) => row.category_id === category.id)}
                          categories={categories}
                          currency={wallet.currency}
                          members={members}
                          showMembers={wallet.memberIds.length > 1}
                        />
                      ) : (
                        <FinanceState
                          title="Nenhuma transação no período"
                          description="Escolha outro período para ver mais registros."
                        />
                      )}
                      <DialogClose asChild>
                        <Button variant="outline" className="shrink-0">
                          Fechar
                        </Button>
                      </DialogClose>
                    </DialogContent>
                  </Dialog>
                  <div className="ml-auto flex items-center gap-1">
                    {!category.archived_at && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-11 text-muted-foreground"
                        aria-label={`Gerenciar itens de ${category.name}`}
                        onClick={(event) => {
                          opener.current = event.currentTarget;
                          setManagingId(category.id);
                        }}
                      >
                        <Tags aria-hidden="true" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-11 text-muted-foreground"
                      aria-label={`Editar ${category.name}`}
                      onClick={() => open(category)}
                      disabled={!online}
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <SheetContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
        >
          <SheetHeader>
            <SheetTitle>{editing === 'new' ? 'Nova categoria' : 'Editar categoria'}</SheetTitle>
            <SheetDescription>
              {editing === 'new'
                ? 'Escolha o tipo e dê um nome à categoria.'
                : 'Altere o nome ou gerencie o arquivamento da categoria.'}
            </SheetDescription>
          </SheetHeader>
          {editing && (
            <CategoryForm
              category={editing === 'new' ? undefined : editing}
              type={kind}
              wallet={wallet}
              client={client}
              online={online}
              onCancel={() => setEditing(null)}
              onSaved={(category) => {
                setKind(category.type);
                setEditing(null);
                onCategorySaved(category);
              }}
            />
          )}
        </SheetContent>
      </Sheet>
      {managing && (
        <CategoryItems
          category={managing}
          items={items}
          wallet={wallet}
          client={client}
          accountIsCurrent={accountIsCurrent}
          onClose={closeItems}
          onSaved={onItemSaved}
          onRemoved={onItemRemoved}
        />
      )}
    </div>
  );
}
