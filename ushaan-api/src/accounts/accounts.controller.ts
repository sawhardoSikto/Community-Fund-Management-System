import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { IsEnum, IsString, Matches, MaxLength } from 'class-validator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { HeadType } from './account-head.entity';
import { AccountsService } from './accounts.service';

class CreateHeadDto {
  @IsEnum(HeadType)
  type: HeadType;

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  name: string;
}

@Controller('account-heads')
@UseGuards(RolesGuard)
export class AccountsController {
  constructor(private accounts: AccountsService) {}

  @Get()
  @Roles('accountant', 'admin')
  list() {
    return this.accounts.list();
  }

  @Post()
  @Roles('accountant')
  create(@Body() dto: CreateHeadDto) {
    return this.accounts.create(dto.type, dto.name);
  }
}
