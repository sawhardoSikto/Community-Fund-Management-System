import { BadRequestException } from '@nestjs/common';
import { chargeForPeriod } from '../users/subscriptions';
import type { User } from '../users/entities/user.entity';
import type { Fine } from '../fines/entities/fine.entity';
import type { BillItem, Payment } from './entities/payment.entity';
import { periodKey } from './coverage';

export function priceMonths(
  user: User,
  months: { month: number; year: number }[],
) {
  return months.map(({ month, year }) => ({
    month,
    year,
    amount: chargeForPeriod(user, periodKey(month, year)),
  }));
}

export function checkTotal(total: number, expected?: number) {
  const amount = Number(total.toFixed(2));
  if (
    amount <= 0 ||
    amount > 99999999.99 ||
    (expected != null && expected !== amount)
  ) {
    throw new BadRequestException(
      'বিলের পরিমাণ বদলেছে বা সঠিক নয়। আবার বিল দেখুন।',
    );
  }
  return amount;
}

// Both payment paths snapshot the allocation at submission. Older fines
// without a head remain in their original column on monthly sheets.
export function allocateBills(bills: Fine[], includesMonths: boolean) {
  const billItems: BillItem[] = [];
  let fineCents = 0;
  let totalCents = 0;
  for (const bill of bills) {
    const amount = Number(bill.amount);
    totalCents += Math.round(amount * 100);
    if (bill.head && bill.month && bill.year) {
      billItems.push({
        id: bill.id,
        headId: bill.head.id,
        name: bill.head.name,
        amount,
        month: bill.month,
        year: bill.year,
      });
    } else {
      fineCents += Math.round(amount * 100);
    }
  }
  const type: Payment['type'] = includesMonths
    ? 'monthly'
    : billItems.length
      ? 'income'
      : 'fine';
  return {
    total: totalCents / 100,
    allocation: {
      type,
      fineAmount: fineCents / 100,
      billItems: billItems.length ? billItems : null,
    },
  };
}

// Never reprice an existing receipt using today's share count.
export function receiptAmounts(payment: Payment) {
  const amount = Number(payment.amount);
  const fine = Number(
    payment.fineAmount ?? (payment.type === 'fine' ? amount : 0),
  );
  const items: Pick<BillItem, 'name' | 'amount'>[] =
    payment.billItems ??
    (payment.type === 'income'
      ? [{ name: payment.head?.name ?? 'Other income', amount }]
      : []);
  const other =
    items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
  return {
    contribution: Number((amount - fine - other).toFixed(2)),
    fine,
    other,
    items,
  };
}

export function paidCharge(payment: Payment, month: number, year: number) {
  const { contribution } = receiptAmounts(payment);
  if (!payment.coveredMonths) return contribution;
  try {
    const periods = JSON.parse(payment.coveredMonths) as {
      month: number;
      year: number;
      amount?: number;
    }[];
    return (
      periods.find((p) => p.month === month && p.year === year)?.amount ??
      contribution / Math.max(1, periods.length)
    );
  } catch {
    return contribution;
  }
}
