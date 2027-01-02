import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsInt,
  Max,
  Matches,
  IsOptional,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateExpenseDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  title: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Max(99999999.99)
  @IsPositive()
  @Type(() => Number)
  amount: number;

  @IsInt()
  @IsPositive()
  headId: number;

  @IsString()
  @IsOptional()
  description?: string;

  @IsDateString({ strict: true })
  date: string;
}
