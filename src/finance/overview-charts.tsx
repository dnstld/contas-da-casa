import { useState, type ReactNode } from 'react';
import { MasonryGrid } from '@egjs/react-grid';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { money, type CashFlowEntry, type Category, type Currency, type Kind } from './model';
import { CategorySpendingChanges, YearComparison } from './year-comparison';

const colors = {
  income: '#9ae8bc',
  expense: '#f2a58d',
  balance: '#c4b5fd',
};
const spendingColors = [colors.expense, '#b8a5f1', '#79cde5', '#e7cd80', '#a6b0bd'];
const compactNumber = new Intl.NumberFormat('pt-BR', { notation: 'compact' });
const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 1,
});
const shortMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
});
const fullMonth = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });

type Range = { start: string; end: string };
type Spending = { id: string | null; name: string; amount: number };
type Point = Record<Kind, number> & { key: string; balance: number };
type Granularity = 'day' | 'month' | 'year';

function totalsByDate(rows: CashFlowEntry[], categories: Map<string, Category>, keyLength: number) {
  const totals = new Map<string, Record<Kind, number>>();
  for (const row of rows) {
    const category = categories.get(row.category_id);
    if (!category) continue;
    const key = row.occurred_at.slice(0, keyLength);
    const entry = totals.get(key) ?? { income: 0, expense: 0 };
    entry[category.type] += row.amount_cents;
    totals.set(key, entry);
  }
  return totals;
}

function periodCashFlow(
  rows: CashFlowEntry[],
  categories: Map<string, Category>,
  { start, end }: Range,
) {
  const first = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  const monthly = (+last - +first) / 86_400_000 > 31;
  const keyLength = monthly ? 7 : 10;
  const totals = totalsByDate(rows, categories, keyLength);
  const points: Point[] = [];
  let balance = 0;
  for (const date = first; date < last;) {
    const key = date.toISOString().slice(0, keyLength);
    const { income, expense } = totals.get(key) ?? { income: 0, expense: 0 };
    balance += income - expense;
    points.push({ key, income, expense, balance });
    if (monthly) date.setUTCMonth(date.getUTCMonth() + 1);
    else date.setUTCDate(date.getUTCDate() + 1);
  }
  return { points, monthly };
}

function annualCashFlow(rows: CashFlowEntry[], categories: Map<string, Category>) {
  const totals = totalsByDate(rows, categories, 4);
  const years = [...totals.keys()].sort();
  if (!years.length) return [];
  const first = Number(years[0]);
  const last = Number(years[years.length - 1]);
  return Array.from({ length: last - first + 1 }, (_, index): Point => {
    const key = String(first + index).padStart(4, '0');
    const { income, expense } = totals.get(key) ?? { income: 0, expense: 0 };
    return { key, income, expense, balance: income - expense };
  });
}

function chartDate(key: string) {
  return new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00Z`);
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      className="size-2.5 shrink-0 rounded-[3px]"
      style={{ backgroundColor: color }}
      aria-hidden="true"
    />
  );
}

function CashFlowChart({
  points,
  granularity,
  currency,
}: {
  points: Point[];
  granularity: Granularity;
  currency: Currency;
}) {
  const [showBalance, setShowBalance] = useState(false);
  const annual = granularity === 'year';
  const monthly = granularity === 'month';
  const title = annual ? 'Histórico anual' : 'Fluxo de caixa';
  const headingId = annual ? 'overview-annual' : 'overview-flow';
  const balanceLabel = annual ? 'Resultado anual' : 'Resultado acumulado';
  const legend = showBalance
    ? [{ label: balanceLabel, color: colors.balance }]
    : [
        { label: 'Entradas', color: colors.income },
        { label: 'Gastos', color: colors.expense },
      ];

  return (
    <Card className="min-w-0 gap-4 p-4 sm:p-5" role="region" aria-labelledby={headingId}>
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div>
          <h2 id={headingId} className="text-lg font-bold">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {annual ? 'Todos os anos' : monthly ? 'Por mês' : 'Por dia'} · {currency}
          </p>
        </div>
        <div
          role="group"
          aria-label="Modo do gráfico"
          className="flex gap-0.5 rounded-lg bg-background p-0.5"
        >
          {[
            { label: 'Comparar', balance: false },
            { label: annual ? 'Resultado' : 'Acumulado', balance: true },
          ].map(({ label, balance }) => (
            <Button
              key={label}
              type="button"
              size="sm"
              variant="ghost"
              className="text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
              aria-pressed={showBalance === balance}
              onClick={() => setShowBalance(balance)}
            >
              {label}
            </Button>
          ))}
        </div>
      </header>
      <div className="h-52 min-w-0 sm:h-60">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ComposedChart
            key={showBalance ? 'balance' : 'comparison'}
            data={points}
            title={
              showBalance
                ? balanceLabel
                : annual
                  ? 'Entradas e gastos por ano'
                  : 'Entradas e gastos no período'
            }
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="3 4" />
            <XAxis
              dataKey="key"
              tickFormatter={(key: string) =>
                annual
                  ? key
                  : (monthly ? shortMonth : shortDate).format(chartDate(key)).replace('.', '')
              }
              tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={18}
              tickMargin={8}
            />
            <YAxis
              domain={[(min: number) => Math.min(min, 0), (max: number) => Math.max(max, 0)]}
              tickFormatter={(cents: number) => compactNumber.format(cents / 100)}
              tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
              tickCount={5}
              tickLine={false}
              axisLine={false}
              width={42}
            />
            <Tooltip
              labelFormatter={(key) =>
                !annual && typeof key === 'string'
                  ? (monthly ? fullMonth : fullDate).format(chartDate(key))
                  : key
              }
              formatter={(value) => (typeof value === 'number' ? money(value, currency) : value)}
              cursor={{ fill: 'var(--color-border)', stroke: 'var(--color-muted-foreground)' }}
              contentStyle={{
                background: 'var(--color-popover)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)',
                fontSize: 13,
                boxShadow: '0 4px 16px #0005',
              }}
            />
            <ReferenceLine y={0} stroke="var(--color-border)" />
            {showBalance ? (
              <Line
                dataKey="balance"
                name={balanceLabel}
                stroke={colors.balance}
                strokeWidth={2.5}
                dot={points.length === 1}
                isAnimationActive={false}
              />
            ) : (
              <>
                <Bar
                  dataKey="income"
                  name="Entradas"
                  fill={colors.income}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="expense"
                  name="Gastos"
                  fill={colors.expense}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {legend.map(({ label, color }) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <Swatch color={color} />
            {label}
          </span>
        ))}
      </div>
    </Card>
  );
}

function SpendingChart({
  spending,
  total,
  currency,
}: {
  spending: Spending[];
  total: number;
  currency: Currency;
}) {
  const [selectedId, setSelectedId] = useState<Spending['id']>();
  const selected = spending.find(({ id }) => id === selectedId);
  const data = spending.map((category, index) => ({
    ...category,
    fill: spendingColors[index],
    fillOpacity: !selected || selected.id === category.id ? 1 : 0.3,
  }));
  const select = (id: Spending['id']) =>
    setSelectedId((previous) => (previous === id ? undefined : id));

  return (
    <Card className="min-w-0 gap-3 p-4 sm:p-5" role="region" aria-labelledby="overview-spending">
      <h2 id="overview-spending" className="text-lg font-bold">
        Gastos por categoria
      </h2>
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum gasto no período.</p>
      ) : (
        <>
          <div className="relative mx-auto h-52 w-full max-w-64">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart accessibilityLayer={false} aria-hidden="true">
                <Pie
                  data={data}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius="77%"
                  outerRadius="97%"
                  stroke="var(--color-card)"
                  cornerRadius={4}
                  paddingAngle={data.length > 1 ? 3 : 0}
                  isAnimationActive={false}
                  onClick={(_sector, index) => select(data[index].id)}
                  className="cursor-pointer"
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div aria-live="polite" className="w-[54%] px-1">
                <p className="truncate text-xs text-muted-foreground">
                  {selected?.name ?? 'Total de gastos'}
                </p>
                <p className="text-lg font-bold tabular-nums wrap-anywhere">
                  {money(selected?.amount ?? total, currency)}
                </p>
              </div>
            </div>
          </div>
          <ul className="space-y-0.5">
            {data.map(({ id, name, amount, fill }) => (
              <li key={id ?? 'other'}>
                <Button
                  type="button"
                  variant="ghost"
                  aria-pressed={selected?.id === id}
                  className="h-auto min-h-9 w-full gap-2 px-2 text-left whitespace-normal aria-pressed:bg-muted"
                  onClick={() => select(id)}
                >
                  <Swatch color={fill} />
                  <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                  <span className="text-right font-bold tabular-nums">
                    {money(amount, currency)}
                  </span>
                  <span className="min-w-11 text-right text-xs text-muted-foreground tabular-nums">
                    {percent.format(amount / total)}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export default function OverviewCharts({
  period,
  categories,
  currency,
  history,
  historyFallback,
}: {
  period?: {
    rows: CashFlowEntry[];
    range: Range;
    spending: Spending[];
    expense: number;
  };
  categories: Category[];
  currency: Currency;
  history: CashFlowEntry[] | undefined;
  historyFallback: ReactNode;
}) {
  const byCategory = new Map(categories.map((category) => [category.id, category]));
  const flow = period && periodCashFlow(period.rows, byCategory, period.range);
  return (
    <MasonryGrid
      className="relative"
      gap={12}
      align="stretch"
      maxStretchColumnSize={700}
      useResizeObserver
      observeChildren
    >
      {history?.length ? (
        <div key="comparison" data-grid-column={2} className="min-w-0">
          <YearComparison rows={history} categories={categories} currency={currency} />
        </div>
      ) : null}
      {flow && period && (
        <div key="period-flow" className="min-w-0">
          <CashFlowChart
            points={flow.points}
            granularity={flow.monthly ? 'month' : 'day'}
            currency={currency}
          />
        </div>
      )}
      {period && (
        <div key="period-spending" className="min-w-0">
          <SpendingChart spending={period.spending} total={period.expense} currency={currency} />
        </div>
      )}
      <div key="annual-flow" data-grid-column={period ? 1 : 2} className="min-w-0">
        {history ? (
          <AnnualCashFlowChart rows={history} categories={byCategory} currency={currency} />
        ) : (
          historyFallback
        )}
      </div>
      {history?.length ? (
        <CategorySpendingChanges
          key="category-changes"
          rows={history}
          categories={categories}
          currency={currency}
        />
      ) : null}
    </MasonryGrid>
  );
}

function AnnualCashFlowChart({
  rows,
  categories,
  currency,
}: {
  rows: CashFlowEntry[];
  categories: Map<string, Category>;
  currency: Currency;
}) {
  const points = annualCashFlow(rows, categories);
  if (!points.length) {
    return (
      <Card className="min-w-0 gap-3 p-4 sm:p-5" role="region" aria-labelledby="overview-annual">
        <h2 id="overview-annual" className="text-lg font-bold">
          Histórico anual
        </h2>
        <p className="text-sm text-muted-foreground">Nenhuma transação no histórico da carteira.</p>
      </Card>
    );
  }
  return <CashFlowChart points={points} granularity="year" currency={currency} />;
}
