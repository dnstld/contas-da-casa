import { lazy, Suspense, type ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { LoadingStatus, Skeleton } from '@/components/ui/skeleton';
import {
  money,
  periodTotals,
  summarize,
  type periodRange,
  type CashFlowEntry,
  type Category,
  type Currency,
  type Transaction,
} from './model';
import { FinanceState } from './state';

const summaryGrid = 'grid grid-cols-2 gap-3 sm:grid-cols-3';
const leadCard = 'col-span-2 sm:col-span-1';
const OverviewCharts = lazy(() => import('./overview-charts'));

function ChartSkeleton() {
  return (
    <Card className="min-w-0 gap-3 p-4" aria-hidden="true">
      <Skeleton className="h-5 w-36 max-w-full" />
      <Skeleton className="h-52 w-full" />
    </Card>
  );
}

function SummarySkeleton() {
  return (
    <div className={summaryGrid}>
      {[0, 1, 2].map((index) => (
        <Card key={index} className={`min-w-0 gap-3 p-4 ${index === 0 ? leadCard : ''}`}>
          <Skeleton className="h-4 w-24 max-w-full" />
          <Skeleton className="h-7 w-32 max-w-full" />
        </Card>
      ))}
    </div>
  );
}

export function OverviewLoading({ message }: { message: string }) {
  return (
    <LoadingStatus className="finance-scroll space-y-3" message={message}>
      <SummarySkeleton />
      <ChartSkeleton />
    </LoadingStatus>
  );
}

export function FinanceOverview({
  rows,
  categories,
  currency,
  range,
  history,
  periodError,
  historyError,
}: {
  rows: Transaction[] | undefined;
  categories: Category[];
  currency: Currency;
  range: ReturnType<typeof periodRange>;
  history: CashFlowEntry[] | undefined;
  periodError?: ReactNode;
  historyError?: ReactNode;
}) {
  const summary = summarize(rows ?? []);
  const { expense, income } = periodTotals(summary, categories);
  const net = income - expense;
  const spending = categories
    .filter((category) => category.type === 'expense')
    .map(({ id, name }) => ({ id, name, amount: summary.get(id)?.amount ?? 0 }))
    .filter(({ amount }) => amount > 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'pt-BR'));
  const topCategories = spending.slice(0, spending.length > 5 ? 4 : 5);
  const otherAmount = spending
    .slice(topCategories.length)
    .reduce((total, category) => total + category.amount, 0);
  const visibleSpending = otherAmount
    ? [...topCategories, { id: null, name: 'Demais categorias', amount: otherAmount }]
    : topCategories;
  const metrics = [
    {
      label: 'Resultado do período',
      value: net,
      color: net < 0 ? 'text-destructive' : net > 0 ? 'text-positive' : '',
    },
    { label: 'Entradas', value: income, color: 'text-positive' },
    { label: 'Gastos', value: expense, color: 'text-[#f2a58d]' },
  ];

  return (
    <div className="finance-scroll space-y-3">
      {periodError ??
        (rows ? (
          <dl className={summaryGrid}>
            {metrics.map(({ label, value, color }, index) => (
              <Card
                key={label}
                className={`min-w-0 gap-1 p-4 sm:p-5 ${index === 0 ? leadCard : ''}`}
              >
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className={`text-xl font-bold tabular-nums wrap-anywhere sm:text-2xl ${color}`}>
                  {money(value, currency)}
                </dd>
              </Card>
            ))}
          </dl>
        ) : (
          <LoadingStatus message="Carregando registros…">
            <SummarySkeleton />
          </LoadingStatus>
        ))}
      {rows?.length === 0 && (
        <FinanceState
          title="Nenhuma transação no período"
          description="Registre uma transação ou escolha outro período."
        />
      )}
      <Suspense fallback={<ChartSkeleton />}>
        <OverviewCharts
          period={rows?.length ? { rows, range, spending: visibleSpending, expense } : undefined}
          categories={categories}
          currency={currency}
          history={history}
          historyFallback={
            historyError ?? (
              <LoadingStatus message="Carregando histórico anual…">
                <ChartSkeleton />
              </LoadingStatus>
            )
          }
        />
      </Suspense>
    </div>
  );
}
