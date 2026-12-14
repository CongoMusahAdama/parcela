import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'crypto';
import type { CreateRiderDto, UpdateRiderDto } from './delivery-rider.dto';
import { DeliveryRider, DeliveryRiderDocument } from './delivery-rider.schema';

type RiderSource = DeliveryRider & { createdAt?: Date; updatedAt?: Date };

const iso = (d?: Date | string) => (d ? new Date(d) : new Date()).toISOString();
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const phoneKey = (p: string) => p.replace(/\D/g, '').replace(/^233/, '0');

/** "pr7", "PR-0007" and "pr 0007" all mean PR-0007. */
export function normalizeRiderCode(raw: string): string | null {
  const digits = raw.trim().toUpperCase().replace(/^PR[\s-]*/, '');
  if (!/^\d{1,6}$/.test(digits)) return null;
  return `PR-${digits.padStart(4, '0')}`;
}

@Injectable()
export class RidersService {
  constructor(
    @InjectModel(DeliveryRider.name)
    private readonly riders: Model<DeliveryRiderDocument>,
  ) {}

  async list() {
    const rows = await this.riders.find().sort({ createdAt: -1 }).lean<RiderSource[]>();
    return rows.map((row) => this.toRow(row));
  }

  async create(dto: CreateRiderDto, actorEmail: string) {
    await this.assertPhoneFree(dto.phone);
    const doc = await this.riders.create({
      riderId: randomUUID(),
      code: await this.nextCode(),
      name: dto.name.trim(),
      phone: dto.phone.trim(),
      area: dto.area.trim(),
      ghanaCard: dto.ghanaCard?.trim().toUpperCase() || undefined,
      bikePlate: dto.bikePlate?.trim().toUpperCase() || undefined,
      bikeModel: dto.bikeModel?.trim() || undefined,
      emergencyName: dto.emergencyName?.trim() || undefined,
      emergencyPhone: dto.emergencyPhone?.trim() || undefined,
      photo: dto.photo || undefined,
      status: 'active',
      notes: dto.notes?.trim() || undefined,
      updatedBy: actorEmail,
    });
    return this.toRow(doc.toObject ? (doc.toObject() as RiderSource) : (doc as RiderSource));
  }

  async update(riderId: string, dto: UpdateRiderDto, actorEmail: string) {
    const current = await this.riders.findOne({ riderId }).lean<RiderSource | null>();
    if (!current) throw new NotFoundException('Rider not found.');
    if (dto.phone && phoneKey(dto.phone) !== phoneKey(current.phone)) await this.assertPhoneFree(dto.phone);
    if (dto.photo && !PHOTO.test(dto.photo)) throw new BadRequestException('Photo must be an image.');

    const set: Record<string, unknown> = { updatedBy: actorEmail };
    const unset: Record<string, ''> = {};
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      const v = typeof value === 'string' ? value.trim() : value;
      if (v === '' && key !== 'name' && key !== 'phone' && key !== 'area') unset[key] = '';
      else set[key] = key === 'ghanaCard' || key === 'bikePlate' ? String(v).toUpperCase() : v;
    }
    await this.riders.updateOne(
      { riderId },
      Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set },
    );
    const row = await this.riders.findOne({ riderId }).lean<RiderSource | null>();
    return this.toRow(row!);
  }

  /** Public check behind the QR code on the ID card. No phone numbers or ID numbers. */
  async verify(rawCode: string) {
    const code = normalizeRiderCode(rawCode);
    const row = code ? await this.riders.findOne({ code }).lean<RiderSource | null>() : null;
    if (!row) throw new NotFoundException('No Parcela rider has this code.');
    return {
      code: row.code,
      name: row.name,
      area: row.area,
      photo: row.photo ?? null,
      bikePlate: row.bikePlate ?? null,
      active: row.status === 'active',
      since: iso(row.createdAt),
    };
  }

  private async assertPhoneFree(phone: string) {
    const key = phoneKey(phone);
    const all = await this.riders.find().lean<RiderSource[]>();
    if (all.some((r) => phoneKey(r.phone) === key)) {
      throw new BadRequestException('A rider with this phone number already exists.');
    }
  }

  private async nextCode() {
    let n = (await this.riders.countDocuments()) + 1;
    for (;;) {
      const code = `PR-${String(n).padStart(4, '0')}`;
      if (!(await this.riders.exists({ code }))) return code;
      n += 1;
    }
  }

  private toRow(row: RiderSource) {
    return {
      id: row.riderId,
      code: row.code,
      name: row.name,
      phone: row.phone,
      area: row.area,
      ghanaCard: row.ghanaCard ?? null,
      bikePlate: row.bikePlate ?? null,
      bikeModel: row.bikeModel ?? null,
      emergencyName: row.emergencyName ?? null,
      emergencyPhone: row.emergencyPhone ?? null,
      photo: row.photo ?? null,
      status: row.status,
      notes: row.notes ?? null,
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
    };
  }
}
