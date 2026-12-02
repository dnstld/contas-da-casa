import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from '@/components/ui/item';
import { Skeleton } from '@/components/ui/skeleton';
import {
  dayLabel,
  memberName,
  money,
  summarize,
  type Category,
  type Currency,
  type Member,
  type Transaction,
} from './model';

const totalsRow = 'mb-2 grid shrink-0 grid-cols-2 gap-x-3 border-b pb-2';
const totalLabel = 'text-xs text-muted-foreground';
const totalAmount = 'text-xl font-bold tabular-nums wrap-anywhere';

function initials(name?: string | null) {
  const words = (name ?? '').trim().split(/\s+/);
  const first = words[0];
  if (!first) return '?';
  return (
    words.length === 1 ? first.slice(0, 2) : first[0] + words[words.length - 1][0]
  ).toUpperCase();
}

export function Totals({
  rows,
  categories,
  currency,
}: {
  rows: Transaction[];
  categories: Category[];
  currency: Currency;
}) {
  const summary = summarize(rows);
  const totals = { expense: 0, income: 0 };
  for (const category of categories) totals[category.type] += summary.get(category.id)?.amount ?? 0;
  return (
    <dl className={totalsRow}>
      <div>
        <dt className={totalLabel}>Gastos</dt>
        <dd className={totalAmount}>{money(totals.expense, currency)}</dd>
      </div>
      <div className="text-right">
        <dt className={totalLabel}>Entradas</dt>
        <dd className={`${totalAmount} text-positive`}>{money(totals.income, currency)}</dd>
      </div>
    </dl>
  );
}

export function TotalsSkeleton() {
  return (
    <div className={totalsRow} aria-hidden="true">
      <div className="grid content-start gap-2">
        <Skeleton className="h-3 w-12 max-w-full" />
        <Skeleton className="h-6 w-28 max-w-full" />
      </div>
      <div className="grid content-start justify-items-end gap-2">
        <Skeleton className="h-3 w-14 max-w-full" />
        <Skeleton className="h-6 w-28 max-w-full" />
      </div>
    </div>
  );
}

export function TransactionList({
  rows,
  categories,
  currency,
  members,
  showMembers,
  showDayTotals = false,
  onEdit,
}: {
  rows: Transaction[];
  categories: Category[];
  currency: Currency;
  members: Member[];
  showMembers: boolean;
  showDayTotals?: boolean;
  onEdit?: (transaction: Transaction) => void;
}) {
  const byCategory = new Map(categories.map((category) => [category.id, category]));
  const days = new Map<string, { transactions: Transaction[]; expenses: number }>();
  for (const row of rows) {
    const day = days.get(row.occurred_at) ?? { transactions: [], expenses: 0 };
    day.transactions.push(row);
    if (byCategory.get(row.category_id)?.type === 'expense') day.expenses += row.amount_cents;
    days.set(row.occurred_at, day);
  }
  const byMember = new Map(members.map((member) => [member.user_id, member]));
  return (
    <div className="finance-scroll">
      {[...days].map(([date, { transactions, expenses }]) => (
        <section key={date} aria-label={dayLabel(date)} className="space-y-1 py-3">
          <h2 className="flex flex-wrap items-baseline gap-x-3 text-sm font-bold text-muted-foreground">
            {dayLabel(date)}
            {showDayTotals && (
              <span className="ms-auto text-end tabular-nums wrap-anywhere">
                <span className="sr-only">Gastos do dia </span>
                {money(expenses, currency)}
              </span>
            )}
          </h2>
          <ItemGroup>
            {transactions.map((item, index) => {
              const category = byCategory.get(item.category_id);
              const income = category?.type === 'income';
              const beneficiary = item.on_behalf_of || item.created_by;
              const subject = beneficiary ? byMember.get(beneficiary) : undefined;
              const attribution =
                showMembers && beneficiary
                  ? [
                      memberName(byMember.get(beneficiary)),
                      item.on_behalf_of && item.created_by
                        ? `por ${memberName(byMember.get(item.created_by))}`
                        : null,
                      item.updated_by && item.updated_by !== item.created_by
                        ? `editado por ${memberName(byMember.get(item.updated_by))}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : '';
              const content = (
                <>
                  <ItemMedia>
                    <Avatar aria-hidden="true" className="size-9">
                      {subject?.avatar_url && (
                        <AvatarImage src={subject.avatar_url} alt="" referrerPolicy="no-referrer" />
                      )}
                      <AvatarFallback>{initials(subject?.display_name)}</AvatarFallback>
                    </Avatar>
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="font-bold">
                      {category?.name ?? 'Categoria indisponível'}
                    </ItemTitle>
                    {item.description && <ItemDescription>{item.description}</ItemDescription>}
                    {attribution && (
                      <ItemDescription className="text-xs">{attribution}</ItemDescription>
                    )}
                  </ItemContent>
                  <span
                    className={`shrink-0 text-sm font-bold whitespace-nowrap tabular-nums ${income ? 'text-positive' : ''}`}
                  >
                    {category && (income ? '+' : '−')}
                    {money(item.amount_cents, currency)}
                  </span>
                </>
              );
              return (
                <li key={item.id}>
                  {index > 0 && <ItemSeparator />}
                  <Item size="sm" className="min-h-11 w-full" asChild={!!onEdit}>
                    {onEdit ? (
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="hover:bg-accent/50"
                      >
                        {content}
                      </button>
                    ) : (
                      content
                    )}
                  </Item>
                </li>
              );
            })}
          </ItemGroup>
        </section>
      ))}
    </div>
  );
}
