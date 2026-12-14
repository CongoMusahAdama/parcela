import { Type } from 'class-transformer';
import { IsOptional, IsString, IsUrl, MaxLength, ValidateNested } from 'class-validator';

class PushKeysDto {
  @IsString() @MaxLength(200)
  p256dh!: string;

  @IsString() @MaxLength(100)
  auth!: string;
}

export class PushSubscribeDto {
  @IsUrl({ require_tld: false }) @MaxLength(1000)
  endpoint!: string;

  @ValidateNested() @Type(() => PushKeysDto)
  keys!: PushKeysDto;

  @IsOptional() @IsString() @MaxLength(300)
  userAgent?: string;
}

export class PushUnsubscribeDto {
  @IsUrl({ require_tld: false }) @MaxLength(1000)
  endpoint!: string;
}
