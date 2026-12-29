import { Controller, Get, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SUPER_ADMIN } from '../users/entities/user.entity';
import { AuditEntry } from './audit-entry.entity';

@Controller('audit')
@UseGuards(RolesGuard)
@Roles(SUPER_ADMIN)
export class AuditController {
  constructor(
    @InjectRepository(AuditEntry)
    private readonly entries: Repository<AuditEntry>,
  ) {}

  @Get()
  recent() {
    return this.entries.find({ order: { id: 'DESC' }, take: 100 });
  }
}
