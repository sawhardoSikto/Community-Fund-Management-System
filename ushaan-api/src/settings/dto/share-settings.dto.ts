import { IsInt, IsPositive, Max } from 'class-validator';

export class ShareSettingsDto {
  @IsInt()
  @IsPositive()
  @Max(99999999)
  sharePrice: number;
}
