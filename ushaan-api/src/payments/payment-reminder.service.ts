import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Payment, PaymentStatus } from './entities/payment.entity';
import { UsersService } from '../users/users.service';
import { NotificationsService } from 'src/notifications/notifications.service';

@Injectable()
export class PaymentReminderService {
  constructor(
    @InjectRepository(Payment)
    private paymentRepo: Repository<Payment>,
    private usersService: UsersService,
    private notificationsService: NotificationsService,
  ) {}

  @Cron('5 10 * * *')
  async sendMonthlyPaymentReminders() {
    const now = new Date();
    const currentDay = now.getDate();
    if (currentDay < 10) {
      return;
    }

    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    const [users, payments] = await Promise.all([
      this.usersService.findRecipients(),
      this.paymentRepo.find({
        select: { userId: true },
        where: {
          month: currentMonth,
          year: currentYear,
          status: In([PaymentStatus.APPROVED, PaymentStatus.PENDING]),
        },
      }),
    ]);
    const paid = new Set(payments.map((payment) => payment.userId));
    const recipients = users
      .filter((user) => user.monthlyAmount > 0 && !paid.has(user.id))
      .map((user) => user.id);
    const message = `${currentMonth}/${currentYear} মাসের পেমেন্ট এখনও জমা হয়নি। অনুগ্রহ করে দ্রুত জমা দিন।`;
    await this.notificationsService.notifyMany(recipients, message, true);
  }
}
