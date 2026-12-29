import {
  Controller,
  Query,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';

@Controller('projects')
@UseGuards(RolesGuard)
export class ProjectsController {
  constructor(private projectsService: ProjectsService) {}

  // ✅ সবাই দেখতে পারবে
  @Get()
  findAll(@Query('view') view?: string) {
    return view === 'summary'
      ? this.projectsService.findSummaries()
      : this.projectsService.findAll();
  }

  // ✅ সবাই দেখতে পারবে
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.projectsService.findOne(id);
  }

  // ✅ শুধু accountant/admin
  @Post()
  @Roles('accountant', 'admin')
  create(@Body() dto: CreateProjectDto) {
    return this.projectsService.create(dto);
  }

  // ✅ শুধু accountant/admin
  @Patch(':id')
  @Roles('accountant', 'admin')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProjectDto) {
    return this.projectsService.update(id, dto);
  }

  // ✅ শুধু accountant/admin
  @Delete(':id')
  @Roles('accountant', 'admin')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.projectsService.remove(id);
  }

  // ✅ Transaction add করো
  @Post(':id/transactions')
  @Roles('accountant', 'admin')
  addTransaction(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateTransactionDto,
  ) {
    return this.projectsService.addTransaction(id, dto);
  }
}
