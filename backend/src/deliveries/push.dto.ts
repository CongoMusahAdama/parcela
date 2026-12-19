import { Type } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Matches, MaxLength, ValidateNested } from 'class-validator';

/**
 * Only real browser push services, over https: the server POSTs to this address,
 * so it must never point at an internal or arbitrary host.
 */
const PUSH_SERVICE = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com)\//i;

class PushKeysDto {
  @IsString() @MaxLength(200)
  p256dh!: string;

  @IsString() @MaxLength(100)
  auth!: string;
}

export class PushSubscribeDto {
  @IsUrl({ protocols: ['https'], require_protocol: true }) @Matches(PUSH_SERVICE, { message: 'Unsupported push service.' }) @MaxLength(1000)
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
