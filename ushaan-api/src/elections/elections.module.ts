import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Election,
  ElectionPosition,
  ElectionVoter,
} from './entities/election.entity';
import { ElectionsController } from './elections.controller';
import { ElectionsService } from './elections.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Election, ElectionPosition, ElectionVoter]),
  ],
  controllers: [ElectionsController],
  providers: [ElectionsService],
})
export class ElectionsModule {}
