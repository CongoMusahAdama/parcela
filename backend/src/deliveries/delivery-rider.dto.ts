import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { RIDER_STATUSES } from './delivery-rider.schema';

const PHONE = /^[+0-9 ]{9,16}$/;
const PHONE_OR_EMPTY = /^([+0-9 ]{9,16})?$/;
const DATE_OR_EMPTY = /^(\d{4}-\d{2}-\d{2})?$/;
/** A small JPEG/PNG/WebP data URL, about 200 KB at most. */
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export class CreateRiderDto {
  @IsString() @MinLength(2) @MaxLength(80)
  name!: string;

  @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  phone!: string;

  @IsString() @MinLength(2) @MaxLength(80)
  area!: string;

  @IsOptional() @IsString() @MaxLength(40)
  ghanaCard?: string;

  @IsOptional() @IsString() @MaxLength(20)
  bikePlate?: string;

  @IsOptional() @IsString() @MaxLength(60)
  bikeModel?: string;

  @IsOptional() @IsString() @MaxLength(80)
  emergencyName?: string;

  @IsOptional() @IsString() @Matches(PHONE, { message: 'Enter a valid emergency phone number.' })
  emergencyPhone?: string;

  @IsOptional() @IsString() @MaxLength(280_000) @Matches(PHOTO, { message: 'Photo must be an image.' })
  photo?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;

  @IsOptional() @IsIn(['', '1-2', '3-5', '5+'])
  experience?: string;

  @IsOptional() @IsIn(['', 'own', 'owner'])
  bikeOwnership?: string;

  @IsOptional() @IsString() @Matches(DATE_OR_EMPTY, { message: 'Use a full date for date of birth.' })
  dateOfBirth?: string;

  @IsOptional() @IsString() @MaxLength(40)
  licenceNumber?: string;

  @IsOptional() @IsString() @Matches(DATE_OR_EMPTY, { message: 'Use a full date for the licence expiry.' })
  licenceExpiry?: string;

  @IsOptional() @IsString() @Matches(DATE_OR_EMPTY, { message: 'Use a full date for the insurance expiry.' })
  insuranceExpiry?: string;

  @IsOptional() @IsString() @Matches(DATE_OR_EMPTY, { message: 'Use a full date for the roadworthy expiry.' })
  roadworthyExpiry?: string;

  @IsOptional() @IsIn(['', 'MTN', 'Telecel', 'AT'])
  momoNetwork?: string;

  @IsOptional() @IsString() @Matches(PHONE_OR_EMPTY, { message: 'Enter a valid MoMo number.' })
  momoNumber?: string;

  @IsOptional() @IsString() @MaxLength(80)
  guarantorName?: string;

  @IsOptional() @IsString() @Matches(PHONE_OR_EMPTY, { message: "Enter a valid phone number for the guarantor." })
  guarantorPhone?: string;

  @IsOptional() @IsString() @MaxLength(40)
  guarantorRelation?: string;
}

export class UpdateRiderDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  name?: string;

  @IsOptional() @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  phone?: string;

  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  area?: string;

  @IsOptional() @IsString() @MaxLength(40)
  ghanaCard?: string;

  @IsOptional() @IsString() @MaxLength(20)
  bikePlate?: string;

  @IsOptional() @IsString() @MaxLength(60)
  bikeModel?: string;

  @IsOptional() @IsString() @MaxLength(80)
  emergencyName?: string;

  @IsOptional() @IsString() @Matches(PHONE, { message: 'Enter a valid emergency phone number.' })
  emergencyPhone?: string;

  /** Empty string removes the photo. */
  @IsOptional() @IsString() @MaxLength(280_000)
  photo?: string;

  @IsOptional() @IsIn(RIDER_STATUSES)
  status?: (typeof RIDER_STATUSES)[number];

  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;

  @IsOptional() @IsIn(['', '1-2', '3-5', '5+'])
  experience?: string;

  @IsOptional() @IsIn(['', 'own', 'owner'])
  bikeOwnership?: string;

  @IsOptional() @IsString() @Matches(DATE_OR_EMPTY, { message: 'Use a full date for date of birth.' })
  dateOfBirth?: string;

  @IsOptional() @IsString() @MaxLength(40)
  licenceNumber?: string;

  @IsOptional() @IsString() @Matches(DATE_OR_EMPTY, { message: 'Use a full date for the licence expiry.' })
  licenceExpiry?: string;

  @IsOptional() @IsString() @Matches(DATE_OR_EMPTY, { message: 'Use a full date for the insurance expiry.' })
  insuranceExpiry?: string;

  @IsOptional() @IsString() @Matches(DATE_OR_EMPTY, { message: 'Use a full date for the roadworthy expiry.' })
  roadworthyExpiry?: string;

  @IsOptional() @IsIn(['', 'MTN', 'Telecel', 'AT'])
  momoNetwork?: string;

  @IsOptional() @IsString() @Matches(PHONE_OR_EMPTY, { message: 'Enter a valid MoMo number.' })
  momoNumber?: string;

  @IsOptional() @IsString() @MaxLength(80)
  guarantorName?: string;

  @IsOptional() @IsString() @Matches(PHONE_OR_EMPTY, { message: "Enter a valid phone number for the guarantor." })
  guarantorPhone?: string;

  @IsOptional() @IsString() @MaxLength(40)
  guarantorRelation?: string;
}
