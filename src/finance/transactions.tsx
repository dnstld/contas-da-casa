import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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

const transactionCardContent = 'flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left';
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
          <ul className="space-y-2">
            {transactions.map((item) => {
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
                  <Avatar aria-hidden="true" className="size-9">
                    {subject?.avatar_url && (
                      <AvatarImage src={subject.avatar_url} alt="" referrerPolicy="no-referrer" />
                    )}
                    <AvatarFallback>{initials(subject?.display_name)}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block break-words text-sm font-bold">
                      {category?.name ?? 'Categoria indisponível'}
                    </span>
                    {item.description && (
                      <span className="block break-words text-sm text-muted-foreground">
                        {item.description}
                      </span>
                    )}
                    {attribution && (
                      <span className="block break-words text-xs text-muted-foreground">
                        {attribution}
                      </span>
                    )}
                  </span>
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
                  <Card className="py-0">
                    {onEdit ? (
                      <Button
                        onClick={() => onEdit(item)}
                        variant="ghost"
                        className={`${transactionCardContent} h-auto justify-start rounded-xl whitespace-normal`}
                      >
                        {content}
                      </Button>
                    ) : (
                      <div className={transactionCardContent}>{content}</div>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
