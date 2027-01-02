import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Min,
  Max,
  IsEnum,
  IsOptional,
  IsPositive,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMethod } from '../entities/payment.entity';

export class CreatePaymentDto {
  @IsInt()
  @Min(1)
  @Max(12)
  @Type(() => Number)
  month: number;

  @IsInt()
  @IsPositive()
  @Type(() => Number)
  year: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  expectedAmount?: number;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod; // ✅ bkash/nagad/cash/card/other

  @IsString()
  @IsOptional()
  transactionNumber?: string; // ✅ number বা ID (cash হলে লাগবে না)

  @IsString()
  @IsOptional()
  note?: string;

  @IsIn(['monthly', 'fine'])
  @IsOptional()
  type?: 'monthly' | 'fine';

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @IsPositive({ each: true })
  fineIds?: number[];
}
