import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SUPER_ADMIN } from '../users/entities/user.entity';
import {
  ElectionDto,
  ElectionPositionDto,
  OpenElectionDto,
  VoteDto,
} from './dto/election.dto';
import { ElectionsService } from './elections.service';

@Controller('elections')
@UseGuards(RolesGuard)
export class ElectionsController {
  constructor(private readonly elections: ElectionsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Request() req: AuthenticatedRequest) {
    return this.elections.list(req.user);
  }

  @Get('active')
  @Header('Cache-Control', 'private, no-store')
  active(@Request() req: AuthenticatedRequest) {
    return this.elections.active(req.user);
  }

  @Get('candidates')
  @Roles(SUPER_ADMIN)
  @Header('Cache-Control', 'private, no-store')
  candidates() {
    return this.elections.candidates();
  }

  @Get('positions')
  @Roles(SUPER_ADMIN)
  @Header('Cache-Control', 'private, no-store')
  positions() {
    return this.elections.positions();
  }

  @Post('positions')
  @Roles(SUPER_ADMIN)
  createPosition(@Body() dto: ElectionPositionDto) {
    return this.elections.createPosition(dto.name);
  }

  @Post()
  @Roles(SUPER_ADMIN)
  create(@Body() dto: ElectionDto) {
    return this.elections.saveDraft(dto);
  }

  @Patch(':id')
  @Roles(SUPER_ADMIN)
  edit(@Param('id', ParseIntPipe) id: number, @Body() dto: ElectionDto) {
    return this.elections.saveDraft(dto, id);
  }

  @Delete(':id')
  @Roles(SUPER_ADMIN)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Query('status') status?: string,
  ) {
    return this.elections.remove(id, status);
  }

  @Delete(':id/notifications')
  @Roles(SUPER_ADMIN)
  removeNotifications(@Param('id', ParseIntPipe) id: number) {
    return this.elections.removeNotifications(id);
  }

  @Post(':id/open')
  @Roles(SUPER_ADMIN)
  open(@Param('id', ParseIntPipe) id: number, @Body() dto: OpenElectionDto) {
    return this.elections.open(id, dto);
  }

  @Post(':id/close')
  @Roles(SUPER_ADMIN)
  close(@Param('id', ParseIntPipe) id: number) {
    return this.elections.close(id);
  }

  // No staff role metadata: even an officeholder's vote bypasses the audit log.
  @Post(':id/vote')
  @Header('Cache-Control', 'private, no-store')
  vote(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VoteDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.elections.vote(id, dto, req.user);
  }
}
