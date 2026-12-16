import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { BUSINESS_STATUSES, SETUP_TYPES } from './delivery-business.schema';

const PHONE = /^[+0-9 ]{9,16}$/;

export class PickupPointDto {
  @IsString() @MinLength(2) @MaxLength(80)
  area!: string;

  @IsOptional() @IsString() @MaxLength(240)
  address?: string;
}

export class CheckWebsiteDto {
  @IsString() @MinLength(3) @MaxLength(240)
  url!: string;
}

export class CreateBusinessDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsOptional() @IsString() @MaxLength(120)
  contactName?: string;

  @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  phone!: string;

  @IsOptional() @IsEmail()
  email?: string;

  @IsString() @MinLength(2) @MaxLength(80)
  area!: string;

  @IsOptional() @IsString() @MaxLength(240)
  address?: string;

  /** All pickup places, main one first. Replaces area + address when sent. */
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => PickupPointDto)
  pickupPoints?: PickupPointDto[];

  @IsIn(SETUP_TYPES)
  setupType!: (typeof SETUP_TYPES)[number];

  @IsOptional() @IsString() @MaxLength(240)
  storeLink?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;
}

export class UpdateBusinessDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @IsString() @MaxLength(120)
  contactName?: string;

  @IsOptional() @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  phone?: string;

  @IsOptional() @IsEmail()
  email?: string;

  @IsOptional() @IsString() @MinLength(2) @MaxLength(80)
  area?: string;

  @IsOptional() @IsString() @MaxLength(240)
  address?: string;

  /** All pickup places, main one first. Replaces area + address when sent. */
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => PickupPointDto)
  pickupPoints?: PickupPointDto[];

  @IsOptional() @IsIn(SETUP_TYPES)
  setupType?: (typeof SETUP_TYPES)[number];

  @IsOptional() @IsIn(BUSINESS_STATUSES)
  status?: (typeof BUSINESS_STATUSES)[number];

  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true })
  checklist?: string[];

  @IsOptional() @IsString() @MaxLength(240)
  storeLink?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;
}
