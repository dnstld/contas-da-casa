import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  dateKey,
  money,
  monthLabels,
  type CashFlowEntry,
  type Category,
  type Currency,
} from './model';
import {
  buildYearComparison,
  categorySpendingChanges,
  comparisonDays,
  readYearComparison,
  yearComparisonTotals,
  type ComparisonInterval,
  type ComparisonMetric,
} from './year-comparison-model';

const palette = ['#9ae8bc', '#c4b5fd', '#f2a58d', '#79cde5', '#e7cd80', '#f6a8cc'];
const compactNumber = new Intl.NumberFormat('pt-BR', { notation: 'compact' });
const shortDay = (day: string) => day.split('-').reverse().join('/');
const axisTicks = {
  day: [1, 61, 122, 183, 245, 306, 366],
  week: [1, 13, 26, 39, 53],
  month: [1, 3, 5, 7, 9, 12],
};

const intervals = [
  { value: 'day', label: 'Dia' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
] as const;
const metrics = [
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Entradas' },
  { value: 'net', label: 'Resultado' },
] as const;
const displays = [
  { value: 'cumulative', label: 'Acumulado' },
  { value: 'interval', label: 'Por intervalo' },
] as const;
const totalScopes = [
  { value: 'full', label: 'Ano inteiro' },
  { value: 'aligned', label: 'Até hoje' },
] as const;

function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap gap-0.5 rounded-lg bg-background p-0.5"
    >
      {options.map((option) => (
        <Button
          key={option.value}
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-10 text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

function slotLabel(interval: ComparisonInterval, slot: number, short = false) {
  if (interval === 'month') return monthLabels[slot - 1];
  if (interval === 'week') return short ? `S${slot}` : `Semana ${slot} do ano`;
  return shortDay(comparisonDays[slot - 1]);
}

export function YearComparison({
  rows,
  categories,
  currency,
}: {
  rows: CashFlowEntry[];
  categories: Category[];
  currency: Currency;
}) {
  const [interval, setInterval] = useState<ComparisonInterval>('week');
  const [metric, setMetric] = useState<ComparisonMetric>('expense');
  const [display, setDisplay] = useState<'cumulative' | 'interval'>('cumulative');
  const [scope, setScope] = useState<'full' | 'aligned'>('full');
  const [hiddenYears, setHiddenYears] = useState<string[]>([]);
  const today = dateKey(new Date());
  const history = useMemo(
    () => readYearComparison(rows, categories, today),
    [rows, categories, today],
  );
  const points = useMemo(
    () => buildYearComparison(history, today, interval, metric, display === 'cumulative'),
    [history, today, interval, metric, display],
  );
  const years = [...history.keys()]
    .sort()
    .reverse()
    .map((year, index) => ({
      year,
      color: palette[index % palette.length],
      dash: index < palette.length ? undefined : `${3 + Math.floor(index / palette.length) * 2} 4`,
    }));
  const visibleYears = years.filter(({ year }) => !hiddenYears.includes(year));
  const totals = yearComparisonTotals(
    history,
    scope === 'aligned' ? today.slice(5) : '12-31',
  ).filter(({ year }) => !hiddenYears.includes(year));
  const currentYear = today.slice(0, 4);
  const title = metrics.find(({ value }) => value === metric)?.label;
  const intervalDescription =
    interval === 'week'
      ? 'Semanas de 7 dias a partir de 1º de janeiro.'
      : interval === 'day'
        ? 'Dias alinhados pela data do calendário.'
        : 'Meses alinhados pelo calendário.';

  return (
    <Card className="min-w-0 gap-4 p-4 sm:p-5" role="region" aria-labelledby="year-comparison">
      <header className="space-y-1">
        <h2 id="year-comparison" className="text-lg font-bold">
          Comparação entre anos
        </h2>
        <p className="text-xs text-muted-foreground">
          {intervalDescription} · {currency}
        </p>
      </header>
      {years.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma transação para comparar.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Segments
              label="Intervalo da comparação"
              value={interval}
              options={intervals}
              onChange={setInterval}
            />
            <Segments
              label="Métrica da comparação"
              value={metric}
              options={metrics}
              onChange={setMetric}
            />
            <Segments
              label="Exibição da comparação"
              value={display}
              options={displays}
              onChange={setDisplay}
            />
          </div>
          <div className="h-56 min-w-0 sm:h-72">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart
                data={points}
                title={`${title} por ano, ${display === 'cumulative' ? 'acumulado' : 'por intervalo'}`}
                margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-border)"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="slot"
                  type="number"
                  domain={[1, points.length]}
                  ticks={axisTicks[interval]}
                  tickFormatter={(slot: number) => slotLabel(interval, slot, true)}
                  tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={11}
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
                  labelFormatter={(slot) =>
                    typeof slot === 'number' ? slotLabel(interval, slot) : slot
                  }
                  formatter={(value) =>
                    typeof value === 'number' ? money(value, currency) : value
                  }
                  contentStyle={{
                    background: 'var(--color-popover)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius)',
                    fontSize: 13,
                    maxHeight: '12rem',
                    overflowY: 'auto',
                  }}
                />
                {visibleYears.map(({ year, color, dash }) => (
                  <Line
                    key={year}
                    type={display === 'cumulative' ? 'stepAfter' : 'linear'}
                    dataKey={`values.${year}`}
                    name={year}
                    stroke={color}
                    strokeDasharray={dash}
                    strokeWidth={2}
                    dot={points[1].values[year] === null ? { r: 3 } : false}
                    activeDot={{ r: 4 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div role="group" aria-label="Anos visíveis" className="flex flex-wrap gap-1">
            {years.map(({ year, color, dash }) => {
              const visible = !hiddenYears.includes(year);
              return (
                <Button
                  key={year}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-10 text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
                  aria-pressed={visible}
                  disabled={visible && visibleYears.length === 1}
                  onClick={() =>
                    setHiddenYears((previous) =>
                      visible ? [...previous, year] : previous.filter((hidden) => hidden !== year),
                    )
                  }
                >
                  <span
                    className={`w-3 border-t-2 ${dash ? 'border-dashed' : ''}`}
                    style={{ borderColor: color }}
                    aria-hidden="true"
                  />
                  {year}
                </Button>
              );
            })}
          </div>
          {history.has(currentYear) && (
            <p className="text-xs text-muted-foreground">
              {currentYear} até {shortDay(today.slice(5))}.
            </p>
          )}
          <details className="border-t pt-3">
            <summary className="w-fit cursor-pointer py-2 text-sm font-bold">
              Ver totais por ano
            </summary>
            <div className="mt-2 space-y-3">
              <Segments
                label="Período dos totais"
                value={scope}
                options={totalScopes}
                onChange={setScope}
              />
              {scope === 'aligned' && (
                <p className="text-xs text-muted-foreground">
                  De 01/01 a {shortDay(today.slice(5))} em cada ano.
                </p>
              )}
              <table className="w-full table-fixed text-left text-xs sm:text-sm">
                <caption className="sr-only">
                  Entradas, gastos e resultado dos anos visíveis
                </caption>
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="w-[15%] py-2">
                      Ano
                    </th>
                    <th scope="col" className="text-end">
                      Entradas
                    </th>
                    <th scope="col" className="text-end">
                      Gastos
                    </th>
                    <th scope="col" className="text-end">
                      Resultado
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y border-t tabular-nums">
                  {totals.map(({ year, income, expense, net }) => (
                    <tr key={year}>
                      <th scope="row" className="py-2 font-bold">
                        {year}
                      </th>
                      {[income, expense, net].map((value, index) => (
                        <td key={index} className="py-2 pl-1 text-end wrap-anywhere">
                          {money(value, currency)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </Card>
  );
}

export function CategorySpendingChanges({
  rows,
  categories,
  currency,
}: {
  rows: CashFlowEntry[];
  categories: Category[];
  currency: Currency;
}) {
  const today = dateKey(new Date());
  const year = Number(today.slice(0, 4));
  const changes = categorySpendingChanges(rows, categories, today);
  if (!changes) return null;
  const maxChange = Math.abs(changes[0]?.difference ?? 1);
  return (
    <Card
      className="min-w-0 gap-4 p-4 sm:p-5"
      role="region"
      aria-labelledby="category-spending-changes"
    >
      <header className="space-y-1">
        <h2 id="category-spending-changes" className="text-lg font-bold">
          Variação de gastos por categoria
        </h2>
        <p className="text-xs text-muted-foreground">
          {year} comparado a {year - 1} · De 01/01 a {shortDay(today.slice(5))}
        </p>
      </header>
      {changes.length ? (
        <ul className="space-y-3">
          {changes.slice(0, 5).map(({ id, name, difference }) => (
            <li key={id} className="space-y-1">
              <div className="flex flex-wrap justify-between gap-x-3 text-sm">
                <span className="min-w-0 wrap-anywhere">{name}</span>
                <span
                  className={`ml-auto font-bold tabular-nums ${difference > 0 ? 'text-[#f2a58d]' : 'text-positive'}`}
                >
                  {difference > 0 ? '+' : ''}
                  {money(difference, currency)}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="relative flex h-1.5 overflow-hidden rounded-full bg-muted"
              >
                <div className="flex w-1/2 justify-end">
                  {difference < 0 && (
                    <span
                      className="bg-positive"
                      style={{ width: `${(-difference / maxChange) * 100}%` }}
                    />
                  )}
                </div>
                <div className="w-1/2">
                  {difference > 0 && (
                    <span
                      className="block h-full bg-[#f2a58d]"
                      style={{ width: `${(difference / maxChange) * 100}%` }}
                    />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Os gastos por categoria ficaram iguais.</p>
      )}
    </Card>
  );
}
