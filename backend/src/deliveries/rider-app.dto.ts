import { IsBoolean, IsIn, IsNumber, IsObject, Max, Min, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { RIDER_STEPS } from './delivery-rider.schema';
import { RIDER_DOC_KINDS } from './rider-account.schema';

const PHONE = /^[+0-9 ]{9,16}$/;

export class RiderRegisterDto {
  @IsString() @MinLength(1) @MaxLength(40)
  firstName!: string;

  @IsString() @MinLength(1) @MaxLength(40)
  lastName!: string;

  @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  phone!: string;

  @IsString() @MinLength(2) @MaxLength(80)
  area!: string;

  @IsIn(['1-2', '3-5', '5+'], { message: 'You need at least 1 year of riding to join.' })
  experience!: string;

  @IsIn(['own', 'owner'], { message: 'You need a motorbike to deliver with Parcela.' })
  bikeOwnership!: string;
}

export class RiderPhoneDto {
  @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  phone!: string;
}

export class RiderVerifyDto {
  @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  phone!: string;

  @IsString() @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code.' })
  code!: string;
}

export class RiderLoginDto {
  @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  phone!: string;

  @IsString() @MinLength(4) @MaxLength(100)
  password!: string;
}

export class RiderPasswordDto {
  @IsString() @MinLength(6, { message: 'Use at least 6 characters.' }) @MaxLength(100)
  password!: string;
}

export class RiderDocumentDto {
  @IsIn(RIDER_DOC_KINDS)
  kind!: (typeof RIDER_DOC_KINDS)[number];

  /** JPEG/PNG/WebP data URL, resized in the browser (about 600 KB at most). */
  @IsString() @MaxLength(900_000)
  @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, { message: 'Upload a photo.' })
  image!: string;
}

export class RiderStepDto {
  @IsIn(RIDER_STEPS)
  step!: (typeof RIDER_STEPS)[number];

  @IsOptional() @IsObject()
  fields?: Record<string, string>;
}

export class RiderOrderStatusDto {
  @IsIn(['picked_up', 'delivered'])
  status!: 'picked_up' | 'delivered';
}

export class RiderReviewDto {
  @IsIn(['approve', 'reject', 'pause', 'suspend', 'reactivate'])
  decision!: 'approve' | 'reject' | 'pause' | 'suspend' | 'reactivate';

  @IsOptional() @IsString() @MaxLength(500)
  note?: string;
}

/** The rider asks to be paid on a new MoMo number. The team approves it. */
export class RiderMomoChangeDto {
  @IsIn(['MTN', 'Telecel', 'AT'], { message: 'Choose your MoMo network.' })
  network!: 'MTN' | 'Telecel' | 'AT';

  @IsString() @Matches(PHONE, { message: 'Enter a valid MoMo number.' })
  number!: string;
}

export class RiderOnlineDto {
  @IsBoolean()
  online!: boolean;
}

/** A new profile picture (small JPEG data URL). */
export class RiderPhotoDto {
  @IsString() @MaxLength(280_000) @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, { message: 'Choose a photo.' })
  image!: string;
}

export class RiderMomoDecisionDto {
  @IsIn(['approve', 'decline'])
  decision!: 'approve' | 'decline';
}

export class RiderPhotoDecisionDto extends RiderMomoDecisionDto {
  /** When the picture on the team's screen was sent, so a newer one is never approved unseen. */
  @IsString() @MaxLength(40)
  requestedAt!: string;
}

export class WalletAmountDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(20000)
  amount!: number;
}

export class OptionalAmountDto {
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(20000)
  amount?: number;
}

export class OfficeHandInDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(20000)
  amount!: number;

  @IsOptional() @IsString() @MaxLength(200)
  note?: string;

  /** Made once per form submit, so a double click or retry is counted once. */
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9-]{8,64}$/)
  requestId?: string;
}

export class SettleWithdrawalDto {
  @IsIn(['done', 'failed'])
  result!: 'done' | 'failed';
}

export class AcceptTermsDto {
  @IsString() @MaxLength(20)
  version!: string;
}
