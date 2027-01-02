import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { IncomeBillDto } from './dto/income-bill.dto';
import { FinesService } from './fines.service';

@Controller('income-bills')
@UseGuards(RolesGuard)
@Roles('admin', 'accountant')
export class IncomeBillsController {
  constructor(private readonly bills: FinesService) {}

  @Post()
  create(@Body() dto: IncomeBillDto) {
    return this.bills.createBill(dto);
  }

  @Get()
  @Roles('admin', 'accountant', 'general_secretary')
  list() {
    return this.bills.listBills();
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.bills.remove(id);
  }
}
