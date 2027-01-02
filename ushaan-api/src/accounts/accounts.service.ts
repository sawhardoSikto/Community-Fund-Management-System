import {
  BadRequestException,
  ConflictException,
  Injectable,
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
    return this.heads.find({ order: { id: 'ASC' } });
  }

  async create(type: HeadType, rawName: string) {
    const name = rawName.trim().replace(/\s+/g, ' ').normalize();
    const normalizedName = name.toLowerCase();
    try {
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

  async requireHead(id: number, type: HeadType) {
    const head = await this.heads.findOneBy({ id, type });
    if (!head) throw new BadRequestException('সঠিক হিসাবের খাত নির্বাচন করুন।');
    return head;
  }
}
