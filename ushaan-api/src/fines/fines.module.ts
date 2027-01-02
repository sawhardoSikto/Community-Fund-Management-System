import { AccountsModule } from '../accounts/accounts.module';
import { SettingsModule } from '../settings/settings.module';
import { IncomeBillsController } from './income-bills.controller';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Fine } from './entities/fine.entity';
import { UsersModule } from '../users/users.module';
import { FinesController } from './fines.controller';
import { FinesService } from './fines.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Fine]),
    UsersModule,
    AccountsModule,
    SettingsModule,
  ],
  controllers: [FinesController, IncomeBillsController],
  providers: [FinesService],
  exports: [FinesService, TypeOrmModule],
})
export class FinesModule {}
