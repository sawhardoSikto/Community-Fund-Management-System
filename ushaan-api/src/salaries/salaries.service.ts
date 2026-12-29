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
import { Salary } from './entities/salary.entity';
import { CreateSalaryDto } from './dto/create-salary.dto';
import { MonthlySheet } from 'src/sheets/entities/monthly-sheet.entity';
import { SheetsService } from '../sheets/sheets.service';
import { UsersService } from '../users/users.service';

@Injectable()
export class SalariesService implements OnModuleInit {
  constructor(
    @InjectRepository(Salary)
    private salaryRepo: Repository<Salary>,
    @InjectRepository(MonthlySheet)
    private sheetRepo: Repository<MonthlySheet>,
    @Inject(forwardRef(() => SheetsService))
    private sheetsService: SheetsService,
    private readonly users: UsersService,
  ) {}

  async onModuleInit() {
    try {
      await this.salaryRepo.query(
        `UPDATE salary SET "capturedInMonth" = month, "capturedInYear" = year WHERE "capturedInMonth" IS NULL`,
      );
    } catch (err) {
      console.error(
        'Failed to migrate existing salaries capturedInMonth/capturedInYear',
        err,
      );
    }
  }

  getCaptureMonthAndYear() {
    const now = new Date();
    return { month: now.getMonth() + 1, year: now.getFullYear() };
  }

  // Accountant — salary add করো
  async create(dto: CreateSalaryDto) {
    if (!(await this.users.findFundMember(dto.userId)))
      throw new NotFoundException('User not found');
    // একই মাসে একই user এর salary আছে কিনা check
    const existing = await this.salaryRepo.findOne({
      where: { userId: dto.userId, month: dto.month, year: dto.year },
    });
    if (existing)
      throw new BadRequestException(
        `Salary for this user already added for ${dto.month}/${dto.year}`,
      );

    const capture = this.getCaptureMonthAndYear();

    const salary = this.salaryRepo.create({
      ...dto,
      capturedInMonth: capture.month,
      capturedInYear: capture.year,
    });
    await this.salaryRepo.save(salary);

    // ✅ ডাইনামিক শিট রিক্যালকুলেট
    if (salary.capturedInMonth && salary.capturedInYear) {
      await this.sheetsService.recalculateSheetCascade(
        salary.capturedInMonth,
        salary.capturedInYear,
      );
    }

    return { message: 'Salary added', data: salary };
  }

  // একটা মাসের সব salary দেখো
  async getByMonth(month: number, year: number) {
    const salaries = await this.salaryRepo.find({
      where: { month, year },
      relations: { user: true },
      order: { createdAt: 'ASC' },
    });
    const total = salaries.reduce((sum, s) => sum + Number(s.amount), 0);
    return {
      message: 'Salaries fetched',
      count: salaries.length,
      total,
      data: salaries,
    };
  }

  // সব salary দেখো
  async findAll() {
    const salaries = await this.salaryRepo.find({
      relations: { user: true },
      order: { year: 'DESC', month: 'DESC' },
    });
    return {
      message: 'All salaries fetched',
      count: salaries.length,
      data: salaries,
    };
  }

  // Salary delete করো
  async remove(id: number) {
    const salary = await this.salaryRepo.findOne({ where: { id } });
    if (!salary) throw new NotFoundException('Salary not found');

    if (salary.capturedInMonth && salary.capturedInYear) {
      if (
        this.sheetsService.isMonthLocked(
          salary.capturedInMonth,
          salary.capturedInYear,
        )
      ) {
        throw new BadRequestException(
          'Cannot delete a salary from a locked month.',
        );
      }
    }

    await this.salaryRepo.delete(id);

    // ✅ ডাইনামিক শিট রিক্যালকুলেট
    if (salary.capturedInMonth && salary.capturedInYear) {
      await this.sheetsService.recalculateSheetCascade(
        salary.capturedInMonth,
        salary.capturedInYear,
      );
    }

    return { message: 'Salary deleted', id };
  }

  // Sheet generate এর জন্য
  async getSalariesByMonth(month: number, year: number): Promise<Salary[]> {
    return this.salaryRepo.find({
      where: { capturedInMonth: month, capturedInYear: year },
      relations: { user: true },
    });
  }

  // Default salary বানাও (admin, secretary, accountant)
  async createDefaultSalaries(
    month: number,
    year: number,
    users: { id: number; role: string }[],
  ) {
    const defaultAmounts: Record<string, number> = {
      admin: 30,
      general_secretary: 20,
      accountant: 50,
    };

    const existing = await this.salaryRepo.find({
      where: { month, year },
      select: { userId: true },
    });
    const paid = new Set(existing.map((row) => row.userId));
    const capture = this.getCaptureMonthAndYear();
    const created: Salary[] = [];
    for (const user of users) {
      if (paid.has(user.id) || !defaultAmounts[user.role]) continue;
      paid.add(user.id);
      created.push(
        this.salaryRepo.create({
          userId: user.id,
          month,
          year,
          role: user.role,
          amount: defaultAmounts[user.role],
          capturedInMonth: capture.month,
          capturedInYear: capture.year,
        }),
      );
    }
    if (created.length) {
      await this.salaryRepo.save(created);
      await this.sheetsService.recalculateSheetCascade(
        capture.month,
        capture.year,
      );
    }
    return created;
  }
  async resetAll() {
    await this.salaryRepo.query('DELETE FROM salary');
  }
}
