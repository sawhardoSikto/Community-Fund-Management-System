import {
  Equals,
  IsBoolean,
  IsIn,
  IsInt,
  IsPositive,
  Max,
  IsNotEmpty,
  IsString,
  ValidateIf,
} from 'class-validator';
import { FUND_ROLES } from '../entities/user.entity';

// Neither public registration nor account management can grant platform access.
export class UpdateUserDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  phone?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(FUND_ROLES)
  role?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @IsPositive()
  @Max(99999999)
  shareCount?: number;

  @ValidateIf((_, value) => value !== undefined)
  @Equals(true)
  isApproved?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isSuspended?: boolean;
}
