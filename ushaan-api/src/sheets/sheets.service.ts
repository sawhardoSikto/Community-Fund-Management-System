import { groupExpenses, groupIncome } from '../accounts/head-totals';
import { paidCharge, receiptAmounts } from '../payments/amounts';
import { chargeForPeriod } from '../users/subscriptions';
import {
  byMember,
  dueStart,
  indexCoverage,
  periodKey,
} from '../payments/coverage';
import { monthlyTotals, publishedTotals, type FundTotals } from './fund-totals';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { MonthlySheet, SheetStatus } from './entities/monthly-sheet.entity';
import { CreateSheetDto } from './dto/create-sheet.dto';
import { PaymentsService } from '../payments/payments.service';
import { ProjectsService } from '../projects/projects.service';
import { SalariesService } from '../salaries/salaries.service';
import { UsersService } from '../users/users.service';
import { SettingsService } from 'src/settings/settings.service';
import { ExpensesService } from 'src/expenses/expenses.service';
import { NotificationsService } from 'src/notifications/notifications.service';

@Injectable()
export class SheetsService implements OnModuleInit {
  constructor(
    @InjectRepository(MonthlySheet)
    private sheetRepo: Repository<MonthlySheet>,
    @Inject(forwardRef(() => PaymentsService))
    private paymentsService: PaymentsService,
    @Inject(forwardRef(() => ProjectsService))
    private projectsService: ProjectsService,
    @Inject(forwardRef(() => SalariesService))
    private salariesService: SalariesService,
    private usersService: UsersService,
    private settingsService: SettingsService,
    @Inject(forwardRef(() => ExpensesService))
    private expensesService: ExpensesService, // ✅ নতুন
    private notificationsService: NotificationsService, // ✅ নতুন
  ) {}

  isMonthLocked(month: number, year: number): boolean {
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    if (year < currentYear) return true;
    if (year === currentYear && month < currentMonth) return true;

    return false;
  }

  async onModuleInit() {
    // সার্ভার স্টার্ট হওয়ার সময় চলতি ক্যালেন্ডার মাসের শিট তৈরি করো ও রিক্যালকুলেট করো
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    try {
      await this.recalculateSheetCascade(currentMonth, currentYear);
      console.log(
        `[SheetsService] Auto-initialized/recalculated sheet for ${currentMonth}/${currentYear}`,
      );
    } catch (err) {
      console.error(
        '[SheetsService] Failed to auto-initialize sheet on startup:',
        err,
      );
    }
  }

  @Cron('0 0 1 * *') // প্রতি মাসের ১ তারিখ রাত ১২টায়
  async handleMonthlyAutoSheetGeneration() {
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    try {
      await this.recalculateSheetCascade(currentMonth, currentYear);
      console.log(
        `[SheetsService] Cron Job: Auto-generated sheet for ${currentMonth}/${currentYear}`,
      );
    } catch (err) {
      console.error(
        '[SheetsService] Cron Job: Failed to auto-generate sheet:',
        err,
      );
    }
  }

  async getOrCreateDraftSheet(
    month: number,
    year: number,
  ): Promise<MonthlySheet> {
    let sheet = await this.sheetRepo.findOne({ where: { month, year } });
    if (!sheet) {
      const previousSheet = await this.getPreviousSheet(month, year);
      const previousBalance = previousSheet
        ? Number(previousSheet.cashInHand)
        : Number((await this.settingsService.getSettings()).openingCashInHand);

      sheet = this.sheetRepo.create({
        month,
        year,
        totalMemberIncome: 0,
        totalFineIncome: 0,
        totalProjectIncome: 0,
        totalProjectExpense: 0,
        totalSalary: 0,
        totalGeneralExpense: 0,
        totalCapitalReturn: 0,
        previousBalance,
        cashInHand: previousBalance,
        totalInvested: 0,
        totalAsset: previousBalance,
        status: SheetStatus.PUBLISHED,
      });
      try {
        await this.sheetRepo.save(sheet);
      } catch (err) {
        sheet = await this.sheetRepo.findOne({ where: { month, year } });
        if (!sheet) {
          throw err;
        }
      }
    }
    return sheet;
  }

  private async getMonthTotals(month: number, year: number) {
    const [totals] = await this.sheetRepo.query<FundTotals[]>(monthlyTotals, [
      month,
      year,
    ]);
    return {
      totalProjectIncome: Number(totals.profit),
      totalCapitalReturn: Number(totals.returned),
      totalProjectExpense: Number(totals.investment),
      totalSalary: Number(totals.salary),
      totalGeneralExpense: Number(totals.expenses),
      totalInvested: Number(totals.invested),
      activeInvested: Number(totals.active),
    };
  }

  private async previousBalance(month: number, year: number) {
    const previous = await this.getPreviousSheet(month, year);
    return Number(
      previous?.cashInHand ??
        (await this.settingsService.getSettings()).openingCashInHand,
    );
  }

  async recalculateSheetCascade(
    month: number,
    year: number,
    existing?: MonthlySheet,
  ): Promise<MonthlySheet> {
    const [sheet, previousBalance, payments, totals] = await Promise.all([
      existing ?? this.getOrCreateDraftSheet(month, year),
      this.previousBalance(month, year),
      this.paymentsService.getApprovedPaymentsCapturedInMonth(month, year),
      this.getMonthTotals(month, year),
    ]);
    const {
      totalProjectIncome,
      totalCapitalReturn,
      totalProjectExpense,
      totalSalary,
      totalGeneralExpense,
      totalInvested,
      activeInvested,
    } = totals;

    const {
      monthlyIncome: totalMemberIncome,
      fineIncome: totalFineIncome,
      other,
    } = groupIncome(payments);
    const totalOtherIncome = other.reduce((sum, row) => sum + row.amount, 0);

    // ৮. হিসাব
    const cashInHand =
      previousBalance +
      totalMemberIncome +
      totalFineIncome +
      totalOtherIncome +
      totalProjectIncome +
      totalCapitalReturn -
      totalSalary -
      totalProjectExpense -
      totalGeneralExpense;

    const totalAsset = cashInHand + activeInvested;

    const values = {
      previousBalance,
      totalMemberIncome,
      totalFineIncome,
      totalOtherIncome,
      totalProjectIncome,
      totalCapitalReturn,
      totalProjectExpense,
      totalSalary,
      totalGeneralExpense,
      cashInHand,
      totalInvested,
      totalAsset,
    };
    // A read of an unchanged sheet must not issue an UPDATE or a save-time SELECT.
    if (
      (Object.keys(values) as (keyof typeof values)[]).some(
        (key) => Number(sheet[key]) !== values[key],
      )
    ) {
      await this.sheetRepo.update(sheet.id, values);
      Object.assign(sheet, values);
    }

    // ১০. ক্যাসকেড (পরবর্তী মাসের শিট থাকলে তা-ও আপডেট করো)
    let nextMonth = month + 1;
    let nextYear = year;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    const nextSheet = await this.sheetRepo.findOne({
      where: { month: nextMonth, year: nextYear },
    });
    if (nextSheet) {
      await this.recalculateSheetCascade(nextMonth, nextYear, nextSheet);
    }
    return sheet;
  }

  // Sheet generate করো (draft)
  async generateSheet(dto: CreateSheetDto, accountantId: number) {
    const existing = await this.sheetRepo.findOne({
      where: { month: dto.month, year: dto.year },
    });
    if (existing) {
      await this.recalculateSheetCascade(dto.month, dto.year, existing);
      const updated = await this.sheetRepo.findOne({
        where: { month: dto.month, year: dto.year },
      });
      return { message: 'Sheet updated successfully', data: updated };
    }

    const sheet = await this.recalculateSheetCascade(dto.month, dto.year);
    await this.sheetRepo.update(sheet.id, { publishedBy: accountantId });

    return { message: 'Sheet generated (published)', data: sheet };
  }

  // Sheet publish করো
  async publishSheet(id: number, accountantId: number) {
    const sheet = await this.sheetRepo.findOne({ where: { id } });
    if (!sheet) throw new NotFoundException('Sheet not found');
    if (sheet.status === SheetStatus.PUBLISHED) {
      throw new BadRequestException('Sheet already published');
    }

    sheet.status = SheetStatus.PUBLISHED;
    sheet.publishedBy = accountantId;
    sheet.publishedAt = new Date();
    await this.sheetRepo.save(sheet);

    const recipients = await this.usersService.findRecipients();
    await this.notificationsService.notifyMonthly(
      recipients.map((user) => user.id),
      'sheet',
      sheet.month,
      sheet.year,
    );

    return { message: 'Sheet published successfully', data: sheet };
  }

  // Share only overlapping reads. Mutations always run their own recalculation.
  private readonly refreshing = new Map<number, Promise<MonthlySheet>>();

  ensureCurrentMonthSheet(): Promise<MonthlySheet> {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const key = periodKey(month, year);
    const pending = this.refreshing.get(key);
    if (pending) return pending;
    const refresh = this.recalculateSheetCascade(month, year).finally(() =>
      this.refreshing.delete(key),
    );
    this.refreshing.set(key, refresh);
    return refresh;
  }

  // সব sheets দেখো
  async findAll() {
    await this.ensureCurrentMonthSheet(); // ✅ সর্বদা চলতি মাসের শিট নিশ্চিত করো
    const sheets = await this.sheetRepo.find({
      order: { year: 'DESC', month: 'DESC' },
    });
    return { message: 'Sheets fetched', count: sheets.length, data: sheets };
  }

  // একটা sheet এর full details দেখো
  async findOne(id: number) {
    const sheet = await this.sheetRepo.findOne({ where: { id } });
    if (!sheet) throw new NotFoundException('Sheet not found');

    const { month, year } = sheet;
    const [projectTransactions, salaries, expenses, users, history] =
      await Promise.all([
        this.projectsService.getTransactionsByMonth(month, year),
        this.salariesService.getSalariesByMonth(month, year),
        this.expensesService.getExpensesByMonthCaptured(month, year),
        this.usersService.findSheetMembers(),
        this.paymentsService.getSheetPaymentData(),
      ]);

    // Preserve the previous type order for transactions on the same date.
    const priority = { profit: 0, expense: 1, capital_return: 2 };
    projectTransactions.sort(
      (a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime() ||
        priority[a.type] - priority[b.type],
    );

    const captured = Array.from(history.payments.values()).flatMap((payments) =>
      payments.filter(
        (p) => p.capturedInMonth === month && p.capturedInYear === year,
      ),
    );
    const capturedByUser = byMember(captured);
    const memberPaymentStatus = users.map((member) => {
      const memberApprovedPayments = history.payments.get(member.id) ?? [];
      const coverage = indexCoverage(memberApprovedPayments);
      const paidDues: { month: number; year: number }[] = [];
      const unpaidDues: { month: number; year: number }[] = [];
      const paidDuesInThisSheet: { month: number; year: number }[] = [];

      // Trace from member join date to this sheet's month/year (exclusive)
      const start = dueStart(
        member.createdAt,
        history.openings.get(member.id)?.[0],
        history.settings,
      );
      let checkMonth = start.month;
      let checkYear = start.year;

      while (
        checkYear < sheet.year ||
        (checkYear === sheet.year && checkMonth < sheet.month)
      ) {
        const coveringPayment = coverage.get(periodKey(checkMonth, checkYear));

        if (coveringPayment) {
          // Determine the capture date of the payment
          const capYear =
            coveringPayment.capturedInYear ?? coveringPayment.year;
          const capMonth =
            coveringPayment.capturedInMonth ?? coveringPayment.month;
          // If captured on or before the sheet date, consider it paid for that month
          if (
            capYear < sheet.year ||
            (capYear === sheet.year && capMonth <= sheet.month)
          ) {
            paidDues.push({ month: checkMonth, year: checkYear });
            if (capYear === sheet.year && capMonth === sheet.month) {
              paidDuesInThisSheet.push({ month: checkMonth, year: checkYear });
            }
          } else {
            // Captured after the sheet date, still unpaid for this month
            unpaidDues.push({ month: checkMonth, year: checkYear });
          }
        } else {
          // No payment covering this month
          unpaidDues.push({ month: checkMonth, year: checkYear });
        }

        // Increment month/year
        checkMonth++;
        if (checkMonth > 12) {
          checkMonth = 1;
          checkYear++;
        }
      }

      // Check if the current month is paid
      const currentPayment = coverage.get(periodKey(sheet.month, sheet.year));

      const paidCurrent = !!currentPayment;
      const paid = paidCurrent; // To maintain compatibility with existing frontend code

      const paymentsInThisSheet = capturedByUser.get(member.id) ?? [];
      const paidInThisSheetAmount = paymentsInThisSheet.reduce(
        (sum, p) => sum + Number(p.amount),
        0,
      );

      const fineIncomeInThisSheetForUser = paymentsInThisSheet.reduce(
        (sum, p) => sum + receiptAmounts(p).fine,
        0,
      );
      const monthlyAmount = currentPayment
        ? paidCharge(currentPayment, sheet.month, sheet.year)
        : chargeForPeriod(member, periodKey(sheet.month, sheet.year));
      const totalDue = unpaidDues.reduce(
        (sum, d) => sum + chargeForPeriod(member, periodKey(d.month, d.year)),
        0,
      );
      const paidDuesTotal = paidDuesInThisSheet.reduce(
        (sum, d) =>
          sum +
          paidCharge(
            coverage.get(periodKey(d.month, d.year))!,
            d.month,
            d.year,
          ),
        0,
      );

      // Construct displayAmount
      let displayAmount = '';
      if (paidCurrent) {
        const capYear = currentPayment.capturedInYear ?? currentPayment.year;
        const capMonth = currentPayment.capturedInMonth ?? currentPayment.month;
        const isCapturedLater =
          capYear > sheet.year ||
          (capYear === sheet.year && capMonth > sheet.month);
        const isCapturedEarlier =
          capYear < sheet.year ||
          (capYear === sheet.year && capMonth < sheet.month);

        if (isCapturedLater) {
          displayAmount = `বকেয়া পরিশোধিত (${capMonth}/${capYear} শিটে)`;
        } else if (isCapturedEarlier) {
          displayAmount = 'অগ্রিম পরিশোধিত';
        } else if (paidDuesInThisSheet.length > 0) {
          displayAmount = `${paidDuesTotal} বকেয়া + ${monthlyAmount} চলতি = ${paidDuesTotal + monthlyAmount} ৳`;
        } else {
          displayAmount = `${monthlyAmount} ৳`;
        }
      } else {
        if (unpaidDues.length > 0) {
          displayAmount = `${totalDue} বকেয়া + ${monthlyAmount} চলতি = ${totalDue + monthlyAmount} ৳`;
        } else {
          displayAmount = `${monthlyAmount} ৳ due`;
        }
      }

      if (fineIncomeInThisSheetForUser > 0) {
        displayAmount += ` (+ জরিমানা: ${fineIncomeInThisSheetForUser} ৳)`;
      }
      for (const p of paymentsInThisSheet) {
        for (const item of receiptAmounts(p).items)
          displayAmount += ` (+ ${item.name}: ${item.amount} ৳)`;
      }
      if (member.fineDueAmount > 0) {
        const label = member.hasIncomeBills ? 'বকেয়া বিল' : 'বকেয়া জরিমানা';
        displayAmount += ` (+ ${label}: ${member.fineDueAmount} ৳)`;
      }

      return {
        id: member.id,
        name: member.name,
        role: member.role,
        monthlyAmount,
        fineDueAmount: member.fineDueAmount,
        status: paid ? 'paid' : 'due',
        payment: currentPayment || null,
        dueMonths: unpaidDues.map((d) => ({
          ...d,
          amount: chargeForPeriod(member, periodKey(d.month, d.year)),
        })),
        paidDues: paidDues,
        totalDue,
        displayAmount,
        paidInThisSheetAmount: Number(paidInThisSheetAmount.toFixed(2)),
      };
    });

    return {
      message: 'Sheet details fetched',
      data: {
        ...sheet,
        memberPayments: memberPaymentStatus,
        incomeByHead: groupIncome(captured).other,
        expensesByHead: groupExpenses(expenses, salaries),
        projectTransactions,
        salaries,
        expenses,
      },
    };
  }

  // Month/Year দিয়ে sheet দেখো
  async findByMonth(month: number, year: number) {
    const sheet = await this.sheetRepo.findOne({ where: { month, year } });
    if (!sheet)
      throw new NotFoundException(`Sheet for ${month}/${year} not found`);
    return this.findOne(sheet.id);
  }

  // Overall Fund Status
  async getOverallStatus() {
    await this.ensureCurrentMonthSheet(); // ✅ সর্বদা চলতি মাসের শিট নিশ্চিত করো
    const [settings, [totals]] = await Promise.all([
      this.settingsService.getSettings(),
      this.sheetRepo.query<
        Array<FundTotals & { payments: string | null; loss: string | null }>
      >(publishedTotals),
    ]);
    const openingCashInHand = Number(settings.openingCashInHand || 0);
    const openingTotalProfit = Number(settings.openingTotalProfit || 0);
    const totalMemberIncome = Number(totals.payments);
    const totalProjectProfit = Number(totals.profit);
    const totalCapitalReturn = Number(totals.returned);
    const totalSalary = Number(totals.salary);
    const totalProjectExpense = Number(totals.investment);
    const totalGeneralExpense = Number(totals.expenses);
    const totalCapitalLoss = Number(totals.loss);
    const totalInvested = Number(totals.invested);
    const activeInvested = Number(totals.active);

    // ৫. Real-time calculations
    const cashInHand =
      openingCashInHand +
      totalMemberIncome +
      totalProjectProfit +
      totalCapitalReturn -
      totalSalary -
      totalProjectExpense -
      totalGeneralExpense;

    const totalProfit =
      openingTotalProfit + totalProjectProfit - totalCapitalLoss;
    const totalAsset = cashInHand + activeInvested;

    return {
      message: 'Overall fund status',
      data: {
        cashInHand: cashInHand.toFixed(2),
        totalInvested: totalInvested.toFixed(2),
        totalProfit: totalProfit.toFixed(2),
        totalAsset: totalAsset.toFixed(2),
      },
    };
  }
  // Sheet delete করো (draft only)
  async remove(id: number) {
    const sheet = await this.sheetRepo.findOne({
      where: { id },
    });

    if (!sheet) {
      throw new NotFoundException('Sheet not found');
    }

    if (sheet.status === SheetStatus.PUBLISHED) {
      throw new BadRequestException('Published sheet cannot be deleted');
    }

    await this.sheetRepo.delete(id);

    return {
      message: 'Sheet deleted',
      id,
    };
  }
  // আগের মাসের sheet খোঁজো
  private async getPreviousSheet(month: number, year: number) {
    let prevMonth = month - 1;
    let prevYear = year;
    if (prevMonth === 0) {
      prevMonth = 12;
      prevYear--;
    }

    return this.sheetRepo.findOne({
      where: {
        month: prevMonth,
        year: prevYear,
        status: SheetStatus.PUBLISHED,
      },
    });
  }
  async resetAll() {
    await this.sheetRepo.query('DELETE FROM monthly_sheet');
    await this.ensureCurrentMonthSheet();
  }
}
