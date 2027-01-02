import { Payment, PaymentStatus } from './entities/payment.entity';
import type { MemberOpeningBalance } from './entities/member-opening-balance.entity';
import type { Settings } from '../settings/entities/settings.entity';

type Period = { month: number; year: number };

export function dueStart(
  joined: Date,
  opening:
    | Pick<MemberOpeningBalance, 'upToMonth' | 'upToYear'>
    | undefined
    | null,
  settings: Pick<Settings, 'openingMonth' | 'openingYear'>,
): Period {
  const start = opening
    ? { month: Number(opening.upToMonth) + 1, year: Number(opening.upToYear) }
    : { month: joined.getMonth() + 1, year: joined.getFullYear() };
  if (start.month > 12) {
    start.month = 1;
    start.year++;
  }
  const month = Number(settings.openingMonth) || 1;
  const year = Number(settings.openingYear) || 2024;
  return start.year < year || (start.year === year && start.month < month)
    ? { month, year }
    : start;
}

export function periodKey(month: number, year: number) {
  return year * 12 + month - 1;
}

// Keep the first payment for each month, matching the original chronological lookup.
export function indexCoverage(payments: Payment[]) {
  const index = new Map<number, Payment>();
  for (const payment of payments) {
    if (
      payment.status !== PaymentStatus.APPROVED &&
      payment.status !== PaymentStatus.PENDING
    )
      continue;
    if (payment.type === 'income') continue;
    let covered: Period[] = [];
    if (payment.coveredMonths) {
      try {
        const months: unknown = JSON.parse(payment.coveredMonths);
        if (Array.isArray(months)) covered = months as Period[];
      } catch {
        // Legacy rows can still cover their primary month.
      }
    }
    if (payment.type === 'fine' && !covered.length) continue;
    for (const entry of [payment, ...covered]) {
      if (
        !Number.isInteger(entry?.year) ||
        !Number.isInteger(entry.month) ||
        entry.month < 1 ||
        entry.month > 12
      )
        continue;
      const key = periodKey(entry.month, entry.year);
      if (!index.has(key)) index.set(key, payment);
    }
  }
  return index;
}

export function byMember<T extends { userId: number }>(rows: T[]) {
  const groups = new Map<number, T[]>();
  for (const row of rows) {
    const group = groups.get(row.userId);
    if (group) group.push(row);
    else groups.set(row.userId, [row]);
  }
  return groups;
}

export function periodFromKey(key: number): Period {
  return { month: (key % 12) + 1, year: Math.floor(key / 12) };
}

export function unpaidPeriods(
  first: number,
  endExclusive: number,
  coverage: ReadonlyMap<number, Payment>,
) {
  const periods: Period[] = [];
  for (let key = first; key < endExclusive; ++key) {
    if (!coverage.has(key)) periods.push(periodFromKey(key));
  }
  return periods;
}

export function submittedBillIds(payments: Payment[]) {
  const submitted = new Set<number>();
  for (const payment of payments) {
    if (payment.status !== PaymentStatus.PENDING || !payment.fineIds) continue;
    try {
      const ids: unknown = JSON.parse(payment.fineIds);
      if (Array.isArray(ids)) ids.forEach((id: number) => submitted.add(id));
    } catch {
      // Ignore malformed legacy fine lists.
    }
  }
  return submitted;
}
