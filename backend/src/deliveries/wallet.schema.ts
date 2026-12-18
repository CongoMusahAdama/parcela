import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/**
 * One line in a rider's wallet. The balance is the sum of the amounts
 * (failed lines are ignored).
 *
 * - earning:    +90% of a delivery fee, when the delivery is done
 * - cash_held:  -cash the rider collected for Parcela
 * - cash_handin: +cash the rider handed in (Paystack link or at the office)
 * - withdrawal: -money sent to the rider's MoMo
 * - adjustment: + or -, a correction by the team
 */
export const WALLET_ENTRY_TYPES = ['earning', 'cash_held', 'cash_handin', 'withdrawal', 'adjustment'] as const;
export type WalletEntryType = (typeof WALLET_ENTRY_TYPES)[number];

export const WALLET_ENTRY_STATUSES = ['done', 'pending', 'failed'] as const;
export type WalletEntryStatus = (typeof WALLET_ENTRY_STATUSES)[number];

export type RiderWalletEntryDocument = HydratedDocument<RiderWalletEntry>;

@Schema({ collection: 'rider_wallet_entries', timestamps: true })
export class RiderWalletEntry {
  @Prop({ required: true, unique: true, index: true })
  entryId!: string;

  /** Stops the same thing being counted twice, e.g. "earning:<orderId>". */
  @Prop({ required: true, unique: true, index: true })
  key!: string;

  @Prop({ required: true, index: true })
  riderId!: string;

  @Prop({ required: true })
  type!: WalletEntryType;

  /** GHS, positive adds to the wallet, negative takes away. */
  @Prop({ required: true })
  amount!: number;

  @Prop({ required: true, default: 'done' })
  status!: WalletEntryStatus;

  @Prop()
  orderId?: string;

  /** Order reference (PD-…) or payment reference, shown in the history. */
  @Prop()
  reference?: string;

  @Prop()
  note?: string;

  /** Paystack transfer code or transaction reference. */
  @Prop()
  paystackRef?: string;

  /** Who made it: "system", "rider PR-0012" or an admin's email. */
  @Prop()
  by?: string;
}

export const RiderWalletEntrySchema = SchemaFactory.createForClass(RiderWalletEntry);
