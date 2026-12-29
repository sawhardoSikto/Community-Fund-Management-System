import {
  Controller,
  Get,
  Header,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { IsPublic } from './auth/public.decorator';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DataSource) {}

  @IsPublic()
  @Get()
  @Header('Cache-Control', 'no-store')
  async health() {
    try {
      await this.db.query('SELECT 1');
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}
