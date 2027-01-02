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
import { Repository, Between } from 'typeorm';
import { Expense } from './entities/expense.entity';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { Salary } from '../salaries/entities/salary.entity';
import { MonthlySheet } from 'src/sheets/entities/monthly-sheet.entity';
import { SheetsService } from '../sheets/sheets.service';

@Injectable()
export class ExpensesService implements OnModuleInit {
  constructor(
    private accounts: AccountsService,
    @InjectRepository(Expense)
    private expenseRepo: Repository<Expense>,
    @InjectRepository(MonthlySheet)
    private sheetRepo: Repository<MonthlySheet>,
    @Inject(forwardRef(() => SheetsService))
    private sheetsService: SheetsService,
  ) {}

  async onModuleInit() {
    try {
      // Migrate existing expenses: calculate target month/year from date column
      await this.expenseRepo.query(
        `UPDATE expense SET "capturedInMonth" = EXTRACT(MONTH FROM date), "capturedInYear" = EXTRACT(YEAR FROM date) WHERE "capturedInMonth" IS NULL`,
      );
    } catch (err) {
      console.error(
        'Failed to migrate existing expenses capturedInMonth/capturedInYear',
        err,
      );
    }
  }

  getCaptureMonthAndYear(
    targetMonth: number,
    targetYear: number,
  ): { month: number; year: number } {
    return { month: targetMonth, year: targetYear };
  }

  async create(dto: CreateExpenseDto, userId: number) {
    await this.accounts.requireHead(dto.headId, HeadType.EXPENSE);
    const expDate = new Date(
      dto.date.length === 10 ? dto.date + 'T00:00:00' : dto.date,
    );
    const targetMonth = expDate.getMonth() + 1;
    const targetYear = expDate.getFullYear();

    if (this.sheetsService.isMonthLocked(targetMonth, targetYear)) {
      throw new BadRequestException('Cannot add an expense to a locked month.');
    }

    const capture = this.getCaptureMonthAndYear(targetMonth, targetYear);

    const expense = this.expenseRepo.create({
      ...dto,
      title: dto.title.trim(),
      date: expDate,
      addedBy: userId,
      capturedInMonth: capture.month,
      capturedInYear: capture.year,
    });
    await this.expenseRepo.save(expense);

    // ✅ ডাইনামিক শিট রিক্যালকুলেট
    if (expense.capturedInMonth && expense.capturedInYear) {
      await this.sheetsService.recalculateSheetCascade(
        expense.capturedInMonth,
        expense.capturedInYear,
      );
    }

    return { message: 'Expense added', data: expense };
  }

  async findAll() {
    return this.expenseRepo.find({
      relations: { user: true, head: true },
      order: { date: 'DESC' },
    });
  }

  async listBills() {
    // Read the old salary entries in place. Copying them into expense would
    // debit the same money again in existing sheets and fund totals.
    const [expenses, salaries] = await Promise.all([
      this.expenseRepo.find({ relations: { head: true } }),
      this.expenseRepo.manager.find(Salary, {
        select: {
          id: true,
          amount: true,
          createdAt: true,
          month: true,
          year: true,
          user: { name: true },
        },
        relations: { user: true },
      }),
    ]);
    return [
      ...expenses,
      ...salaries.map((s) => ({
        id: 'S-' + s.id,
        title: s.user.name,
        category: 'Salary',
        description: 'বেতন · ' + s.month + '/' + s.year,
        amount: s.amount,
        date: s.createdAt,
        historical: true,
      })),
    ];
  }

  async findByMonth(month: number, year: number) {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);
    const expenses = await this.expenseRepo.find({
      where: { date: Between(startDate, endDate) },
      relations: { user: true, head: true },
      order: { date: 'DESC' },
    });
    const total = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
    return {
      message: 'Expenses fetched',
      count: expenses.length,
      total,
      data: expenses,
    };
  }

  async remove(id: number) {
    const expense = await this.expenseRepo.findOne({ where: { id } });
    if (!expense) throw new NotFoundException('Expense not found');

    if (expense.capturedInMonth && expense.capturedInYear) {
      if (
        this.sheetsService.isMonthLocked(
          expense.capturedInMonth,
          expense.capturedInYear,
        )
      ) {
        throw new BadRequestException(
          'Cannot delete an expense from a locked month.',
        );
      }
    }

    await this.expenseRepo.delete(id);

    // ✅ ডাইনামিক শিট রিক্যালকুলেট
    if (expense.capturedInMonth && expense.capturedInYear) {
      await this.sheetsService.recalculateSheetCascade(
        expense.capturedInMonth,
        expense.capturedInYear,
      );
    }

    return { message: 'Expense deleted', id };
  }

  // Sheet generate এর জন্য
  async getTotalExpenseByMonth(month: number, year: number): Promise<number> {
    const expenses = await this.expenseRepo.find({
      where: { capturedInMonth: month, capturedInYear: year },
    });
    return expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  }

  async getExpensesByMonthCaptured(
    month: number,
    year: number,
  ): Promise<Expense[]> {
    return this.expenseRepo.find({
      where: { capturedInMonth: month, capturedInYear: year },
      relations: { user: true, head: true },
      order: { date: 'DESC' },
    });
  }

  // Reset
  async resetAll() {
    await this.expenseRepo.query('DELETE FROM expense');
  }
}
