import { HealthController } from './health.controller';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { PaymentsModule } from './payments/payments.module';
import { ProjectsModule } from './projects/projects.module';
import { SalariesModule } from './salaries/salaries.module';
import { SheetsModule } from './sheets/sheets.module';

import { AuditEntry } from './audit/audit-entry.entity';
import { AuditController } from './audit/audit.controller';
import { AuditInterceptor } from './audit/audit.interceptor';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtGuard } from './auth/jwt.guard';
import { SettingsModule } from './settings/settings.module';
import { ExpensesModule } from './expenses/expenses.module';
import { NotificationsModule } from './notifications/notifications.module';
import { NoticesModule } from './notices/notices.module';
import { FinesModule } from './fines/fines.module';
import { ReportsModule } from './reports/reports.module';
import { ElectionsModule } from './elections/elections.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get('DB_USERNAME'),
        password: configService.get('DB_PASSWORD'),
        database: configService.get('DB_NAME'),
        ssl:
          configService.get('DB_HOST') === 'localhost' ||
          configService.get('DB_HOST') === '127.0.0.1'
            ? false
            : { rejectUnauthorized: false },
        autoLoadEntities: true,
        synchronize: configService.get('DB_SYNCHRONIZE') !== 'false',
        poolSize: Number(configService.get('DB_POOL_SIZE')) || 5,
        extra: { idleTimeoutMillis: 30000 },
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([AuditEntry]),
    ScheduleModule.forRoot(), // ✅ Cron Job এর জন্য
    AuthModule,
    UsersModule,
    PaymentsModule,
    ProjectsModule,
    SalariesModule,
    SheetsModule,

    SettingsModule,
    ExpensesModule,
    NotificationsModule,
    NoticesModule,
    FinesModule,
    ReportsModule,
    ElectionsModule,
  ],
  controllers: [HealthController, AuditController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    {
      provide: APP_GUARD,
      useClass: JwtGuard,
    },
  ],
})
export class AppModule {}
