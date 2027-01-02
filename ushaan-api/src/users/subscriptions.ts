import { BadRequestException } from '@nestjs/common';
import { periodKey } from '../payments/coverage';
import type { User } from './entities/user.entity';

export function monthlyCharge(shareCount: number, sharePrice: number) {
  const amount = shareCount * sharePrice;
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 99999999) {
    throw new BadRequestException('শেয়ার অনুযায়ী মাসিক চাঁদার পরিমাণ সঠিক নয়।');
  }
  return amount;
}

// Each change records the previous charge through the end of the preceding
// month. Multiple edits in one month must retain the original previous charge.
export function chargeHistoryUpdate() {
  const now = new Date();
  const key = periodKey(now.getMonth() + 1, now.getFullYear());
  return () =>
    `jsonb_build_object('${key}', "monthlyAmount") || "chargeHistory"`;
}

export function chargeForPeriod(
  member: Pick<User, 'monthlyAmount' | 'chargeHistory'>,
  period: number,
) {
  // Integer object keys enumerate in ascending order.
  for (const [until, amount] of Object.entries(member.chargeHistory ?? {})) {
    if (period < Number(until)) return amount;
  }
  return member.monthlyAmount;
}
