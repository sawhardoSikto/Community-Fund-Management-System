import { ShareSettings } from './entities/share-settings.entity';
import {
  INITIAL_SHARE_PRICE,
  SUPER_ADMIN,
  User,
} from '../users/entities/user.entity';
import { chargeHistoryUpdate, monthlyCharge } from '../users/subscriptions';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Not, Repository } from 'typeorm';
import { Settings } from './entities/settings.entity';
import { OpeningBalanceDto } from './dto/opening-balance.dto';

@Injectable()
export class SettingsService implements OnModuleInit {
  constructor(
    @InjectRepository(Settings)
    private settingsRepo: Repository<Settings>,
  ) {}

  async onModuleInit() {
    await this.settingsRepo.manager.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(ShareSettings)
        .values({ id: 1, sharePrice: INITIAL_SHARE_PRICE })
        .orIgnore()
        .execute();
      // Also handles installations which let TypeORM add columns at startup.
      await manager.query(
        'UPDATE "user" SET "shareCount" = CASE WHEN role = $1 THEN 0 ELSE GREATEST(1, "monthlyAmount" / $2) END WHERE "shareCount" IS NULL',
        [SUPER_ADMIN, INITIAL_SHARE_PRICE],
      );
    });
  }

  async getShareSettings() {
    const { sharePrice } = await this.settingsRepo.manager.findOneByOrFail(
      ShareSettings,
      { id: 1 },
    );
    return { sharePrice };
  }

  // Registration and individual edits must use the same price as a concurrent
  // fund-wide change. Always acquire the price lock before updating users.
  async lockedSharePrice(manager: EntityManager, write = false) {
    const settings = await manager.findOneOrFail(ShareSettings, {
      where: { id: 1 },
      lock: { mode: write ? 'pessimistic_write' : 'pessimistic_read' },
    });
    return settings.sharePrice;
  }

  async setSharePrice(sharePrice: number) {
    return this.settingsRepo.manager.transaction(async (manager) => {
      const previous = await this.lockedSharePrice(manager, true);
      if (previous !== sharePrice) {
        const largest = await manager.maximum(User, 'shareCount', {
          role: Not(SUPER_ADMIN),
        });
        monthlyCharge(largest ?? 1, sharePrice);
        await manager.update(ShareSettings, 1, { sharePrice });
        await manager
          .createQueryBuilder()
          .update(User)
          .set({
            monthlyAmount: () => '"shareCount" * :price',
            chargeHistory: chargeHistoryUpdate(),
          })
          .where('role <> :operator', {
            operator: SUPER_ADMIN,
            price: sharePrice,
          })
          .execute();
      }
      return { sharePrice };
    });
  }

  // Opening balance set করো
  async setOpeningBalance(dto: OpeningBalanceDto, adminId: number) {
    const settings = await this.settingsRepo.find({
      order: { id: 'DESC' },
      take: 1,
    });

    const latest = settings[0];

    if (latest) {
      await this.settingsRepo.update(latest.id, {
        ...dto,
        setBy: adminId,
      });
    } else {
      const newSettings = this.settingsRepo.create({
        ...dto,
        setBy: adminId,
      });

      await this.settingsRepo.save(newSettings);
    }
    return {
      message: 'Opening balance set successfully',
      data: await this.getSettings(),
    };
  }
  // Settings দেখো
  async getSettings(manager = this.settingsRepo.manager) {
    const settings = await manager.find(Settings, {
      order: { id: 'DESC' },
      take: 1,
    });

    const latest = settings[0];

    if (!latest) {
      return {
        openingCashInHand: 0,
        openingTotalInvested: 0,
        openingTotalProfit: 0,
        openingMonth: 1,
        openingYear: new Date().getFullYear(),
      };
    }

    return latest;
  }
  async resetSettings() {
    await this.settingsRepo.query('DELETE FROM settings');
  }
}
