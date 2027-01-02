import { BadRequestException } from '@nestjs/common';
import { chargeForPeriod } from '../users/subscriptions';
import type { User } from '../users/entities/user.entity';
import type { Payment } from './entities/payment.entity';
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

// Never reprice an existing receipt using today's share count.
export function receiptAmounts(payment: Payment) {
  const amount = Number(payment.amount);
  const fine = Number(
    payment.fineAmount ?? (payment.type === 'fine' ? amount : 0),
  );
  return { contribution: Number((amount - fine).toFixed(2)), fine };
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
