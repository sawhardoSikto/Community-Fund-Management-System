import { UpdateUserDto } from './dto/update-user.dto';
import { SUPER_ADMIN, type User } from './entities/user.entity';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import {
  Controller,
  NotFoundException,
  Get,
  Query,
  Patch,
  Delete,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FileInterceptor } from '@nestjs/platform-express';
import { multerConfig } from '../common/multer.config';

@Controller('users')
@UseGuards(RolesGuard)
export class UsersController {
  constructor(private usersService: UsersService) {}

  // ✅ Profile update endpoint for own profile (any authenticated user)
  @Patch('profile')
  @UseInterceptors(FileInterceptor('photo', multerConfig))
  async updateProfile(
    @Request() req: AuthenticatedRequest,
    @Body() body: Partial<User>,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const userId = req.user.id;

    const updateData: Partial<User> = {};
    if (body.name !== undefined) updateData.name = body.name;
    if (body.phone !== undefined) updateData.phone = body.phone;
    if (body.nid !== undefined) updateData.nid = body.nid;

    if (file) {
      updateData.photoUrl = `/uploads/${file.filename}`;
    }

    const updatedUser = await this.usersService.update(userId, updateData);
    if (!updatedUser) throw new NotFoundException('User not found');

    return {
      message: 'Profile updated successfully',
      data: { name: updatedUser.name, photoUrl: updatedUser.photoUrl },
    };
  }

  // Admin & Members — সব users দেখো
  @Get()
  @Roles('admin', 'accountant', 'general_secretary', 'member')
  findAll(@Request() req: AuthenticatedRequest, @Query('view') view?: string) {
    if (view === 'directory' || view === 'shares')
      return this.usersService.findDirectory(view);
    return this.usersService.findAll(
      view === 'dues',
      req.user.role === SUPER_ADMIN,
    );
  }

  // Admin — একজন user দেখো
  @Get(':id')
  @Roles('admin')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    const member = await this.usersService.findFundMember(id);
    if (!member) throw new NotFoundException('User not found');
    return member;
  }

  // Admin — user update করো
  @Patch(':id')
  @Roles('admin')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateUserDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.usersService.manageUser(id, body, req.user);
  }

  // Admin — user delete করো
  @Delete(':id')
  @Roles('admin')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.usersService.remove(id, req.user);
  }
}
