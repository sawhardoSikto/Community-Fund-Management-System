import type { Expense } from '../expenses/entities/expense.entity';
import type { Salary } from '../salaries/entities/salary.entity';
import { receiptAmounts } from '../payments/amounts';
import type { Payment } from '../payments/entities/payment.entity';

function add(totals: Map<string, number>, name: string, amount: number) {
  totals.set(name, (totals.get(name) ?? 0) + Math.round(Number(amount) * 100));
}

function rows(totals: Map<string, number>) {
  return Array.from(totals, ([label, cents]) => ({
    label,
    amount: cents / 100,
  }));
}

export function groupIncome(payments: Iterable<Payment>) {
  const heads = new Map<string, number>();
  let contributions = 0;
  let fines = 0;
  for (const payment of payments) {
    const { contribution, fine, items } = receiptAmounts(payment);
    contributions += Math.round(contribution * 100);
    fines += Math.round(fine * 100);
    for (const item of items) add(heads, item.name, item.amount);
  }
  return {
    monthlyIncome: contributions / 100,
    fineIncome: fines / 100,
    other: rows(heads),
  };
}

export function groupExpenses(expenses: Expense[], salaries: Salary[]) {
  const heads = new Map<string, number>();
  for (const expense of expenses) {
    add(heads, expense.head?.name ?? expense.category, expense.amount);
  }
  for (const salary of salaries) add(heads, 'Salary', salary.amount);
  return rows(heads);
}
