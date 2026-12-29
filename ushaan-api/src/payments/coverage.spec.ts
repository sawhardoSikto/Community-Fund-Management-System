import { byMember, dueStart, indexCoverage, periodKey } from './coverage';
import { Payment, PaymentStatus } from './entities/payment.entity';

const payment = (values: Partial<Payment> = {}) =>
  Object.assign(new Payment(), {
    status: PaymentStatus.APPROVED,
    type: 'monthly',
    month: 1,
    year: 2026,
    ...values,
  });

describe('payment coverage', () => {
  const jan = periodKey(1, 2026);
  const dec = periodKey(12, 2025);
  const settings = { openingMonth: 5, openingYear: 2025 };
  it('uses the later of the system start and joining month', () => {
    expect(dueStart(new Date(2024, 5, 1), null, settings)).toEqual({
      month: 5,
      year: 2025,
    });
    expect(dueStart(new Date(2026, 1, 1), null, settings)).toEqual({
      month: 2,
      year: 2026,
    });
  });

  it('starts after the last opening month including a year boundary', () => {
    expect(
      dueStart(
        new Date(2025, 0, 1),
        { upToMonth: 12, upToYear: 2025 },
        settings,
      ),
    ).toEqual({ month: 1, year: 2026 });
    expect(jan).toBe(dec + 1);
  });

  it('retains the first matching payment and all additional covered months', () => {
    const first = payment({ coveredMonths: '[{"month":12,"year":2025}]' });
    const months = indexCoverage([first, payment()]);
    expect(months.get(dec)).toBe(first);
    expect(months.get(jan)).toBe(first);
  });

  it('includes pending payments for dues and skips rejected payments', () => {
    expect(
      indexCoverage([payment({ status: PaymentStatus.PENDING })]).has(jan),
    ).toBe(true);
    expect(
      indexCoverage([payment({ status: PaymentStatus.REJECTED })]).has(jan),
    ).toBe(false);
  });

  it.each([null, '[]', '{invalid'])(
    'keeps standalone fines separate for %s',
    (coveredMonths) => {
      expect(
        indexCoverage([payment({ type: 'fine', coveredMonths })]).size,
      ).toBe(0);
      expect(indexCoverage([payment({ coveredMonths })]).has(jan)).toBe(true);
    },
  );

  it('groups payments by member without changing chronological order', () => {
    const rows = [
      { userId: 2, id: 1 },
      { userId: 1, id: 2 },
      { userId: 2, id: 3 },
    ];
    expect(byMember(rows).get(2)).toEqual([rows[0], rows[2]]);
  });
});
