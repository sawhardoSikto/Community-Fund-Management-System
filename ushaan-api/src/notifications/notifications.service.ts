import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, LessThanOrEqual, Repository } from 'typeorm';
import {
  Notification,
  NotificationDelivery,
} from './entities/notification.entity';

const monthlyMessages = {
  reminder: 'মাসের পেমেন্ট এখনও জমা হয়নি। অনুগ্রহ করে দ্রুত জমা দিন।',
  sheet: 'মাসের শীট প্রকাশ করা হয়েছে।',
};

@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    @InjectRepository(Notification)
    private notificationRepo: Repository<Notification>,
  ) {}

  async onModuleInit() {
    // Import existing monthly deliveries once, before anyone can clear them.
    if (await this.notificationRepo.manager.exists(NotificationDelivery))
      return;
    await this.notificationRepo.query(
      `INSERT INTO notification_delivery ("userId", "eventKey")
       SELECT n."userId", m.kind || ':' || split_part(n.message, ' ', 1)
       FROM notification n
       JOIN (VALUES ('reminder', $1::text), ('sheet', $2::text)) m(kind, suffix)
         ON n.message = split_part(n.message, ' ', 1) || ' ' || m.suffix
       WHERE n.message ~ '^[0-9]{1,2}/[0-9]{4} '
       ON CONFLICT DO NOTHING`,
      [monthlyMessages.reminder, monthlyMessages.sheet],
    );
  }

  async create(userId: number, message: string) {
    const notification = this.notificationRepo.create({
      userId,
      message,
    });

    return this.notificationRepo.save(notification);
  }

  async notifyMany(userIds: number[], message: string) {
    if (!userIds.length) return;
    await this.notificationRepo.insert(
      userIds.map((userId) => ({ userId, message })),
    );
  }

  async notifyMonthly(
    userIds: number[],
    kind: keyof typeof monthlyMessages,
    month: number,
    year: number,
  ) {
    if (!userIds.length) return;
    const period = `${month}/${year}`;
    // Claim and deliver in one statement, including when two instances run the job.
    await this.notificationRepo.query(
      `WITH recipients AS (
         INSERT INTO notification_delivery ("userId", "eventKey")
         SELECT unnest($1::int[]), $2
         ON CONFLICT DO NOTHING RETURNING "userId"
       )
       INSERT INTO notification ("userId", message)
       SELECT "userId", $3 FROM recipients`,
      [userIds, kind + ':' + period, period + ' ' + monthlyMessages[kind]],
    );
  }

  async createIfNotExists(userId: number, message: string) {
    const existing = await this.notificationRepo.findOne({
      where: { userId, message },
    });

    if (existing) {
      return existing;
    }

    return this.create(userId, message);
  }

  async getMyNotifications(userId: number) {
    return this.notificationRepo.find({
      where: { userId },
      order: { id: 'DESC' },
    });
  }

  async listAll(before?: number) {
    const limit = 30;
    const items = await this.notificationRepo.find({
      where: before === undefined ? {} : { id: LessThan(before) },
      order: { id: 'DESC' },
      take: limit + 1,
    });
    const more = items.length > limit;
    return {
      items: items.slice(0, limit),
      next: more ? items[limit - 1].id : null,
    };
  }

  async remove(id: number) {
    const result = await this.notificationRepo.delete({ id });
    if (!result.affected)
      throw new NotFoundException('নোটিফিকেশন পাওয়া যায়নি।');
    return { id };
  }

  async clearThrough(throughId: number) {
    // Keep notifications sent after the super admin opened the confirmation.
    const result = await this.notificationRepo.delete({
      id: LessThanOrEqual(throughId),
    });
    return { deleted: result.affected };
  }

  async markAsRead(userId: number, id: number) {
    const result = await this.notificationRepo.update(
      { id, userId },
      { isRead: true },
    );
    if (!result.affected)
      throw new NotFoundException('নোটিফিকেশন পাওয়া যায়নি।');

    return {
      message: 'Notification marked as read',
    };
  }

  async markAllAsRead(userId: number) {
    await this.notificationRepo.update(
      { userId, isRead: false },
      { isRead: true },
    );

    return {
      message: 'All notifications marked as read',
    };
  }
}
