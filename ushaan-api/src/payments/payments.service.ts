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
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { SheetsService } from 'src/sheets/sheets.service';
import { Payment, PaymentStatus } from './entities/payment.entity';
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
    @InjectRepository(Payment)
    private paymentRepo: Repository<Payment>,
    @InjectRepository(MemberOpeningBalance)
    private openingBalanceRepo: Repository<MemberOpeningBalance>,
    @InjectRepository(MonthlySheet) // ✅ add করো
    private sheetRepo: Repository<MonthlySheet>,
    @InjectRepository(Fine)
    private fineRepo: Repository<Fine>,
    private usersService: UsersService,
    private notificationsService: NotificationsService,
    @Inject(forwardRef(() => SheetsService))
    private sheetsService: SheetsService,
    private settingsService: SettingsService,
  ) {}

  async onModuleInit() {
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
    const { user, first, coverage } = await this.memberSchedule(userId);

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

    // ১. Due months খোঁজো
    const dueMonths = unpaidPeriods(
      first,
      periodKey(dto.month, dto.year),
      coverage,
    );
    const coveredMonths = [...dueMonths, { month: dto.month, year: dto.year }];
    let totalAmount = user.monthlyAmount * coveredMonths.length;

    let finesTotal = 0;
    let fineIdsStr: string | null = null;
    let fineNoteSuffix = '';

    if (dto.fineIds && dto.fineIds.length > 0) {
      const fines = await this.fineRepo.find({
        where: {
          id: In(dto.fineIds),
          userId,
          status: FineStatus.PENDING,
        },
      });
      finesTotal = fines.reduce((sum, f) => sum + Number(f.amount), 0);
      totalAmount += finesTotal;
      fineIdsStr = JSON.stringify(fines.map((f) => f.id));
      if (fines.length > 0) {
        fineNoteSuffix = ` Fines covered: ${fines.map((f) => `${f.reason} (${f.amount} ৳)`).join(', ')}`;
      }
    }

    // ২. Current month already paid or covered?
    if (coverage.has(periodKey(dto.month, dto.year)))
      throw new BadRequestException(
        `Payment for ${dto.month}/${dto.year} already submitted`,
      );
    // ৩. Single bundled payment create করো
    const payment = this.paymentRepo.create({
      userId,
      month: dto.month,
      year: dto.year,
      amount: totalAmount,
      paymentMethod: dto.paymentMethod,
      transactionNumber: dto.transactionNumber,
      note: `${
        dueMonths.length > 0
          ? `${dto.note ? `${dto.note}. ` : ''}Due months covered: ${dueMonths.map((d) => `${d.month}/${d.year}`).join(', ')}`
          : dto.note || ''
      }${fineNoteSuffix}`,
      status: PaymentStatus.PENDING,
      coveredMonths: JSON.stringify(coveredMonths),
      type: dto.type || 'monthly',
      fineIds: fineIdsStr,
    });
    await this.paymentRepo.save(payment);

    return {
      message: `Payment submitted (${coveredMonths.length} months)`,
      dueMonths: dueMonths.length,
      totalAmount,
      data: payment,
    };
  }

  private async memberSchedule(userId: number) {
    const [user, payments, opening, settings] = await Promise.all([
      this.usersService.findFundMember(userId),
      this.paymentRepo.find({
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
        },
      }),
      this.openingBalanceRepo.findOne({ where: { userId } }),
      this.settingsService.getSettings(),
    ]);
    if (!user) throw new NotFoundException('User not found');
    const start = dueStart(user.createdAt, opening, settings);
    const coverage = indexCoverage(payments);
    const first = periodKey(start.month, start.year);
    let next = first;
    while (coverage.has(next)) next++;
    return { user, first, coverage, next };
  }

  async getSheetPaymentData() {
    const [payments, openings, fines, settings] = await Promise.all([
      this.paymentRepo.find({
        where: { status: PaymentStatus.APPROVED },
        order: { year: 'ASC', month: 'ASC' },
      }),
      this.openingBalanceRepo.find({
        select: { userId: true, upToMonth: true, upToYear: true },
      }),
      this.fineRepo.find({
        where: { status: FineStatus.PENDING },
        select: { userId: true, amount: true },
      }),
      this.settingsService.getSettings(),
    ]);
    return {
      payments: byMember(payments),
      openings: byMember(openings),
      fines: byMember(fines),
      settings,
    };
  }

  // Member — নিজের payments দেখো
  async getMyPayments(userId: number) {
    const payments = await this.paymentRepo.find({
      where: { userId },
      order: { year: 'DESC', month: 'DESC' },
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
      relations: { user: true },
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
      relations: { user: true },
      order: { year: 'DESC', month: 'DESC', createdAt: 'DESC' },
    });
    return {
      message: 'All payments fetched',
      count: payments.length,
      data: payments,
    };
  }

  // Accountant — payment approve/reject/revert করো
  async updatePaymentStatus(
    paymentId: number,
    accountantId: number,
    dto: UpdatePaymentDto,
  ) {
    const payment = await this.paymentRepo.findOne({
      where: { id: paymentId },
    });
    if (!payment) throw new NotFoundException('Payment not found');

    const oldStatus = payment.status;
    const oldMonth = payment.capturedInMonth;
    const oldYear = payment.capturedInYear;

    if (oldStatus === PaymentStatus.APPROVED && oldMonth && oldYear) {
      if (this.sheetsService.isMonthLocked(oldMonth, oldYear)) {
        throw new BadRequestException(
          'Cannot modify or revert a payment from a locked month.',
        );
      }
    }

    if (
      oldStatus === PaymentStatus.APPROVED &&
      dto.status !== PaymentStatus.APPROVED
    ) {
      if (payment.fineIds) {
        try {
          const fineIds = JSON.parse(payment.fineIds) as number[];
          if (Array.isArray(fineIds) && fineIds.length > 0) {
            await this.fineRepo.update(
              { id: In(fineIds) },
              {
                status: FineStatus.PENDING,
                paidAt: null,
                paymentId: null,
              },
            );
          }
        } catch (err) {
          console.error('Failed to revert fine statuses to pending', err);
        }
      }
    }

    if (dto.status === PaymentStatus.PENDING) {
      payment.status = PaymentStatus.PENDING;
      payment.capturedInMonth = null;
      payment.capturedInYear = null;
      payment.approvedBy = null;
      payment.approvedAt = null;
    } else {
      payment.status = dto.status;
      payment.approvedBy = accountantId;
      if (dto.status === PaymentStatus.APPROVED) {
        payment.approvedAt = new Date();
        const capture = this.getCaptureMonthAndYear();
        payment.capturedInMonth = capture.month;
        payment.capturedInYear = capture.year;

        if (payment.fineIds) {
          try {
            const fineIds = JSON.parse(payment.fineIds) as number[];
            if (Array.isArray(fineIds) && fineIds.length > 0) {
              await this.fineRepo.update(
                { id: In(fineIds) },
                {
                  status: FineStatus.PAID,
                  paidAt: new Date(),
                  paymentId: payment.id,
                },
              );
            }
          } catch (err) {
            console.error('Failed to update fine statuses to paid', err);
          }
        }
      }
    }

    if (dto.note !== undefined) payment.note = dto.note;
    await this.paymentRepo.save(payment);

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
      relations: { user: true },
    });
  }

  // Admin/Accountant — manually payment add করো (auto approved)
  async createManualPayment(dto: ManualPaymentDto, addedBy: number) {
    const user = await this.usersService.findFundMember(dto.userId);
    if (!user) throw new NotFoundException('User not found');

    const months = dto.months || [];
    const fineIds = dto.fineIds || [];

    if (months.length === 0 && fineIds.length === 0) {
      throw new BadRequestException('No bills selected for payment');
    }

    // Calculate fines
    let finesTotal = 0;
    let fineNoteSuffix = '';
    if (fineIds.length > 0) {
      const fines = await this.fineRepo.find({
        where: {
          id: In(fineIds),
          userId: dto.userId,
          status: FineStatus.PENDING,
        },
      });
      finesTotal = fines.reduce((sum, f) => sum + Number(f.amount), 0);
      if (fines.length > 0) {
        fineNoteSuffix = `Fines covered: ${fines.map((f) => `${f.reason} (${f.amount} ৳)`).join(', ')}`;
      }
    }

    let totalAmount = finesTotal;
    let mainMonth = new Date().getMonth() + 1;
    let mainYear = new Date().getFullYear();
    let coveredMonths: any[] = [];
    let monthsNoteSuffix = '';

    if (months.length > 0) {
      // Sort chronologically
      months.sort((a, b) => a.year - b.year || a.month - b.month);
      const latest = months[months.length - 1];
      mainMonth = latest.month;
      mainYear = latest.year;
      coveredMonths = months;
      totalAmount += user.monthlyAmount * months.length;
      monthsNoteSuffix = `Months covered: ${months.map((m) => `${m.month}/${m.year}`).join(', ')}`;
    }

    // Construct Note
    let finalNote = dto.note ? `${dto.note}. ` : '';
    if (monthsNoteSuffix) finalNote += monthsNoteSuffix + '. ';
    if (fineNoteSuffix) finalNote += fineNoteSuffix;

    const capture = this.getCaptureMonthAndYear();

    let approvedDate = new Date();
    if (dto.paymentDate) {
      approvedDate = new Date(dto.paymentDate);
    }

    const payment = this.paymentRepo.create({
      userId: dto.userId,
      month: mainMonth,
      year: mainYear,
      amount: totalAmount,
      paymentMethod: dto.paymentMethod,
      transactionNumber: dto.transactionNumber,
      status: PaymentStatus.APPROVED, // ✅ auto approved
      approvedBy: addedBy,
      approvedAt: approvedDate,
      paymentDate: dto.paymentDate || approvedDate.toISOString().split('T')[0],
      capturedInMonth: capture.month,
      capturedInYear: capture.year,
      coveredMonths:
        coveredMonths.length > 0 ? JSON.stringify(coveredMonths) : null,
      fineIds: fineIds.length > 0 ? JSON.stringify(fineIds) : null,
      type: months.length > 0 ? 'monthly' : 'fine',
      note: finalNote || 'Manually added by admin/accountant',
    });

    await this.paymentRepo.save(payment);

    // Update Fines
    if (fineIds.length > 0) {
      await this.fineRepo.update(
        { id: In(fineIds) },
        {
          status: FineStatus.PAID,
          paidAt: approvedDate,
          paymentId: payment.id,
        },
      );
    }

    await this.notificationsService.create(
      dto.userId,
      `আপনার ম্যানুয়াল পেমেন্ট যুক্ত করা হয়েছে (Total: ${totalAmount} ৳)।`,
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
    const { user, first, coverage } = await this.memberSchedule(userId);
    const now = new Date();
    const end = periodKey(
      month ? Number(month) : now.getMonth() + 1,
      year ? Number(year) : now.getFullYear(),
    );
    const data = unpaidPeriods(first, end + 1, coverage).map((period) => ({
      ...period,
      amount: user.monthlyAmount,
    }));
    return { message: 'Due history fetched', count: data.length, data };
  }

  async getMemberBills(userId: number) {
    const [{ user, first, coverage, next }, fines] = await Promise.all([
      this.memberSchedule(userId),
      this.fineRepo.find({
        where: { userId, status: FineStatus.PENDING },
        order: { createdAt: 'ASC' },
      }),
    ]);
    const now = new Date();
    const current = periodKey(now.getMonth() + 1, now.getFullYear());
    const dues = unpaidPeriods(first, current + 1, coverage).map((d) => ({
      id: `due_${d.month}_${d.year}`,
      type: 'monthly',
      month: d.month,
      year: d.year,
      amount: user.monthlyAmount,
      label: `Monthly Subscription - ${new Date(d.year, d.month - 1).toLocaleString('default', { month: 'long' })} ${d.year}`,
    }));

    const mappedFines = fines.map((f) => ({
      id: `fine_${f.id}`,
      fineId: f.id,
      type: 'fine',
      amount: Number(f.amount),
      label: `Fine: ${f.reason || 'Penalty'}`,
    }));

    // Advances start immediately after the last due month, or at the first
    // uncovered month if there are no dues.
    const lastDue = dues.at(-1);
    const advanceStart = lastDue
      ? periodKey(lastDue.month, lastDue.year) + 1
      : next;
    const { month: nextUnpaidMonth, year: nextUnpaidYear } =
      periodFromKey(advanceStart);

    const advances: any[] = [];
    let cm = nextUnpaidMonth;
    let cy = nextUnpaidYear;
    for (let i = 0; i < 12; i++) {
      advances.push({
        id: `advance_${cm}_${cy}`,
        type: 'advance',
        month: cm,
        year: cy,
        amount: user.monthlyAmount,
        label: `Advance - ${new Date(cy, cm - 1).toLocaleString('default', { month: 'long' })} ${cy}`,
      });
      cm++;
      if (cm > 12) {
        cm = 1;
        cy++;
      }
    }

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
        fineIds: true,
        type: true,
        coveredMonths: true,
        user: { monthlyAmount: true },
      },
      relations: { user: true },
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
