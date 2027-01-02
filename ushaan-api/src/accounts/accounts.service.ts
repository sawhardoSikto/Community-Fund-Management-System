import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { AccountHead, HeadType } from './account-head.entity';

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(AccountHead) private heads: Repository<AccountHead>,
  ) {}

  list() {
    return this.heads.find({
      where: { archived: false },
      order: { id: 'ASC' },
    });
  }

  async create(type: HeadType, rawName: string) {
    const name = rawName.trim().replace(/\s+/g, ' ').normalize();
    const normalizedName = name.toLowerCase();
    try {
      // Re-adding the same name restores the original identity and history.
      const restored = await this.heads.update(
        { type, normalizedName, archived: true },
        { archived: false },
      );
      if (restored.affected)
        return this.heads.findOneByOrFail({ type, normalizedName });
      const { id } = await this.heads.save({ type, name, normalizedName });
      return { id, type, name };
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new ConflictException('এই নামে একটি খাত ইতিমধ্যে আছে।');
      }
      throw error;
    }
  }

  async remove(id: number) {
    // Historical bills, expenses and receipts keep their references.
    const { affected } = await this.heads.update(
      { id, archived: false },
      { archived: true },
    );
    if (!affected) throw new NotFoundException('খাতটি পাওয়া যায়নি।');
    return { id };
  }

  async requireHead(id: number, type: HeadType) {
    const head = await this.heads.findOneBy({ id, type, archived: false });
    if (!head) throw new BadRequestException('সঠিক হিসাবের খাত নির্বাচন করুন।');
    return head;
  }
}
