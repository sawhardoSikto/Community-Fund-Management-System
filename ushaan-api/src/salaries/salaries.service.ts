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
import { SheetsService } from '../sheets/sheets.service';

@Injectable()
export class SalariesService implements OnModuleInit {
  constructor(
    @InjectRepository(Salary)
    private salaryRepo: Repository<Salary>,
    @Inject(forwardRef(() => SheetsService))
    private sheetsService: SheetsService,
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

  async resetAll() {
    await this.salaryRepo.query('DELETE FROM salary');
  }
}
