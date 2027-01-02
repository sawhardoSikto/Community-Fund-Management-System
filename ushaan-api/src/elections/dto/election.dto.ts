import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class ElectionPositionDto {
  @IsString()
  @Matches(/\S/, { message: 'পদের নাম লিখুন।' })
  @MaxLength(80)
  name: string;
}

class PositionDto extends ElectionPositionDto {
  @IsArray()
  @ArrayNotEmpty({ message: 'প্রতি পদে অন্তত একজন প্রার্থী বাছাই করুন।' })
  @ArrayUnique({ message: 'একই পদে একই প্রার্থী দুবার দেওয়া যাবে না।' })
  @IsInt({ each: true })
  @IsPositive({ each: true })
  candidateIds: number[];
}

export class ElectionDto {
  @IsString()
  @Matches(/\S/, { message: 'নির্বাচনের নাম লিখুন।' })
  @MaxLength(150)
  title: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => PositionDto)
  positions: PositionDto[];
}

export class OpenElectionDto {
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/(Z|[+-]\d{2}:\d{2})$/)
  endsAt?: string;
}

class ChoiceDto {
  @IsString()
  @MaxLength(80)
  position: string;

  // Only an explicit null counts as an abstention.
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @IsPositive()
  candidateId: number | null;
}

export class VoteDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ChoiceDto)
  choices: ChoiceDto[];
}
