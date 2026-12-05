import { expect, test } from 'vitest';
import type { Category } from './model';
import {
  buildYearComparison,
  categorySpendingChanges,
  comparisonDays,
  readYearComparison,
  yearComparisonTotals,
} from './year-comparison-model';

const categories: Category[] = [
  { id: 'food', name: 'Alimentação', type: 'expense', archived_at: null },
  { id: 'transport', name: 'Transporte', type: 'expense', archived_at: null },
  { id: 'salary', name: 'Salário', type: 'income', archived_at: null },
];

function entry(occurred_at: string, category_id: string, amount_cents: number) {
  return { occurred_at, category_id, amount_cents };
}

test('aligns calendar dates across leap years and stops the running year today', () => {
  const today = '2025-03-01';
  const history = readYearComparison(
    [
      entry('2024-02-29', 'food', 200),
      entry('2024-03-01', 'food', 100),
      entry('2024-12-31', 'salary', 500),
      entry('2025-03-01', 'food', 400),
      entry('2025-03-02', 'food', 900),
      entry('2026-01-01', 'food', 100),
    ],
    categories,
    today,
  );
  const points = buildYearComparison(history, today, 'day', 'expense', true);
  const on = (day: string) => points[comparisonDays.indexOf(day)].values;
  expect(on('02-29')).toEqual({ 2024: 200, 2025: null });
  expect(on('03-01')).toEqual({ 2024: 300, 2025: 400 });
  expect(on('03-02')).toEqual({ 2024: 300, 2025: null });
  expect(on('12-31')).toEqual({ 2024: 300, 2025: null });
  expect(yearComparisonTotals(history, '03-01')).toEqual([
    { year: '2025', expense: 400, income: 0, net: -400 },
    { year: '2024', expense: 300, income: 0, net: -300 },
  ]);
  expect(yearComparisonTotals(history, '12-31')[1].net).toBe(200);
});

test('puts Jan 1–7 in the first week and retains the final short week', () => {
  const today = '2025-02-01';
  const history = readYearComparison(
    [
      entry('2024-01-07', 'salary', 200),
      entry('2024-01-08', 'food', 100),
      entry('2024-12-31', 'salary', 500),
      entry('2025-01-08', 'salary', 400),
    ],
    categories,
    today,
  );
  const weeks = buildYearComparison(history, today, 'week', 'net', false);
  expect(weeks[0].values).toEqual({ 2024: 200, 2025: 0 });
  expect(weeks[1].values).toEqual({ 2024: -100, 2025: 400 });
  expect(weeks[52].values).toEqual({ 2024: 500, 2025: null });
  expect(buildYearComparison(history, today, 'month', 'income', true)[1].values).toEqual({
    2024: 200,
    2025: 400,
  });
});

test('ranks spending changes against the same dates last year', () => {
  const rows = [
    entry('2024-01-03', 'transport', 800),
    entry('2024-01-12', 'food', 300),
    entry('2024-01-13', 'food', 900),
    entry('2025-01-12', 'food', 400),
  ];
  expect(categorySpendingChanges(rows, categories, '2025-01-12')).toEqual([
    { id: 'transport', name: 'Transporte', difference: -800 },
    { id: 'food', name: 'Alimentação', difference: 100 },
  ]);
  expect(categorySpendingChanges(rows.slice(0, 3), categories, '2025-01-12')).toBeNull();
});
