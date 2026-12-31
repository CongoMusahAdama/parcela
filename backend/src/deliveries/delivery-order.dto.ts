import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { DELIVERY_SIZES, DELIVERY_STATUSES, PAY_CHOICES, PAYMENT_METHODS } from './delivery-order.schema';

const PHONE = /^[+0-9 ]{9,16}$/;

export class CreateDeliveryOrderDto {
  @IsString() @MinLength(2) @MaxLength(120)
  businessName!: string;

  @IsString() @Matches(PHONE, { message: 'Enter a valid business phone number.' })
  businessPhone!: string;

  @IsString() @MinLength(2) @MaxLength(80)
  pickupArea!: string;

  @IsString() @MinLength(2) @MaxLength(240)
  pickupAddress!: string;

  @IsString() @MinLength(2) @MaxLength(120)
  customerName!: string;

  @IsString() @Matches(PHONE, { message: "Enter a valid customer phone number." })
  customerPhone!: string;

  @IsString() @MinLength(2) @MaxLength(80)
  dropoffArea!: string;

  @IsString() @MinLength(2) @MaxLength(240)
  dropoffAddress!: string;

  @IsString() @MinLength(2) @MaxLength(160)
  item!: string;

  @IsIn(DELIVERY_SIZES)
  size!: (typeof DELIVERY_SIZES)[number];

  @IsOptional() @IsString() @MaxLength(480)
  notes?: string;

  @IsOptional() @IsInt() @Min(0) @Max(100000)
  estimateLow?: number;

  @IsOptional() @IsInt() @Min(0) @Max(100000)
  estimateHigh?: number;

  @IsOptional() @IsIn(PAY_CHOICES)
  payChoice?: (typeof PAY_CHOICES)[number];

  /** Price of the goods, for businesses where Parcela collects one payment. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  goodsAmount?: number;
}

export class AssignRiderDto {
  @IsString() @MinLength(2) @MaxLength(80)
  riderName!: string;

  @IsString() @Matches(PHONE, { message: "Enter a valid rider phone number." })
  riderPhone!: string;
}

export class UpdateDeliveryStatusDto {
  @IsIn(DELIVERY_STATUSES)
  status!: (typeof DELIVERY_STATUSES)[number];
}

export class SetGoodsDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  goodsAmount!: number;
}

export class SetPayChoiceDto {
  @IsIn(PAY_CHOICES)
  payChoice!: (typeof PAY_CHOICES)[number];
}

export class SetPriceDto {
  @IsInt() @Min(1) @Max(5000)
  price!: number;
}

export class RecordPaymentDto {
  @IsBoolean()
  paid!: boolean;

  @IsOptional() @IsInt() @Min(1) @Max(5000)
  price?: number;

  @IsOptional() @IsIn(PAYMENT_METHODS)
  method?: (typeof PAYMENT_METHODS)[number];
}

export class RiderPayoutDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsString({ each: true })
  orderIds!: string[];

  @IsBoolean()
  paid!: boolean;
}

export class DeliveryPricingDto {
  /** Checked and cleaned field by field in cleanPricing(). */
  @IsObject()
  pricing!: Record<string, unknown>;
}

/** "Arrived at the pickup point"; riderId alerts only that rider (for a test). */
export class MarkArrivedDto {
  @IsOptional() @IsString() @MaxLength(80)
  riderId?: string;
}

export class PickupHubDto {
  @IsOptional() @IsString() @MaxLength(40)
  city?: string;

  @IsOptional() @IsString() @MaxLength(80)
  area?: string;

  @IsOptional() @IsString() @MaxLength(200)
  address?: string;

  @IsOptional() @IsString() @MaxLength(30)
  phone?: string;
}

export class AccraZonesDto {
  /** Price by place name; checked in cleanZonePrices(). */
  @IsObject()
  prices!: Record<string, unknown>;

  @IsOptional() @IsBoolean()
  publish?: boolean;

  /** Busy hours; checked in cleanBusy(). */
  @IsOptional() @IsObject()
  busy?: Record<string, unknown>;
}

export class DeliverySettingsDto {
  @IsNumber() @Min(0) @Max(100)
  commissionPercent!: number;
}

/**
 * An order a business's website sends with its order key. The business's
 * name, phone and pickup address come from its Parcela profile.
 */
export class IncomingOrderDto {
  /** Which pickup place, by its area, when they have several. Otherwise the main one. */
  @IsOptional() @IsString() @MaxLength(80)
  pickupArea?: string;

  @IsString() @MinLength(2) @MaxLength(120)
  customerName!: string;

  @IsString() @Matches(PHONE, { message: "Enter a valid customer phone number." })
  customerPhone!: string;

  @IsString() @MinLength(2) @MaxLength(80)
  dropoffArea!: string;

  @IsString() @MinLength(2) @MaxLength(240)
  dropoffAddress!: string;

  @IsString() @MinLength(2) @MaxLength(160)
  item!: string;

  @IsOptional() @IsIn(DELIVERY_SIZES)
  size?: (typeof DELIVERY_SIZES)[number];

  @IsOptional() @IsString() @MaxLength(480)
  notes?: string;

  /** Their own order number, e.g. "1042". */
  @IsOptional() @IsString() @MaxLength(60)
  orderNumber?: string;

  /** Price of the goods, when Parcela collects one payment for this business. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000)
  goodsAmount?: number;

  /** "online": the reply has a payment page. "on-delivery": they pay the rider. */
  @IsOptional() @IsIn(PAY_CHOICES)
  payChoice?: (typeof PAY_CHOICES)[number];

  /** Where the customer goes after paying. */
  @IsOptional() @IsString() @MaxLength(500)
  returnUrl?: string;

  /** Told when the order is paid. */
  @IsOptional() @IsString() @MaxLength(500)
  notifyUrl?: string;
}

/** A website checkout asking the delivery price before the customer pays. */
export class IncomingQuoteDto {
  @IsString() @MinLength(2) @MaxLength(80)
  dropoffArea!: string;

  @IsOptional() @IsString() @MaxLength(80)
  pickupArea?: string;

  @IsOptional() @IsIn(DELIVERY_SIZES)
  size?: (typeof DELIVERY_SIZES)[number];
}

/** A customer booking from a business's own link (useparcela.com/shop/<slug>). */
export class ShopOrderDto {
  /** Which of the business's pickup places (0 is the main one). */
  @IsOptional() @IsInt() @Min(0) @Max(29)
  pickupPoint?: number;

  @IsString() @MinLength(2) @MaxLength(120)
  customerName!: string;

  @IsString() @Matches(PHONE, { message: 'Enter a valid phone number.' })
  customerPhone!: string;

  @IsString() @MinLength(2) @MaxLength(80)
  dropoffArea!: string;

  @IsString() @MinLength(2) @MaxLength(240)
  dropoffAddress!: string;

  @IsString() @MinLength(2) @MaxLength(160)
  item!: string;

  @IsIn(DELIVERY_SIZES)
  size!: (typeof DELIVERY_SIZES)[number];

  @IsOptional() @IsString() @MaxLength(480)
  notes?: string;

  @IsOptional() @IsInt() @Min(0) @Max(100000)
  estimateLow?: number;

  @IsOptional() @IsInt() @Min(0) @Max(100000)
  estimateHigh?: number;
}

export const TEAM_ORDER_CHANNELS = ['whatsapp', 'sms', 'phone', 'walk-in'] as const;

/** An order the team types in (from WhatsApp, an SMS alert or a call). */
export class TeamOrderDto extends CreateDeliveryOrderDto {
  /** Which of the business's pickup places (0 is the main one). */
  @IsOptional() @IsInt() @Min(0) @Max(29)
  pickupPoint?: number;

  @IsOptional() @IsString() @MaxLength(80)
  businessId?: string;

  @IsOptional() @IsString() @MaxLength(60)
  orderNumber?: string;

  @IsIn(TEAM_ORDER_CHANNELS)
  channel!: (typeof TEAM_ORDER_CHANNELS)[number];
}

/** Public: the customer rates a delivery from the link in the delivered SMS. */
export class RateDeliveryDto {
  @IsInt() @Min(1) @Max(5)
  stars!: number;

  @IsOptional() @IsString() @MaxLength(500)
  comment?: string;

  @IsOptional() @IsString() @MaxLength(500)
  problem?: string;
}
