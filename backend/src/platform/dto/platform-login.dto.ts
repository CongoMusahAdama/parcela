import { IsBoolean, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class PlatformLoginDto {
  /** Email address or Ghana phone number. */
  @IsOptional() @IsString() @MaxLength(120)
  login?: string;

  /** Older clients send the identifier as `email`. */
  @IsOptional() @IsString() @MaxLength(120)
  email?: string;

  @IsString() @MinLength(6) @MaxLength(128)
  password!: string;
}

const STRONG = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;

export class ChangePlatformPasswordDto {
  @IsString() @MinLength(1) @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @Matches(STRONG, { message: 'Use at least 8 characters, with letters and numbers.' })
  newPassword!: string;
}

export class UpdatePlatformAccountDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  displayName?: string;

  /** Empty string removes it. */
  @IsOptional() @IsString() @MaxLength(20)
  phone?: string;

  @IsOptional() @IsString() @MaxLength(120)
  email?: string;
}

export class CreatePlatformTeamMemberDto {
  @IsString() @MinLength(2) @MaxLength(80)
  displayName!: string;

  @IsOptional() @IsString() @MaxLength(20)
  phone?: string;

  @IsOptional() @IsString() @MaxLength(120)
  email?: string;

  /** Text the login details to their phone (when SMS is set up). */
  @IsOptional() @IsBoolean()
  sendSms?: boolean;
}

export class SetPlatformTeamActiveDto {
  @IsBoolean()
  active!: boolean;
}

export class ResetPlatformTeamPasswordDto {
  @IsOptional() @IsBoolean()
  sendSms?: boolean;
}

/** Re-enter your password before seeing or changing a secret. */
export class ConfirmPasswordDto {
  @IsString() @MinLength(1) @MaxLength(128)
  password!: string;
}
