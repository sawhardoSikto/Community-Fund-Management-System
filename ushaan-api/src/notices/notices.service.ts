import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notice } from './entities/notice.entity';
import { CreateNoticeDto } from './dto/create-notice.dto';
import { UpdateNoticeDto } from './dto/update-notice.dto';

@Injectable()
export class NoticesService {
  constructor(
    @InjectRepository(Notice)
    private readonly noticeRepo: Repository<Notice>,
  ) {}

  async create(dto: CreateNoticeDto, authorId: number) {
    const notice = this.noticeRepo.create({
      ...dto,
      authorId,
    });
    await this.noticeRepo.save(notice);
    return { message: 'Notice created successfully', data: notice };
  }

  async findAll() {
    const notices = await this.noticeRepo.find({
      relations: { author: true },
      order: { createdAt: 'DESC' },
    });

    return { message: 'Notices fetched successfully', data: notices };
  }

  async findOne(id: number) {
    const notice = await this.noticeRepo.findOne({
      where: { id },
      relations: { author: true },
    });
    if (!notice) {
      throw new NotFoundException(`Notice with ID ${id} not found`);
    }
    return { message: 'Notice fetched successfully', data: notice };
  }

  async update(id: number, dto: UpdateNoticeDto) {
    const notice = await this.noticeRepo.preload({
      id,
      ...dto,
    });
    if (!notice) {
      throw new NotFoundException(`Notice with ID ${id} not found`);
    }
    await this.noticeRepo.save(notice);
    return { message: 'Notice updated successfully', data: notice };
  }

  async remove(id: number) {
    const notice = await this.findOne(id);
    await this.noticeRepo.remove(notice.data);
    return { message: 'Notice deleted successfully', id };
  }
}
