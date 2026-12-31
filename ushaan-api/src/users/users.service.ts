import {
  byMember,
  dueStart,
  indexCoverage,
  periodKey,
} from '../payments/coverage';
import type { SessionUser } from '../auth/authenticated-request';
import { UpdateUserDto } from './dto/update-user.dto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { FUND_ROLES, SUPER_ADMIN, User } from './entities/user.entity';
import { Fine, FineStatus } from '../fines/entities/fine.entity';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { MemberOpeningBalance } from '../payments/entities/member-opening-balance.entity';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @InjectRepository(Payment)
    private paymentRepo: Repository<Payment>,
    @InjectRepository(MemberOpeningBalance)
    private openingBalanceRepo: Repository<MemberOpeningBalance>,
    private settingsService: SettingsService,
  ) {}

  async findByEmail(email: string): Promise<User | null> {
    const cleanEmail = email ? email.trim().toLowerCase() : '';
    return this.userRepo
      .createQueryBuilder('member')
      .addSelect([
        'member.password',
        'member.nid',
        'member.isSuspended',
        'member.sessionVersion',
      ])
      .where('member.email = :email', { email: cleanEmail })
      .getOne();
  }

  findSessionUser(id: number, sessionVersion: number) {
    return this.userRepo.findOne({
      where: { id, isApproved: true, isSuspended: false, sessionVersion },
      select: { id: true, role: true, email: true, photoUrl: true },
    });
  }

  findProfile(id: number) {
    return this.userRepo
      .createQueryBuilder('member')
      .addSelect('member.nid')
      .where('member.id = :id', { id })
      .getOne();
  }

  findFundMember(id: number): Promise<User | null> {
    return this.userRepo.findOne({ where: { id, role: In(FUND_ROLES) } });
  }

  findRecipients() {
    return this.userRepo.find({
      where: { role: In(FUND_ROLES) },
      select: { id: true, monthlyAmount: true },
    });
  }

  findSheetMembers() {
    return this.membersWithPendingFines('approved');
  }

  findDirectory(view: 'directory' | 'shares') {
    return this.userRepo.find({
      where: { isApproved: true, role: In(FUND_ROLES) },
      select:
        view === 'shares'
          ? { isApproved: true, monthlyAmount: true }
          : {
              id: true,
              name: true,
              email: true,
              phone: true,
              role: true,
              monthlyAmount: true,
              isApproved: true,
              isVerified: true,
              photoUrl: true,
            },
      order: { createdAt: 'DESC' },
    });
  }

  private async membersWithPendingFines(
    scope: 'approved' | 'all',
    includeAccess = false,
  ) {
    const query = this.userRepo
      .createQueryBuilder('member')
      .select([
        'member.id',
        'member.name',
        'member.role',
        'member.monthlyAmount',
        'member.isApproved',
        'member.createdAt',
      ])
      .where('member.role IN (:...roles)', { roles: FUND_ROLES });
    if (scope === 'approved') {
      query.andWhere('member.isApproved = true');
    } else {
      query.addSelect([
        'member.email',
        'member.phone',
        'member.photoUrl',
        'member.isVerified',
      ]);
      if (includeAccess) query.addSelect('member.isSuspended');
    }
    const { entities, raw } = await query
      .leftJoin(
        Fine,
        'fine',
        'fine.userId = member.id AND fine.status = :status',
        {
          status: FineStatus.PENDING,
        },
      )
      .addSelect('COALESCE(SUM(fine.amount), 0)', 'fineDueAmount')
      .groupBy('member.id')
      .orderBy('member.createdAt', 'DESC')
      .getRawAndEntities<{ fineDueAmount: string }>();
    // GROUP BY member.id gives one aggregate row per member.
    return entities.map((member, index) => ({
      ...member,
      fineDueAmount: Number(raw[index].fineDueAmount),
    }));
  }

  async findAll(duesOnly = false, includeAccess = false) {
    const [members, payments, openings, settings] = await Promise.all([
      this.membersWithPendingFines(
        duesOnly ? 'approved' : 'all',
        includeAccess,
      ),
      this.paymentRepo.find({
        where: { status: In([PaymentStatus.APPROVED, PaymentStatus.PENDING]) },
        select: {
          userId: true,
          month: true,
          year: true,
          type: true,
          status: true,
          coveredMonths: true,
        },
      }),
      this.openingBalanceRepo.find({
        select: { userId: true, upToMonth: true, upToYear: true },
      }),
      this.settingsService.getSettings(),
    ]);
    const paymentsByUser = byMember(payments);
    const openingsByUser = byMember(openings);
    const now = new Date();
    const end = periodKey(now.getMonth() + 1, now.getFullYear());

    const results = members.map((user) => {
      if (!user.isApproved)
        return { ...user, monthlyDueAmount: 0, fineDueAmount: 0, dueAmount: 0 };
      const start = dueStart(
        user.createdAt,
        openingsByUser.get(user.id)?.[0],
        settings,
      );
      const covered = indexCoverage(paymentsByUser.get(user.id) ?? []);
      let unpaid = 0;
      for (let key = periodKey(start.month, start.year); key <= end; key++) {
        if (!covered.has(key)) unpaid++;
      }
      const monthlyDueAmount = unpaid * Number(user.monthlyAmount || 0);
      return {
        ...user,
        monthlyDueAmount,
        dueAmount: Number((monthlyDueAmount + user.fineDueAmount).toFixed(2)),
      };
    });
    if (!duesOnly) return results;
    return results
      .filter((user) => user.isApproved && user.dueAmount > 0)
      .map((user) => ({
        id: user.id,
        name: user.name,
        isApproved: user.isApproved,
        monthlyDueAmount: user.monthlyDueAmount,
        fineDueAmount: user.fineDueAmount,
        dueAmount: user.dueAmount,
      }));
  }

  async countUsers(): Promise<number> {
    return this.userRepo.count();
  }

  async create(data: Partial<User>): Promise<User> {
    const user = this.userRepo.create(data);
    return this.userRepo.save(user);
  }

  async saveOtp(userId: number, otp: string, expiry: Date) {
    await this.userRepo.update(userId, { otp, otpExpiry: expiry });
  }

  async verifyUser(userId: number) {
    await this.userRepo.update(userId, {
      isVerified: true,
      otp: null,
      otpExpiry: null,
    });
  }

  async resetPassword(userId: number, hashedPassword: string) {
    const result = await this.userRepo.update(
      { id: userId, role: Not(SUPER_ADMIN) },
      {
        password: hashedPassword,
        sessionVersion: () => '"sessionVersion" + 1',
        otp: null,
        otpExpiry: null,
      },
    );
    if (!result.affected) throw new ForbiddenException();
  }

  async update(userId: number, data: Partial<User>) {
    await this.userRepo.update(userId, data);
    return this.findProfile(userId);
  }

  async manageUser(id: number, changes: UpdateUserDto, actor: SessionUser) {
    if (!Object.keys(changes).length) throw new BadRequestException();
    if (changes.isSuspended !== undefined && actor.role !== SUPER_ADMIN) {
      throw new ForbiddenException();
    }
    if (actor.id === id && changes.role && changes.role !== actor.role) {
      throw new ForbiddenException('নিজের অনুমতি পরিবর্তন করা যাবে না।');
    }
    // Apply the role restriction in the write itself, even during a promotion.
    const result = await this.userRepo.update(
      { id, role: Not(SUPER_ADMIN) },
      {
        ...changes,
        ...(changes.isSuspended || (changes.role && actor.id !== id)
          ? { sessionVersion: () => '"sessionVersion" + 1' }
          : {}),
      },
    );
    if (!result.affected) throw new ForbiddenException();
    return this.findFundMember(id);
  }

  async remove(userId: number, actor: SessionUser) {
    if (actor.id === userId) throw new ForbiddenException();
    const result = await this.userRepo.delete({
      id: userId,
      role: Not(SUPER_ADMIN),
    });
    if (!result.affected) throw new ForbiddenException();
    return { message: 'User deleted' };
  }

  // payment due reminder এর জন্য
  async findUnpaidMembers(paidUserIds: number[]) {
    const query = this.userRepo
      .createQueryBuilder('user')
      .where('user.isVerified = :verified', { verified: true })
      .andWhere('user.role IN (:...roles)', { roles: FUND_ROLES });

    if (paidUserIds.length > 0) {
      query.andWhere('user.id NOT IN (:...ids)', { ids: paidUserIds });
    }

    return query.getMany();
  }
}
