import {
  byMember,
  dueStart,
  indexCoverage,
  periodKey,
} from '../payments/coverage';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from './entities/user.entity';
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
      .addSelect('member.password')
      .where('member.email = :email', { email: cleanEmail })
      .getOne();
  }

  async findById(id: number): Promise<User | null> {
    return this.userRepo.findOne({ where: { id } });
  }

  findRecipients() {
    return this.userRepo.find({ select: { id: true, monthlyAmount: true } });
  }

  findSheetMembers() {
    return this.userRepo.find({
      where: { isApproved: true },
      select: {
        id: true,
        name: true,
        role: true,
        monthlyAmount: true,
        createdAt: true,
      },
      order: { createdAt: 'DESC' },
    });
  }

  findDirectory(view: 'directory' | 'shares') {
    return this.userRepo.find({
      where: { isApproved: true },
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

  async findAll(duesOnly = false) {
    const [users, payments, openings, settings] = await Promise.all([
      this.userRepo.find({
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          monthlyAmount: true,
          nid: true,
          photoUrl: true,
          isVerified: true,
          isApproved: true,
          createdAt: true,
        },
        order: { createdAt: 'DESC' },
      }),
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

    const results = users.map((user) => {
      if (!user.isApproved || !user.isVerified)
        return { ...user, dueAmount: 0 };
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
      return { ...user, dueAmount: unpaid * Number(user.monthlyAmount || 0) };
    });
    if (!duesOnly) return results;
    return results
      .filter((user) => user.isApproved && user.dueAmount > 0)
      .map(({ id, name, isApproved, dueAmount }) => ({
        id,
        name,
        isApproved,
        dueAmount,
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
    await this.userRepo.update(userId, {
      password: hashedPassword,
      otp: null,
      otpExpiry: null,
    });
  }

  async update(userId: number, data: Partial<User>) {
    await this.userRepo.update(userId, data);
    return this.findById(userId);
  }

  async remove(userId: number) {
    await this.userRepo.delete(userId);
    return { message: 'User deleted' };
  }

  // payment due reminder এর জন্য
  async findUnpaidMembers(paidUserIds: number[]) {
    const query = this.userRepo
      .createQueryBuilder('user')
      .where('user.isVerified = :verified', { verified: true });

    if (paidUserIds.length > 0) {
      query.andWhere('user.id NOT IN (:...ids)', { ids: paidUserIds });
    }

    return query.getMany();
  }
}
