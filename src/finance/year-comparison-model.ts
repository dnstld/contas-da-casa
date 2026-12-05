import { type CashFlowEntry, type Category, type Kind } from './model';

export type ComparisonInterval = 'day' | 'week' | 'month';
export type ComparisonMetric = Kind | 'net';
type Totals = Record<Kind, number>;

const dayMs = 86_400_000;
const referenceYear = 2000; // A leap year gives February 29 its own calendar slot.
const referenceStart = Date.UTC(referenceYear, 0, 1);

export const comparisonDays = Array.from({ length: 366 }, (_, index) =>
  new Date(referenceStart + index * dayMs).toISOString().slice(5, 10),
);

export function readYearComparison(rows: CashFlowEntry[], categories: Category[], today: string) {
  const categoryKinds = new Map(categories.map(({ id, type }) => [id, type]));
  const years = new Map<string, Map<string, Totals>>();
  for (const { occurred_at, category_id, amount_cents } of rows) {
    const kind = categoryKinds.get(category_id);
    if (!kind || occurred_at > today) continue;
    const year = occurred_at.slice(0, 4);
    const date = occurred_at.slice(5, 10);
    const days = years.get(year) ?? new Map<string, Totals>();
    const totals = days.get(date) ?? { income: 0, expense: 0 };
    totals[kind] += amount_cents;
    days.set(date, totals);
    years.set(year, days);
  }
  return years;
}

function dayIndex(date: string, yearStart: number) {
  return Math.round((Date.parse(date) - yearStart) / dayMs);
}

function intervalIndex(date: string, interval: ComparisonInterval, yearStart: number) {
  if (interval === 'month') return Number(date.slice(5, 7)) - 1;
  if (interval === 'week') return Math.floor(dayIndex(date, yearStart) / 7);
  return dayIndex(`${referenceYear}-${date.slice(5, 10)}`, referenceStart);
}

const slotCounts = { day: 366, week: 53, month: 12 };

export function buildYearComparison(
  years: ReturnType<typeof readYearComparison>,
  today: string,
  interval: ComparisonInterval,
  metric: ComparisonMetric,
  cumulative: boolean,
) {
  const points = Array.from(
    { length: slotCounts[interval] },
    (_, index): { slot: number; values: Record<string, number | null> } => ({
      slot: index + 1,
      values: {},
    }),
  );
  for (const [year, days] of years) {
    const start = Date.parse(`${year}-01-01`);
    const lastDate = year === today.slice(0, 4) ? today : `${year}-12-31`;
    const lastSlot = intervalIndex(lastDate, interval, start);
    const isLeap = new Date(Date.parse(`${year}-03-01`) - dayMs).getUTCDate() === 29;
    const values = Array.from({ length: points.length }, () => 0);
    for (const [date, totals] of days) {
      const index = intervalIndex(`${year}-${date}`, interval, start);
      values[index] += metric === 'net' ? totals.income - totals.expense : totals[metric];
    }
    let running = 0;
    for (const [index, point] of points.entries()) {
      if (
        index > lastSlot ||
        (interval === 'day' && !isLeap && comparisonDays[index] === '02-29')
      ) {
        point.values[year] = null;
        continue;
      }
      running += values[index];
      point.values[year] = cumulative ? running : values[index];
    }
  }
  return points;
}

export function yearComparisonTotals(years: ReturnType<typeof readYearComparison>, cutoff: string) {
  return [...years.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, days]) => {
      const total = { income: 0, expense: 0 };
      for (const [date, { income, expense }] of days) {
        if (date > cutoff) continue;
        total.income += income;
        total.expense += expense;
      }
      return { year, ...total, net: total.income - total.expense };
    });
}

export function categorySpendingChanges(
  rows: CashFlowEntry[],
  categories: Category[],
  today: string,
) {
  const year = Number(today.slice(0, 4));
  const cutoff = today.slice(5);
  const yearsWithActivity = new Set<number>();
  const expenses = new Map(
    categories
      .filter(({ type }) => type === 'expense')
      .map(({ id, name }) => [id, { id, name, current: 0, prior: 0 }]),
  );
  for (const row of rows) {
    const rowYear = Number(row.occurred_at.slice(0, 4));
    if ((rowYear !== year && rowYear !== year - 1) || row.occurred_at.slice(5) > cutoff) continue;
    yearsWithActivity.add(rowYear);
    const category = expenses.get(row.category_id);
    if (category) category[rowYear === year ? 'current' : 'prior'] += row.amount_cents;
  }
  if (yearsWithActivity.size < 2) return null;
  return [...expenses.values()]
    .map(({ id, name, current, prior }) => ({ id, name, difference: current - prior }))
    .filter(({ difference }) => difference !== 0)
    .sort(
      (a, b) =>
        Math.abs(b.difference) - Math.abs(a.difference) || a.name.localeCompare(b.name, 'pt-BR'),
    );
}
