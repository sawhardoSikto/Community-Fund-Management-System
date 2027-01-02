import { paidCharge } from '../payments/amounts';
import {
  dueStart,
  indexCoverage,
  periodFromKey,
  periodKey,
  submittedBillIds,
} from '../payments/coverage';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import type { MemberOpeningBalance } from '../payments/entities/member-opening-balance.entity';
import type { Settings } from '../settings/entities/settings.entity';
import type { User } from '../users/entities/user.entity';
import { chargeForPeriod } from '../users/subscriptions';
import { Fine, FineStatus } from './entities/fine.entity';

export interface BillRow {
  id: number | string;
  automatic: boolean;
  user: Pick<User, 'id' | 'name'>;
  date: string;
  month: number;
  year: number;
  name: string;
  amount: number;
  note: string;
  status: 'paid' | 'pending' | 'unpaid';
}

// Derive monthly rows from the same schedule as Payment Receive. No batch
// inserts, so refreshing this register cannot create a second monthly bill.
export function memberBills(
  member: User,
  opening: MemberOpeningBalance | undefined,
  settings: Pick<Settings, 'openingMonth' | 'openingYear'>,
  payments: Payment[],
  bills: Fine[],
  current: number,
) {
  const user = { id: member.id, name: member.name };
  const submitted = submittedBillIds(payments);
  const rows: BillRow[] = bills.map((bill) => {
    const date = bill.billDate ?? bill.createdAt.toISOString().slice(0, 10);
    return {
      id: bill.id,
      automatic: false,
      user,
      date,
      month: bill.month ?? Number(date.slice(5, 7)),
      year: bill.year ?? Number(date.slice(0, 4)),
      name: bill.head?.name ?? 'জরিমানা',
      amount: Number(bill.amount),
      note: bill.reason,
      status:
        bill.status === FineStatus.PAID
          ? 'paid'
          : submitted.has(bill.id)
            ? 'pending'
            : 'unpaid',
    };
  });
  const start = dueStart(member.createdAt, opening, settings);
  const coverage = indexCoverage(payments);
  for (let key = periodKey(start.month, start.year); key <= current; key++) {
    const { month, year } = periodFromKey(key);
    const receipt = coverage.get(key);
    rows.push({
      id: 'monthly-' + member.id + '-' + key,
      automatic: true,
      user,
      month,
      year,
      date: year + '-' + String(month).padStart(2, '0') + '-01',
      name: 'মাসিক চাঁদা',
      note: '',
      amount: receipt
        ? paidCharge(receipt, month, year)
        : chargeForPeriod(member, key),
      status: !receipt
        ? 'unpaid'
        : receipt.status === PaymentStatus.APPROVED
          ? 'paid'
          : 'pending',
    });
  }
  return rows;
}
