import { checkTotal, priceMonths } from './amounts';
import { chargeForPeriod } from '../users/subscriptions';
import {
  byMember,
  dueStart,
  indexCoverage,
  periodKey,
  periodFromKey,
  unpaidPeriods,
} from './coverage';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { AccountsService } from '../accounts/accounts.service';
import { HeadType } from '../accounts/account-head.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository, In } from 'typeorm';
import { SheetsService } from 'src/sheets/sheets.service';
import {
  Payment,
  PaymentMethod,
  PaymentStatus,
} from './entities/payment.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { UsersService } from '../users/users.service';
import { ManualPaymentDto } from './dto/manual-payment.dto';
import { MemberOpeningBalance } from './entities/member-opening-balance.entity';
import { MemberOpeningBalanceDto } from './dto/member-opening-balance.dto';
import {
  MonthlySheet,
  SheetStatus,
} from 'src/sheets/entities/monthly-sheet.entity';
import { SettingsService } from 'src/settings/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Fine, FineStatus } from '../fines/entities/fine.entity';

@Injectable()
export class PaymentsService implements OnModuleInit {
  constructor(
    private accounts: AccountsService,
    @InjectRepository(Payment)
    private paymentRepo: Repository<Payment>,
    @InjectRepository(MemberOpeningBalance)
    private openingBalanceRepo: Repository<MemberOpeningBalance>,
    @InjectRepository(MonthlySheet) // ✅ add করো
    private sheetRepo: Repository<MonthlySheet>,
    private usersService: UsersService,
    private notificationsService: NotificationsService,
    @Inject(forwardRef(() => SheetsService))
    private sheetsService: SheetsService,
    private settingsService: SettingsService,
  ) {}

  async onModuleInit() {
    // Freeze the fine portion of old receipts before anyone can change shares.
    await this.paymentRepo.query(`
      UPDATE payment p SET "fineAmount" = CASE
        WHEN p.type = 'fine' THEN p.amount
        WHEN p."fineIds" IS NULL THEN 0
        ELSE LEAST(p.amount, COALESCE((
          SELECT SUM(f.amount) FROM fine f WHERE f."userId" = p."userId"
            AND (f."paymentId" = p.id OR f.id::text IN (
              SELECT regexp_matches_id[1] FROM regexp_matches(p."fineIds", '[0-9]+', 'g') regexp_matches_id
            ))
        ), 0)) END
      WHERE p."fineAmount" IS NULL
    `);
    try {
      // Migrate existing approved payments to set capturedInMonth, capturedInYear, and approvedAt if they are null
      await this.paymentRepo.query(
        `UPDATE payment SET "capturedInMonth" = month, "capturedInYear" = year, "approvedAt" = "createdAt" WHERE status = 'approved' AND "capturedInMonth" IS NULL`,
      );
    } catch (err) {
      console.error(
        'Failed to migrate existing payments capturedInMonth/capturedInYear',
        err,
      );
    }
  }

  // Member — payment submit করো
  async createPayment(userId: number, dto: CreatePaymentDto) {
    return this.paymentRepo.manager.transaction(async (manager) => {
      const fineIds = dto.fineIds ?? [];
      const fineOnly = dto.type === 'fine';
      const { user, first, coverage, fines } = await this.memberSchedule(
        userId,
        fineIds.length > 0,
        manager,
      );

      const now = new Date();
      const currentMonth = now.getMonth() + 1;
      const currentYear = now.getFullYear();
      if (
        dto.year > currentYear ||
        (dto.year === currentYear && dto.month > currentMonth)
      ) {
        throw new BadRequestException(
          'অগ্রিম পেমেন্ট করা যাবে না। শুধুমাত্র চলতি বা পূর্ববর্তী মাসের পেমেন্ট করা যাবে।',
        );
      }

      const selected = periodKey(dto.month, dto.year);
      if (!fineOnly && (selected < first || coverage.has(selected)))
        throw new BadRequestException(
          `Payment for ${dto.month}/${dto.year} already submitted`,
        );
      const selectedFines = fines.filter((fine) => fineIds.includes(fine.id));
      if (
        (fineOnly && !fineIds.length) ||
        selectedFines.length !== fineIds.length
      )
        throw new BadRequestException('নির্বাচিত জরিমানা পরিশোধযোগ্য নয়।');

      const dueMonths = fineOnly
        ? []
        : unpaidPeriods(first, selected, coverage);
      const coveredMonths = priceMonths(
        user,
        fineOnly ? [] : [...dueMonths, { month: dto.month, year: dto.year }],
      );
      const fineAmount = selectedFines.reduce(
        (sum, fine) => sum + Number(fine.amount),
        0,
      );
      const totalAmount = checkTotal(
        coveredMonths.reduce((sum, m) => sum + m.amount, fineAmount),
        dto.expectedAmount,
      );
      const fineNoteSuffix = selectedFines.length
        ? ` Fines covered: ${selectedFines.map((f) => `${f.reason} (${f.amount} ৳)`).join(', ')}`
        : '';

      const payment = this.paymentRepo.create({
        userId,
        month: fineOnly ? currentMonth : dto.month,
        year: fineOnly ? currentYear : dto.year,
        amount: totalAmount,
        fineAmount,
        paymentMethod: dto.paymentMethod,
        transactionNumber: dto.transactionNumber,
        note: `${
          dueMonths.length > 0
            ? `${dto.note ? `${dto.note}. ` : ''}Due months covered: ${dueMonths.map((d) => `${d.month}/${d.year}`).join(', ')}`
            : dto.note || ''
        }${fineNoteSuffix}`,
        status: PaymentStatus.PENDING,
        coveredMonths: fineOnly ? null : JSON.stringify(coveredMonths),
        type: dto.type || 'monthly',
        fineIds: fineIds.length ? JSON.stringify(fineIds) : null,
      });
      await manager.save(payment);

      return {
        message: fineOnly
          ? 'Fine payment submitted'
          : `Payment submitted (${coveredMonths.length} months)`,
        dueMonths: dueMonths.length,
        totalAmount,
        data: payment,
      };
    });
  }

  private async memberSchedule(
    userId: number,
    includeFines = false,
    transaction?: EntityManager,
  ) {
    // Serialize new receipts and member submissions before reading coverage.
    const user = await this.usersService.findBillingMember(userId, transaction);
    if (!user) throw new NotFoundException('User not found');
    const manager = transaction ?? this.paymentRepo.manager;
    const loadPayments = () =>
      manager.find(Payment, {
        where: {
          userId,
          status: In([PaymentStatus.PENDING, PaymentStatus.APPROVED]),
        },
        select: {
          month: true,
          year: true,
          type: true,
          status: true,
          coveredMonths: true,
          fineIds: includeFines,
        },
      });
    const loadOpening = () =>
      manager.findOne(MemberOpeningBalance, { where: { userId } });
    const loadSettings = () => this.settingsService.getSettings(manager);
    const loadFines = () =>
      includeFines
        ? manager.find(Fine, {
            where: { userId, status: FineStatus.PENDING },
            order: { createdAt: 'ASC' },
          })
        : undefined;
    // A transaction uses one PostgreSQL connection, so issue its queries serially.
    const [payments, opening, settings, pendingFines] = transaction
      ? ([
          await loadPayments(),
          await loadOpening(),
          await loadSettings(),
          await loadFines(),
        ] as const)
      : await Promise.all([
          loadPayments(),
          loadOpening(),
          loadSettings(),
          loadFines(),
        ]);
    const start = dueStart(user.createdAt, opening, settings);
    const coverage = indexCoverage(payments);
    const first = periodKey(start.month, start.year);
    let next = first;
    while (coverage.has(next)) next++;
    // Fines remain pending in the ledger until approval, but cannot be paid twice.
    const submitted = new Set<number>();
    for (const payment of payments) {
      if (payment.status !== PaymentStatus.PENDING || !payment.fineIds)
        continue;
      try {
        const ids: unknown = JSON.parse(payment.fineIds);
        if (Array.isArray(ids)) ids.forEach((id: number) => submitted.add(id));
      } catch {
        // Ignore malformed legacy fine lists.
      }
    }
    const fines = pendingFines?.filter((fine) => !submitted.has(fine.id)) ?? [];
    return { user, first, coverage, next, fines };
  }

  async getSheetPaymentData() {
    const [payments, openings, settings] = await Promise.all([
      this.paymentRepo.find({
        where: { status: PaymentStatus.APPROVED },
        relations: { head: true },
        order: { year: 'ASC', month: 'ASC' },
      }),
      this.openingBalanceRepo.find({
        select: { userId: true, upToMonth: true, upToYear: true },
      }),
      this.settingsService.getSettings(),
    ]);
    return {
      payments: byMember(payments),
      openings: byMember(openings),
      settings,
    };
  }

  // Member — নিজের payments দেখো
  async getMyPayments(userId: number) {
    const payments = await this.paymentRepo.find({
      where: { userId },
      relations: { head: true },
      order: { year: 'DESC', month: 'DESC', createdAt: 'DESC' },
    });
    return {
      message: 'Payments fetched',
      count: payments.length,
      data: payments,
    };
  }

  // Accountant — সব pending payments দেখো
  async getPendingPayments() {
    const payments = await this.paymentRepo.find({
      where: { status: PaymentStatus.PENDING },
      relations: { user: true, head: true },
      order: { createdAt: 'ASC' },
    });
    return {
      message: 'Pending payments fetched',
      count: payments.length,
      data: payments,
    };
  }

  // Accountant — সব payments দেখো
  async getAllPayments(month?: number, year?: number, review = false) {
    const where: { month?: number; year?: number } = {};
    if (month) where.month = month;
    if (year) where.year = year;

    const payments = await this.paymentRepo.find({
      where: review
        ? {
            ...where,
            status: In([PaymentStatus.PENDING, PaymentStatus.APPROVED]),
          }
        : where,
      select: review
        ? {
            id: true,
            month: true,
            year: true,
            amount: true,
            paymentDate: true,
            approvedAt: true,
            fineAmount: true,
            head: { id: true, name: true },
            status: true,
            paymentMethod: true,
            transactionNumber: true,
            note: true,
            coveredMonths: true,
            type: true,
            fineIds: true,
            capturedInMonth: true,
            capturedInYear: true,
            createdAt: true,
            user: { name: true, monthlyAmount: true },
          }
        : undefined,
      relations: { user: true, head: true },
      order: { year: 'DESC', month: 'DESC', createdAt: 'DESC' },
    });
    return {
      message: 'All payments fetched',
      count: payments.length,
      data: payments,
    };
  }

  // A stale bill must not charge a member for a missing or already paid fine.
  private async syncPaymentFines(manager: EntityManager, payment: Payment) {
    if (!payment.fineIds) return;
    let ids: unknown;
    try {
      ids = JSON.parse(payment.fineIds);
    } catch {
      throw new BadRequestException('Invalid payment fine list');
    }
    if (!Array.isArray(ids) || !ids.every(Number.isInteger)) {
      throw new BadRequestException('Invalid payment fine list');
    }
    if (!ids.length) return;

    const where = { id: In(ids), userId: payment.userId };
    const result =
      payment.status === PaymentStatus.APPROVED
        ? await manager.update(
            Fine,
            { ...where, status: FineStatus.PENDING },
            {
              status: FineStatus.PAID,
              paidAt: payment.approvedAt,
              paymentId: payment.id,
            },
          )
        : await manager.update(
            Fine,
            { ...where, status: FineStatus.PAID, paymentId: payment.id },
            { status: FineStatus.PENDING, paidAt: null, paymentId: null },
          );
    if (result.affected !== ids.length) {
      throw new BadRequestException(
        'জরিমানার তথ্য পরিবর্তিত হয়েছে। আবার বিল দেখুন।',
      );
    }
  }

  // Accountant — payment approve/reject/revert করো
  async updatePaymentStatus(
    paymentId: number,
    accountantId: number,
    dto: UpdatePaymentDto,
  ) {
    const { payment, oldStatus, oldMonth, oldYear } =
      await this.paymentRepo.manager.transaction(async (manager) => {
        const payment = await manager.findOne(Payment, {
          where: { id: paymentId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!payment) throw new NotFoundException('Payment not found');

        const oldStatus = payment.status;
        const oldMonth = payment.capturedInMonth;
        const oldYear = payment.capturedInYear;
        const wasApproved = oldStatus === PaymentStatus.APPROVED;
        if (
          wasApproved &&
          oldMonth &&
          oldYear &&
          this.sheetsService.isMonthLocked(oldMonth, oldYear)
        ) {
          throw new BadRequestException(
            'Cannot modify or revert a payment from a locked month.',
          );
        }

        const approved = dto.status === PaymentStatus.APPROVED;
        if (dto.status !== oldStatus) {
          payment.status = dto.status;
          payment.approvedBy =
            dto.status === PaymentStatus.PENDING ? null : accountantId;
          const capture = approved ? this.getCaptureMonthAndYear() : null;
          payment.approvedAt = approved ? new Date() : null;
          payment.capturedInMonth = capture?.month ?? null;
          payment.capturedInYear = capture?.year ?? null;
        }
        if (dto.note !== undefined) payment.note = dto.note;
        await manager.save(payment);
        if (wasApproved !== approved)
          await this.syncPaymentFines(manager, payment);
        return { payment, oldStatus, oldMonth, oldYear };
      });

    // Notifications
    if (
      dto.status === PaymentStatus.APPROVED &&
      oldStatus !== PaymentStatus.APPROVED
    ) {
      await this.notificationsService.create(
        payment.userId,
        'আপনার পেমেন্ট অনুমোদিত হয়েছে।',
      );
    } else if (
      dto.status === PaymentStatus.REJECTED &&
      oldStatus !== PaymentStatus.REJECTED
    ) {
      await this.notificationsService.create(
        payment.userId,
        'আপনার পেমেন্ট বাতিল করা হয়েছে।',
      );
    } else if (
      dto.status === PaymentStatus.PENDING &&
      oldStatus === PaymentStatus.APPROVED
    ) {
      await this.notificationsService.create(
        payment.userId,
        'আপনার পেমেন্টের অনুমোদন বাতিল করে পেন্ডিং করা হয়েছে।',
      );
    }

    // ✅ ডাইনামিক শিট রিক্যালকুলেট
    if (oldMonth && oldYear) {
      await this.sheetsService.recalculateSheetCascade(oldMonth, oldYear);
    }
    if (
      payment.capturedInMonth &&
      payment.capturedInYear &&
      (payment.capturedInMonth !== oldMonth ||
        payment.capturedInYear !== oldYear)
    ) {
      await this.sheetsService.recalculateSheetCascade(
        payment.capturedInMonth,
        payment.capturedInYear,
      );
    }

    let sheetWarning: string | null = null;
    if (dto.status === PaymentStatus.APPROVED) {
      const publishedSheet = await this.sheetRepo.findOne({
        where: {
          month: payment.month,
          year: payment.year,
          status: SheetStatus.PUBLISHED,
        },
      });
      if (publishedSheet) {
        sheetWarning = `${payment.month}/${payment.year} এর শিট ইতোমধ্যে প্রকাশিত হয়েছে। অনুগ্রহ করে শিট আপডেট/পাবলিশ চেক করুন।`;
      }
    }

    return {
      message: `Payment ${dto.status}`,
      sheetWarning,
      data: payment,
    };
  }

  // Sheet generate এর জন্য — একটা মাসের approved payments
  async getApprovedPaymentsByMonth(month: number, year: number) {
    return this.paymentRepo.find({
      where: { month, year, status: PaymentStatus.APPROVED },
      relations: { user: true, head: true },
    });
  }

  // Payment Receive. Bill receipts are priced on the server. Other income is
  // posted to an explicit income head and never covers a subscription month.
  async createManualPayment(dto: ManualPaymentDto, addedBy: number) {
    const months = dto.months ?? [];
    const fineIds = dto.fineIds ?? [];
    const custom = dto.headId != null;
    if (custom) {
      if (months.length || fineIds.length || !dto.amount)
        throw new BadRequestException('আয়ের খাতের জন্য শুধু টাকার পরিমাণ দিন।');
      await this.accounts.requireHead(dto.headId!, HeadType.INCOME);
    } else if (!months.length && !fineIds.length) {
      throw new BadRequestException('অন্তত একটি বিল নির্বাচন করুন।');
    }

    const capture = this.getCaptureMonthAndYear();
    const payment = await this.paymentRepo.manager.transaction(
      async (manager) => {
        const { user, first, coverage, fines } = await this.memberSchedule(
          dto.userId,
          !!fineIds.length,
          manager,
        );
        const selectedFines = fines.filter((f) => fineIds.includes(f.id));
        if (selectedFines.length !== fineIds.length)
          throw new BadRequestException('নির্বাচিত জরিমানা পরিশোধযোগ্য নয়।');
        const fineAmount = selectedFines.reduce(
          (sum, f) => sum + Number(f.amount),
          0,
        );
        const current = periodKey(capture.month, capture.year);
        const advances = this.advanceKeys(first, current, coverage);
        const keys = months.map((m) => periodKey(m.month, m.year));
        if (
          new Set(keys).size !== keys.length ||
          keys.some(
            (key) =>
              key < first ||
              coverage.has(key) ||
              (key > current && !advances.includes(key)),
          )
        )
          throw new BadRequestException(
            'নির্বাচিত মাস পরিশোধযোগ্য নয়। আবার বিল দেখুন।',
          );

        const priced = priceMonths(user, months).sort(
          (a, b) => a.year - b.year || a.month - b.month,
        );
        const latest = priced.at(-1) ?? capture;
        const amount = custom
          ? dto.amount!
          : checkTotal(
              priced.reduce((sum, m) => sum + m.amount, fineAmount),
              dto.amount,
            );
        const approvedAt = dto.paymentDate
          ? new Date(dto.paymentDate)
          : new Date();
        const payment = manager.create(Payment, {
          userId: dto.userId,
          headId: dto.headId ?? null,
          month: latest.month,
          year: latest.year,
          amount,
          fineAmount,
          paymentMethod: dto.paymentMethod ?? PaymentMethod.OTHER,
          transactionNumber: dto.transactionNumber,
          status: PaymentStatus.APPROVED,
          approvedBy: addedBy,
          approvedAt,
          paymentDate:
            dto.paymentDate || approvedAt.toISOString().split('T')[0],
          capturedInMonth: capture.month,
          capturedInYear: capture.year,
          coveredMonths: priced.length ? JSON.stringify(priced) : null,
          fineIds: fineIds.length ? JSON.stringify(fineIds) : null,
          type: custom ? 'income' : months.length ? 'monthly' : 'fine',
          note: dto.note?.trim() || '',
        });
        await manager.save(payment);
        await this.syncPaymentFines(manager, payment);
        return payment;
      },
    );

    const totalAmount = Number(payment.amount);
    await this.notificationsService.create(
      dto.userId,
      `আপনার ${totalAmount} ৳ পেমেন্ট গ্রহণ করা হয়েছে।`,
    );

    // ✅ ডাইনামিক শিট রিক্যালকুলেট
    if (payment.capturedInMonth && payment.capturedInYear) {
      await this.sheetsService.recalculateSheetCascade(
        payment.capturedInMonth,
        payment.capturedInYear,
      );
    }

    return {
      message: `Payment added successfully`,
      totalAmount,
      data: payment,
    };
  }

  // Due check এর জন্য — কোন user এই মাসে pay করেছে
  async getPaidUserIdsByMonth(month: number, year: number): Promise<number[]> {
    const payments = await this.paymentRepo.find({
      where: { month, year, status: PaymentStatus.APPROVED },
    });
    return payments.map((p) => p.userId);
  }

  // Member এর due list বানাও
  async getMemberDueHistory(userId: number, month?: number, year?: number) {
    const { user, first, coverage, fines } = await this.memberSchedule(
      userId,
      true,
    );
    const now = new Date();
    const current = periodKey(now.getMonth() + 1, now.getFullYear());
    const end = periodKey(
      month ? Number(month) : now.getMonth() + 1,
      year ? Number(year) : now.getFullYear(),
    );
    const data = unpaidPeriods(first, end + 1, coverage).map((period) => ({
      ...period,
      amount: chargeForPeriod(user, periodKey(period.month, period.year)),
    }));
    return {
      message: 'Due history fetched',
      count: data.length,
      data,
      fines,
      current: {
        ...periodFromKey(current),
        status:
          coverage.get(current)?.status ?? (current >= first ? 'due' : 'paid'),
      },
    };
  }

  private advanceKeys(
    first: number,
    current: number,
    coverage: ReadonlyMap<number, Payment>,
  ) {
    const keys: number[] = [];
    for (let key = Math.max(first, current + 1); keys.length < 12; key++) {
      if (!coverage.has(key)) keys.push(key);
    }
    return keys;
  }

  async getMemberBills(userId: number) {
    const { user, first, coverage, fines } = await this.memberSchedule(
      userId,
      true,
    );
    const now = new Date();
    const current = periodKey(now.getMonth() + 1, now.getFullYear());
    const dues = unpaidPeriods(first, current + 1, coverage).map((d) => ({
      id: `due_${d.month}_${d.year}`,
      type: 'monthly',
      month: d.month,
      year: d.year,
      amount: chargeForPeriod(user, periodKey(d.month, d.year)),
      label: `Monthly Subscription - ${new Date(d.year, d.month - 1).toLocaleString('default', { month: 'long' })} ${d.year}`,
    }));

    const mappedFines = fines.map((f) => ({
      id: `fine_${f.id}`,
      fineId: f.id,
      type: 'fine',
      amount: Number(f.amount),
      label: `Fine: ${f.reason || 'Penalty'}`,
    }));

    const advances = this.advanceKeys(first, current, coverage).map((key) => {
      const { month, year } = periodFromKey(key);
      return {
        id: `advance_${month}_${year}`,
        type: 'advance',
        month,
        year,
        amount: chargeForPeriod(user, key),
        label: `Advance - ${new Date(year, month - 1).toLocaleString('default', { month: 'long' })} ${year}`,
      };
    });

    return {
      dues,
      fines: mappedFines,
      advances,
    };
  }

  // ✅ Member opening balance set করো
  async setMemberOpeningBalance(dto: MemberOpeningBalanceDto, adminId: number) {
    const user = await this.usersService.findFundMember(dto.userId);
    if (!user) throw new NotFoundException('User not found');

    // আগে আছে কিনা check করো
    const existing = await this.openingBalanceRepo.findOne({
      where: { userId: dto.userId },
    });

    if (existing) {
      await this.openingBalanceRepo.update(existing.id, {
        totalPaid: dto.totalPaid,
        upToMonth: dto.upToMonth,
        upToYear: dto.upToYear,
        setBy: adminId,
      });
    } else {
      const balance = this.openingBalanceRepo.create({
        ...dto,
        setBy: adminId,
      });
      await this.openingBalanceRepo.save(balance);
    }

    return { message: 'Member opening balance set successfully' };
  }

  // ✅ সব member এর opening balance দেখো
  async getAllOpeningBalances() {
    return this.openingBalanceRepo.find({
      relations: { user: true },
      order: { createdAt: 'DESC' },
    });
  }

  // ✅ একজন member এর opening balance দেখো
  async getMemberOpeningBalance(userId: number) {
    return this.openingBalanceRepo.findOne({
      where: { userId },
    });
  }

  // ✅ Member এর total paid (opening + website)
  async getMemberTotalPaid(userId: number) {
    const [opening, total] = await Promise.all([
      this.getMemberOpeningBalance(userId),
      this.paymentRepo.sum('amount', {
        userId,
        status: PaymentStatus.APPROVED,
      }),
    ]);
    const openingTotal = Number(opening?.totalPaid ?? 0);
    const websiteTotal = Number(total ?? 0);

    return {
      openingTotal,
      websiteTotal,
      grandTotal: openingTotal + websiteTotal,
    };
  }

  async resetAll() {
    await this.paymentRepo.query('DELETE FROM payment');
  }

  async resetOpeningBalances() {
    await this.openingBalanceRepo.query('DELETE FROM member_opening_balance');
  }
  async getApprovedPaymentsCapturedInMonth(month: number, year: number) {
    return this.paymentRepo.find({
      where: {
        capturedInMonth: month,
        capturedInYear: year,
        status: PaymentStatus.APPROVED,
      },
      select: {
        id: true,
        amount: true,
        fineAmount: true,
        type: true,
      },
    });
  }

  getCaptureMonthAndYear() {
    const now = new Date();
    return { month: now.getMonth() + 1, year: now.getFullYear() };
  }

  async getNextUnpaidMonthAndYear(userId: number) {
    const { next } = await this.memberSchedule(userId);
    return periodFromKey(next);
  }
}
