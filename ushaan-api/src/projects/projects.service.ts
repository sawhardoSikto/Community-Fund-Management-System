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
import { Project } from './entities/project.entity';
import {
  ProjectTransaction,
  TransactionType,
} from './entities/project-transaction.entity';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { SheetsService } from '../sheets/sheets.service';
import { UsersService } from '../users/users.service';
import { NotificationsService } from 'src/notifications/notifications.service';
import { MonthlySheet } from 'src/sheets/entities/monthly-sheet.entity';

@Injectable()
export class ProjectsService implements OnModuleInit {
  constructor(
    @InjectRepository(Project)
    private projectRepo: Repository<Project>,
    @InjectRepository(ProjectTransaction)
    private transactionRepo: Repository<ProjectTransaction>,
    @InjectRepository(MonthlySheet)
    private sheetRepo: Repository<MonthlySheet>,
    private usersService: UsersService,
    private notificationsService: NotificationsService,
    @Inject(forwardRef(() => SheetsService))
    private sheetsService: SheetsService,
  ) {}

  async onModuleInit() {
    try {
      await this.transactionRepo.query(
        `UPDATE project_transaction SET "capturedInMonth" = EXTRACT(MONTH FROM date), "capturedInYear" = EXTRACT(YEAR FROM date) WHERE "capturedInMonth" IS NULL`,
      );
    } catch (err) {
      console.error(
        'Failed to migrate existing project transactions capturedInMonth/capturedInYear',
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

  // সব project দেখো
  async findSummaries() {
    const projects = await this.projectRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.transactions', 't')
      .select(['p', 't.id', 't.type', 't.amount'])
      .orderBy('p.createdAt', 'DESC')
      .getMany();
    const data = projects.map((project) => {
      const { summary, totalInvested } = this.calculateProjectSummary(project);
      return { ...project, transactions: undefined, summary, totalInvested };
    });
    return { message: 'Projects fetched', count: data.length, data };
  }

  async findAll() {
    const projects = await this.projectRepo.find({
      relations: { transactions: true },
      order: { createdAt: 'DESC' },
    });

    // প্রতিটা project এর summary calculate করো
    const data = projects.map((p) => this.calculateProjectSummary(p));
    return { message: 'Projects fetched', count: projects.length, data };
  }

  // একটা project দেখো
  async findOne(id: number) {
    const project = await this.projectRepo.findOne({
      where: { id },
      relations: { transactions: true },
    });
    if (!project)
      throw new NotFoundException(`Project with id ${id} not found`);
    return {
      message: 'Project fetched',
      data: this.calculateProjectSummary(project),
    };
  }

  // Project বানাও
  async create(dto: CreateProjectDto) {
    const project = this.projectRepo.create(dto);
    await this.projectRepo.save(project);
    const users = await this.usersService.findRecipients();
    await this.notificationsService.notifyMany(
      users.map((u) => u.id),
      `নতুন প্রকল্প যুক্ত হয়েছে: ${project.name}`,
    );
    return { message: 'Project created', data: project };
  }

  // Project update করো
  async update(id: number, dto: UpdateProjectDto) {
    await this.findOne(id);
    await this.projectRepo.update(id, dto);
    return this.findOne(id);
  }

  // Project delete করো
  async remove(id: number) {
    const projectData = await this.findOne(id);
    const project = projectData.data;

    // Find all transactions to get unique months/years
    const txs = project.transactions || [];

    for (const tx of txs) {
      if (tx.capturedInMonth && tx.capturedInYear) {
        if (
          this.sheetsService.isMonthLocked(
            tx.capturedInMonth,
            tx.capturedInYear,
          )
        ) {
          throw new BadRequestException(
            'Cannot delete a project with transactions in a locked month.',
          );
        }
      }
    }

    const uniquePeriods = Array.from(
      new Set(txs.map((t) => `${t.capturedInMonth}-${t.capturedInYear}`)),
    )
      .map((p) => {
        const [month, year] = p.split('-').map(Number);
        return { month, year };
      })
      .filter((p) => !isNaN(p.month) && !isNaN(p.year));

    await this.transactionRepo.delete({ projectId: id });
    await this.projectRepo.delete(id);

    // ✅ Recalculate sheets for these periods
    for (const period of uniquePeriods) {
      await this.sheetsService.recalculateSheetCascade(
        period.month,
        period.year,
      );
    }

    return { message: 'Project deleted', id };
  }

  // Transaction add করো
  async addTransaction(projectId: number, dto: CreateTransactionDto) {
    const projectData = await this.findOne(projectId);
    const project = projectData.data;

    const txDate = new Date(dto.date);
    const targetMonth = txDate.getMonth() + 1;
    const targetYear = txDate.getFullYear();

    if (this.sheetsService.isMonthLocked(targetMonth, targetYear)) {
      throw new BadRequestException(
        'Cannot add a project transaction to a locked month.',
      );
    }

    const capture = this.getCaptureMonthAndYear(targetMonth, targetYear);

    const transaction = this.transactionRepo.create({
      projectId,
      type: dto.type,
      amount: dto.amount,
      description: dto.description,
      date: txDate,
      capturedInMonth: capture.month,
      capturedInYear: capture.year,
    });
    if (dto.type === TransactionType.PROFIT) {
      const users = await this.usersService.findRecipients();
      await this.notificationsService.notifyMany(
        users.map((u) => u.id),
        `${project.name} প্রকল্পে নতুন লাভ যুক্ত হয়েছে।`,
      );
    }
    await this.transactionRepo.save(transaction);

    // totalInvested update করো
    if (dto.type === TransactionType.EXPENSE) {
      await this.projectRepo.update(projectId, {
        totalInvested: Number(project.totalInvested) + dto.amount,
      });
    }

    // ✅ ডাইনামিক শিট রিক্যালকুলেট
    if (transaction.capturedInMonth && transaction.capturedInYear) {
      await this.sheetsService.recalculateSheetCascade(
        transaction.capturedInMonth,
        transaction.capturedInYear,
      );
    }

    return { message: 'Transaction added', data: transaction };
  }

  // Project summary calculate করো
  private calculateProjectSummary(project: Project) {
    const transactions = project.transactions || [];

    const totalExpense = transactions
      .filter((t) => t.type === TransactionType.EXPENSE)
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const totalProfit = transactions
      .filter((t) => t.type === TransactionType.PROFIT)
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const capitalReturn = transactions
      .filter((t) => t.type === TransactionType.CAPITAL_RETURN)
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const totalReceived = totalProfit + capitalReturn;
    // ✅ openingInvested যোগ করো
    const stillOutside =
      Number(project.openingInvested) + totalExpense - capitalReturn;

    return {
      ...project,
      totalInvested: Number(project.openingInvested || 0) + totalExpense,
      summary: {
        openingInvested: Number(project.openingInvested || 0),
        newExpense: totalExpense,
        totalExpense,
        totalProfit,
        capitalReturn,
        totalReceived,
        stillOutside: stillOutside > 0 ? stillOutside : 0,
      },
    };
  }

  getTransactionsByMonth(month: number, year: number) {
    return this.transactionRepo.find({
      where: { capturedInMonth: month, capturedInYear: year },
      relations: { project: true },
    });
  }
}
