import type { AuthenticatedRequest } from '../auth/authenticated-request';
import {
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SUPER_ADMIN } from '../users/entities/user.entity';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(RolesGuard)
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Get('my')
  @Header('Cache-Control', 'private, no-store')
  getMyNotifications(@Request() req: AuthenticatedRequest) {
    return this.notificationsService.getMyNotifications(req.user.id);
  }

  @Patch(':id/read')
  markAsRead(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.notificationsService.markAsRead(req.user.id, id);
  }

  @Patch('read-all')
  markAllAsRead(@Request() req: AuthenticatedRequest) {
    return this.notificationsService.markAllAsRead(req.user.id);
  }

  @Get('all')
  @Roles(SUPER_ADMIN)
  @Header('Cache-Control', 'private, no-store')
  listAll(
    @Query('before', new ParseIntPipe({ optional: true })) before?: number,
  ) {
    return this.notificationsService.listAll(before);
  }

  @Delete('all/:id')
  @Roles(SUPER_ADMIN)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.notificationsService.remove(id);
  }

  @Delete('all')
  @Roles(SUPER_ADMIN)
  clearAll(@Query('throughId', ParseIntPipe) throughId: number) {
    return this.notificationsService.clearThrough(throughId);
  }
}
