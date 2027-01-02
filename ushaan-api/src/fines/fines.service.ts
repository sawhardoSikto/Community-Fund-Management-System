import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountsService } from '../accounts/accounts.service';
import { HeadType } from '../accounts/account-head.entity';
import { byMember, periodKey, submittedBillIds } from '../payments/coverage';
import { MemberOpeningBalance } from '../payments/entities/member-opening-balance.entity';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { SettingsService } from '../settings/settings.service';
import { FUND_ROLES, User } from '../users/entities/user.entity';
import { memberBills } from './bill-register';
import { IncomeBillDto } from './dto/income-bill.dto';
import { In, Repository } from 'typeorm';
import { Fine, FineStatus } from './entities/fine.entity';
import { CreateFineDto } from './dto/create-fine.dto';
import { UsersService } from '../users/users.service';

@Injectable()
export class FinesService {
  constructor(
    @InjectRepository(Fine)
    private readonly fineRepo: Repository<Fine>,
    private readonly users: UsersService,
    private readonly accounts: AccountsService,
    private readonly settings: SettingsService,
  ) {}

  async createBill(dto: IncomeBillDto) {
    const user = await this.users.findBillingMember(dto.userId);
    if (!user) throw new NotFoundException('অনুমোদিত সদস্য পাওয়া যায়নি।');
    await this.accounts.requireHead(dto.headId, HeadType.INCOME);
    const { note, ...bill } = dto;
    return this.fineRepo.save(
      this.fineRepo.create({
        ...bill,
        reason: note?.trim() || '',
        status: FineStatus.PENDING,
      }),
    );
  }

  async listBills() {
    const manager = this.fineRepo.manager;
    const [members, settings, openings, payments, bills] = await Promise.all([
      manager.find(User, {
        where: { isApproved: true, role: In(FUND_ROLES) },
        select: {
          id: true,
          name: true,
          createdAt: true,
          chargeHistory: true,
          monthlyAmount: true,
        },
      }),
      this.settings.getSettings(),
      manager.find(MemberOpeningBalance, {
        select: { userId: true, upToMonth: true, upToYear: true },
      }),
      manager.find(Payment, {
        where: { status: In([PaymentStatus.PENDING, PaymentStatus.APPROVED]) },
        select: {
          userId: true,
          month: true,
          year: true,
          type: true,
          status: true,
          coveredMonths: true,
          amount: true,
          fineAmount: true,
          billItems: true,
          fineIds: true,
        },
      }),
      this.fineRepo.find({ relations: { head: true } }),
    ]);
    const now = new Date();
    const current = periodKey(now.getMonth() + 1, now.getFullYear());
    const receipts = byMember(payments);
    const charges = byMember(bills);
    const balances = byMember(openings);
    return members.flatMap((member) =>
      memberBills(
        member,
        balances.get(member.id)?.[0],
        settings,
        receipts.get(member.id) ?? [],
        charges.get(member.id) ?? [],
        current,
      ),
    );
  }

  async create(dto: CreateFineDto): Promise<Fine> {
    const user = await this.users.findFundMember(dto.userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const fine = this.fineRepo.create({
      userId: dto.userId,
      amount: dto.amount,
      reason: dto.reason,
      status: FineStatus.PENDING,
    });

    return this.fineRepo.save(fine);
  }

  async findAll(): Promise<Fine[]> {
    return this.fineRepo.find({
      relations: { user: true, head: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: number): Promise<Fine> {
    const fine = await this.fineRepo.findOne({
      where: { id },
      relations: { user: true, head: true },
    });
    if (!fine) {
      throw new NotFoundException('Fine not found');
    }
    return fine;
  }

  async findUserPending(userId: number): Promise<Fine[]> {
    return this.fineRepo.find({
      where: { userId, status: FineStatus.PENDING },
      relations: { head: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findUserAll(userId: number): Promise<Fine[]> {
    return this.fineRepo.find({
      where: { userId },
      relations: { head: true },
      order: { createdAt: 'DESC' },
    });
  }

  async remove(id: number): Promise<{ message: string }> {
    const bill = await this.findOne(id);
    return this.fineRepo.manager.transaction(async (manager) => {
      if (bill.headId) {
        // Serialize against both the member and the accountant submitting this bill.
        await this.users.findBillingMember(bill.userId, manager);
        const pending = await manager.find(Payment, {
          where: { userId: bill.userId, status: PaymentStatus.PENDING },
          select: { fineIds: true, status: true },
        });
        if (submittedBillIds(pending).has(id))
          throw new BadRequestException(
            'এই বিলের পেমেন্ট অনুমোদনের অপেক্ষায় আছে।',
          );
      }
      const { affected } = await manager.delete(Fine, {
        id,
        status: FineStatus.PENDING,
      });
      if (!affected)
        throw new BadRequestException('পরিশোধিত বিল মুছে ফেলা যাবে না।');
      return { message: 'Bill deleted successfully' };
    });
  }
}
