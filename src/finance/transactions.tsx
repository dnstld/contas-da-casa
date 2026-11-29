import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
    <dl className="mb-2 space-y-2 border-b pb-4">
      <div>
        <dt className="text-sm text-muted-foreground">Gastos</dt>
        <dd className="text-3xl font-bold tabular-nums">{money(totals.expense, currency)}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted-foreground">Entradas</dt>
        <dd className="text-lg font-bold text-positive tabular-nums">
          {money(totals.income, currency)}
        </dd>
      </div>
    </dl>
  );
}

export function TransactionList({
  rows,
  categories,
  currency,
  members,
  showMembers,
  onEdit,
}: {
  rows: Transaction[];
  categories: Category[];
  currency: Currency;
  members: Member[];
  showMembers: boolean;
  onEdit?: (transaction: Transaction) => void;
}) {
  const days = new Map<string, Transaction[]>();
  for (const row of rows) {
    const day = days.get(row.occurred_at);
    if (day) day.push(row);
    else days.set(row.occurred_at, [row]);
  }
  const byCategory = new Map(categories.map((category) => [category.id, category]));
  const byMember = new Map(members.map((member) => [member.user_id, member]));
  return (
    <div>
      {[...days].map(([date, transactions]) => (
        <section key={date} aria-label={dayLabel(date)} className="space-y-1 py-3">
          <h2 className="text-sm font-bold text-muted-foreground">{dayLabel(date)}</h2>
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
