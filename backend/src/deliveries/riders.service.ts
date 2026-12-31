import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomInt, randomUUID } from 'crypto';
import { resolvePublicWebUrl } from '../config/public-web-url';
import { hashSecret } from '../common/utils/password.util';
import { useLocalDevCredentials } from '../common/utils/temp-password.util';
import { SmsService } from '../sms/sms.service';
import { keepAlive } from '../common/utils/background.util';
import type { CreateRiderDto, UpdateRiderDto } from './delivery-rider.dto';
import { DeliveryRider, DeliveryRiderDocument, RIDER_STEPS, isOnline, type RiderStatus } from './delivery-rider.schema';
import {
  RiderDocumentDocument,
  RiderDocumentRecord,
  RiderOtp,
  RiderOtpDocument,
  RiderSession,
  RiderSessionDocument,
  type RiderDocKind,
} from './rider-account.schema';
import { DeliveryOrder, DeliveryOrderDocument } from './delivery-order.schema';
import { RiderWalletEntry, RiderWalletEntryDocument } from './wallet.schema';
import { PushService } from './push.service';
import { completedSteps, isGhanaPhone, phoneKey } from './rider-steps';
import { BIKE_PHOTO_WORKING_DAYS, missingBikePhotos, workingDaysAfter } from './bike-photos';
import { findRiderByPhone } from './rider-lookup';
import { openDocument, sealDocument } from '../common/utils/doc-crypto.util';

/** What the team decides on an application or an active rider. */
export type RiderDecision = 'approve' | 'reject' | 'pause' | 'suspend' | 'reactivate';
const DECISION_STATUS: Record<RiderDecision, RiderStatus> = {
  approve: 'active',
  reject: 'rejected',
  pause: 'paused',
  suspend: 'suspended',
  reactivate: 'active',
};

type RiderSource = DeliveryRider & { createdAt?: Date; updatedAt?: Date };

const PHONE_TAKEN = 'A rider with this phone number already exists.';
const isDuplicate = (err: unknown) => (err as { code?: number })?.code === 11000;

const iso = (d?: Date | string) => (d ? new Date(d) : new Date()).toISOString();
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** Typed with upper case on save. */
const UPPER = new Set(['ghanaCard', 'bikePlate', 'licenceNumber']);
/** Stored as 0XXXXXXXXX. */
const PHONES = new Set(['momoNumber', 'guarantorPhone']);
const APP_FIELDS = [
  'experience', 'bikeOwnership', 'dateOfBirth', 'licenceNumber', 'licenceExpiry', 'insuranceExpiry',
  'roadworthyExpiry', 'momoNetwork', 'momoNumber', 'guarantorName', 'guarantorPhone', 'guarantorRelation',
] as const;
const clean = (key: string, raw: string) => {
  const v = raw.trim();
  if (UPPER.has(key)) return v.toUpperCase();
  if (PHONES.has(key)) {
    const d = v.replace(/\D/g, '');
    return d.startsWith('233') ? `0${d.slice(3)}` : d.length === 9 ? `0${d}` : d;
  }
  return v;
};

/** "pr7", "PR-0007" and "pr 0007" all mean PR-0007. */
export function normalizeRiderCode(raw: string): string | null {
  const digits = raw.trim().toUpperCase().replace(/^PR[\s-]*/, '');
  if (!/^\d{1,6}$/.test(digits)) return null;
  return `PR-${digits.padStart(4, '0')}`;
}

/** A temporary rider password: 8 letters and numbers, easy to read (no 0/o, 1/l). */
function riderTempPassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 8; i++) out += letters[randomInt(letters.length)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

@Injectable()
export class RidersService {
  private readonly logger = new Logger(RidersService.name);

  constructor(
    @InjectModel(DeliveryRider.name)
    private readonly riders: Model<DeliveryRiderDocument>,
    @InjectModel(RiderDocumentRecord.name)
    private readonly docs: Model<RiderDocumentDocument>,
    @InjectModel(RiderOtp.name) private readonly otps: Model<RiderOtpDocument>,
    @InjectModel(RiderSession.name) private readonly sessions: Model<RiderSessionDocument>,
    @InjectModel(RiderWalletEntry.name) private readonly walletEntries: Model<RiderWalletEntryDocument>,
    @InjectModel(DeliveryOrder.name) private readonly orders: Model<DeliveryOrderDocument>,
    private readonly sms: SmsService,
    private readonly push: PushService,
  ) {}

  /**
   * Removes a rider for good: their account, documents, logins and codes.
   * Refused when it would lose money records or leave an order without a rider.
   */
  async remove(riderId: string, actorEmail: string) {
    const rider = await this.findRaw(riderId);
    const key = phoneKey(rider.phone);
    const open = (await this.orders.find().lean<Array<{ riderPhone?: string; status: string; reference: string }>>()).filter(
      (o) => o.riderPhone && phoneKey(o.riderPhone) === key && !['delivered', 'cancelled'].includes(o.status),
    );
    if (open.length) {
      throw new BadRequestException(`${rider.name} has ${open.length} order(s) in progress (${open[0]!.reference}). Give them to another rider first.`);
    }
    if (await this.walletEntries.exists({ riderId })) {
      throw new BadRequestException(`${rider.name} has wallet history, which we keep for the accounts. Deactivate them instead.`);
    }
    await this.docs.deleteMany({ riderId });
    await this.sessions.deleteMany({ riderId });
    await this.otps.deleteMany({ phone: key });
    await this.push.removeRider(key);
    await this.riders.deleteOne({ riderId });
    this.logger.warn(`Rider ${rider.code} (${rider.name}) deleted by ${actorEmail}`);
    return { ok: true };
  }

  async list() {
    const [rows, docs] = await Promise.all([
      this.riders.find().sort({ createdAt: -1 }).lean<RiderSource[]>(),
      // Only the kinds, not the photos: the list stays small.
      this.docs.find().select({ riderId: 1, kind: 1 }).lean<Array<{ riderId: string; kind: string }>>(),
    ]);
    const kinds = new Map<string, string[]>();
    for (const d of docs) kinds.set(d.riderId, [...(kinds.get(d.riderId) ?? []), d.kind]);
    return rows.map((row) => ({ ...this.toRow(row), documents: kinds.get(row.riderId) ?? [] }));
  }

  /** The photos a rider sent with the application. */
  async documents(riderId: string, viewerEmail?: string) {
    const rider = await this.findRaw(riderId);
    // Keep a record of who looked at a rider's ID documents (last 50 views).
    if (viewerEmail) {
      const views = [{ by: viewerEmail, at: new Date().toISOString() }, ...(((rider as unknown as { docViews?: unknown[] }).docViews ?? []) as unknown[])].slice(0, 50);
      await this.riders.updateOne({ riderId }, { $set: { docViews: views } });
      this.logger.log(`Documents of ${rider.code} viewed by ${viewerEmail}`);
    }
    const rows = await this.docs
      .find({ riderId })
      .lean<Array<RiderDocumentRecord & { updatedAt?: Date }>>();
    return rows
      .map((d) => ({ kind: d.kind, image: openDocument(d.image), updatedAt: iso(d.updatedAt) }))
      .filter((d): d is { kind: string; image: string; updatedAt: string } => Boolean(d.image));
  }

  /**
   * Asks riders who joined before for the 4 motorbike photos: SMS and app notification,
   * with 3 working days to do it. Riders already asked are left alone until their time
   * is up; after that they can be reminded, at most once a day.
   */
  async askBikePhotos(actorEmail: string) {
    const now = new Date();
    const dayAgo = now.getTime() - 86_400_000;
    const rows = await this.list();
    const ask = rows.filter(
      (r) =>
        (['pending', 'active', 'paused'].includes(r.status) || (r.status === 'applicant' && r.steps.includes('bike'))) &&
        missingBikePhotos(r.documents).length > 0 &&
        (!r.bikePhotosDueAt || new Date(r.bikePhotosDueAt) < now) &&
        (!r.bikePhotosAskedAt || new Date(r.bikePhotosAskedAt).getTime() < dayAgo),
    );
    const reached: string[] = [];
    const notReached: string[] = [];
    const askOne = async (r: (typeof ask)[number]) => {
      const late = Boolean(r.bikePhotosDueAt);
      const due = r.bikePhotosDueAt ? new Date(r.bikePhotosDueAt) : workingDaysAfter(now, BIKE_PHOTO_WORKING_DAYS);
      const by = due.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
      const first = r.name.trim().split(/\s+/)[0];
      // Saved first, so pressing the button twice doesn't text anyone twice.
      await this.riders.updateOne({ riderId: r.id }, { $set: { bikePhotosAskedAt: now, bikePhotosDueAt: due } });
      const [sms, pushed] = await Promise.all([
        this.sms
          .sendSms(
            r.phone,
            late
              ? `Parcela: ${first}, your motorbike photos were due on ${by}. Please add them in the rider app today: ${resolvePublicWebUrl()}/ride`
              : `Parcela: hello ${first}, please add 4 photos of your motorbike (front, back, left and right side) in the rider app by ${by}: ${resolvePublicWebUrl()}/ride`,
          )
          .then((ok) => ok && this.sms.enabled)
          .catch(() => false),
        this.push
          .sendToRider(phoneKey(r.phone), {
            title: late ? 'Your motorbike photos are late' : 'Add photos of your motorbike',
            body: late ? 'Please add them today.' : `Front, back and both sides. Do it by ${by}.`,
            url: '/ride',
            tag: 'bike-photos',
          })
          .catch(() => 0),
      ]);
      if (sms || pushed > 0) return void reached.push(r.name);
      notReached.push(r.name);
      // Nothing arrived, so their time has not started.
      await this.riders.updateOne(
        { riderId: r.id },
        { $set: { bikePhotosAskedAt: r.bikePhotosAskedAt ? new Date(r.bikePhotosAskedAt) : null, bikePhotosDueAt: late ? due : null } },
      );
    };
    for (let i = 0; i < ask.length; i += 5) await Promise.all(ask.slice(i, i + 5).map(askOne));
    this.logger.log(`Motorbike photos asked from ${reached.length} rider(s) by ${actorEmail}`);
    return { reached, notReached };
  }

  /** Approve, reject, pause, suspend or bring back a rider, and tell them by SMS. */
  async review(riderId: string, decision: RiderDecision, note: string | undefined, actorEmail: string) {
    const current = await this.findRaw(riderId);
    if (decision === 'approve' && current.status !== 'pending' && current.status !== 'applicant') {
      throw new BadRequestException('Only applications can be approved.');
    }
    if (decision === 'approve') {
      const missing = RIDER_STEPS.filter((s) => !(current.steps ?? []).includes(s));
      if (current.source === 'signup' && missing.length) {
        throw new BadRequestException('This application is not finished yet.');
      }
    }
    const status = DECISION_STATUS[decision];
    const set: Record<string, unknown> = {
      status,
      reviewedAt: new Date(),
      reviewedBy: actorEmail,
      updatedBy: actorEmail,
    };
    const clean = note?.trim();
    if (clean) set.reviewNote = clean;
    if (status === 'suspended' || status === 'rejected') set.sessionsValidAfter = new Date();
    if (decision === 'approve' && !current.policeDueAt) set.policeDueAt = new Date(Date.now() + 30 * 86_400_000);
    await this.riders.updateOne(
      { riderId },
      clean || decision === 'approve' || decision === 'reactivate'
        ? clean
          ? { $set: set }
          : { $set: set, $unset: { reviewNote: '' } }
        : { $set: set },
    );

    const first = current.name.split(/\s+/)[0];
    const app = `${resolvePublicWebUrl()}/ride`;
    const reason = clean ? ` Reason: ${clean}.` : '';
    const message: Record<RiderDecision, string> = {
      approve: `Congratulations ${first}! You are now an approved Parcela rider. Your rider number is ${current.code}. Welcome to the team! We'll call you about training and your bag. Your app and agreement: ${app}`,
      reject: `Parcela: sorry ${first}, we couldn't approve your rider application.${reason} Call us if you have questions.`,
      pause: `Parcela: your rider account is paused for now.${reason} Call us to sort it out.`,
      suspend: `Parcela: your rider account is suspended.${reason} Call us if you have questions.`,
      reactivate: `Parcela: your rider account is active again. Open the app: ${app}`,
    };
    const smsSent = (await this.sms.sendSms(current.phone, message[decision])) && this.sms.enabled;
    return { ...this.toRow(await this.findRaw(riderId)), smsSent };
  }

  /** New password for a rider (forgot it, or never had one) sent by SMS. */
  async sendLogin(riderId: string, actorEmail: string) {
    const rider = await this.findRaw(riderId);
    const password = useLocalDevCredentials() ? '123456' : riderTempPassword();
    await this.riders.updateOne(
      { riderId },
      {
        $set: {
          passwordHash: hashSecret(password),
          mustChangePassword: true,
          passwordResetRequestedAt: null,
          failedLogins: 0,
          loginLockedUntil: null,
          sessionsValidAfter: new Date(),
          updatedBy: actorEmail,
        },
      },
    );
    const smsSent = await this.sms.sendSms(
      rider.phone,
      `Parcela: log in to the rider app at ${resolvePublicWebUrl()}/ride with your phone number and password ${password}. You'll choose your own password after.`,
    );
    if (!smsSent) this.logger.warn(`Login SMS not sent to ${rider.code}`);
    const sent = smsSent && this.sms.enabled;
    // With SMS off, the team reads the temporary password to the rider on a call.
    return sent ? { smsSent: true } : { smsSent: false, tempPassword: password };
  }

  private async findRaw(riderId: string) {
    const row = await this.riders.findOne({ riderId }).lean<RiderSource | null>();
    if (!row) throw new NotFoundException('Rider not found.');
    return row;
  }

  async create(dto: CreateRiderDto, actorEmail: string) {
    await this.assertPhoneFree(dto.phone);
    const created = await this.createRider({
      name: dto.name.trim(),
      phone: dto.phone.trim(),
      phoneKey: phoneKey(dto.phone),
      area: dto.area.trim(),
      ghanaCard: dto.ghanaCard?.trim().toUpperCase() || undefined,
      bikePlate: dto.bikePlate?.trim().toUpperCase() || undefined,
      bikeModel: dto.bikeModel?.trim() || undefined,
      emergencyName: dto.emergencyName?.trim() || undefined,
      emergencyPhone: dto.emergencyPhone?.trim() || undefined,
      photo: dto.photo || undefined,
      ...Object.fromEntries(
        APP_FIELDS.filter((k) => String(dto[k] ?? '').trim()).map((k) => [k, clean(k, String(dto[k]))]),
      ),
      // The team's riders go through the same checks: they finish any missing step in the
      // app, then the team approves them here.
      status: 'applicant',
      source: 'admin',
      steps: ['details'],
      notes: dto.notes?.trim() || undefined,
      updatedBy: actorEmail,
    });
    const row = this.toRow(created);
    // Riders the team adds get their own login by SMS.
    const { smsSent } = await this.sendLogin(row.id, actorEmail);
    return { ...row, documents: [] as string[], loginSmsSent: smsSent };
  }

  async update(riderId: string, dto: UpdateRiderDto, actorEmail: string) {
    const current = await this.riders.findOne({ riderId }).lean<RiderSource | null>();
    if (!current) throw new NotFoundException('Rider not found.');
    if (dto.phone && phoneKey(dto.phone) !== phoneKey(current.phone)) await this.assertPhoneFree(dto.phone);
    if (dto.photo && !PHOTO.test(dto.photo)) throw new BadRequestException('Photo must be an image.');

    const set: Record<string, unknown> = { updatedBy: actorEmail };
    if (dto.phone) set.phoneKey = phoneKey(dto.phone);
    const unset: Record<string, ''> = {};
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      const v = typeof value === 'string' ? value.trim() : value;
      if (v === '' && key !== 'name' && key !== 'phone' && key !== 'area') unset[key] = '';
      else set[key] = typeof v === 'string' ? clean(key, v) : v;
    }
    try {
      await this.riders.updateOne(
        { riderId },
        Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set },
      );
    } catch (err) {
      if (isDuplicate(err)) throw new BadRequestException(PHONE_TAKEN);
      throw err;
    }
    return this.refreshSteps(riderId);
  }

  /** A document photo the team collected in person (same kinds as the rider app). */
  async saveDocument(riderId: string, kind: RiderDocKind, image: string, actorEmail: string) {
    await this.findRaw(riderId);
    const current = await this.docs.findOne({ riderId, kind }).lean<RiderDocumentRecord | null>();
    const sealed = sealDocument(image);
    if (current) await this.docs.updateOne({ docId: current.docId }, { $set: { image: sealed } });
    else await this.docs.create({ docId: randomUUID(), riderId, kind, image: sealed });
    const set: Record<string, unknown> = { updatedBy: actorEmail };
    if (kind === 'selfie' && image.length <= 280_000) set.photo = image;
    await this.riders.updateOne({ riderId }, { $set: set });
    return this.refreshSteps(riderId);
  }

  /** Work out which steps are done from what is saved; a full team-added rider is ready to review. */
  private async refreshSteps(riderId: string) {
    const rider = await this.findRaw(riderId);
    const kinds = (await this.docs.find({ riderId }).select('kind').lean<Array<{ kind: string }>>()).map((d) => d.kind);
    const now = completedSteps(rider as unknown as Record<string, unknown>, kinds);
    // Once an application is sent, a step added later (like motorbike photos) doesn't reopen it.
    const steps = rider.status === 'applicant' ? now : RIDER_STEPS.filter((s) => now.includes(s) || (rider.steps ?? []).includes(s));
    const set: Record<string, unknown> = { steps };
    if (rider.status === 'applicant' && rider.source === 'admin' && steps.length === RIDER_STEPS.length) {
      set.status = 'pending';
      set.submittedAt = new Date();
    }
    await this.riders.updateOne({ riderId }, { $set: set });
    return { ...this.toRow(await this.findRaw(riderId)), documents: kinds };
  }

  /** Public check behind the QR code on the ID card. No phone numbers or ID numbers. */
  async verify(rawCode: string) {
    const code = normalizeRiderCode(rawCode);
    const row = code ? await this.riders.findOne({ code }).lean<RiderSource | null>() : null;
    if (!row) throw new NotFoundException('No Parcela rider has this code.');
    // Applicants, paused or removed riders: say only that they aren't active, no name or photo.
    if (row.status !== 'active') {
      return { code: row.code, name: null, area: null, photo: null, bikePlate: null, active: false, since: null };
    }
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
    if (!isGhanaPhone(phone)) throw new BadRequestException('Enter a valid phone number.');
    if (await findRiderByPhone<RiderSource>(this.riders, phone)) throw new BadRequestException(PHONE_TAKEN);
  }

  /**
   * Saves a new rider with the next rider number. The database allows a phone number
   * once, so two sign-ups sent at the same moment can't both become accounts.
   */
  async createRider(fields: Partial<DeliveryRider> & { phoneKey: string }, taken = PHONE_TAKEN): Promise<RiderSource> {
    for (let tries = 1; ; tries += 1) {
      try {
        const doc = await this.riders.create({ ...fields, riderId: randomUUID(), code: await this.nextCode() });
        return doc.toObject ? (doc.toObject() as RiderSource) : (doc as RiderSource);
      } catch (err) {
        if (!isDuplicate(err)) throw err;
        if (await this.riders.exists({ phoneKey: fields.phoneKey })) throw new BadRequestException(taken);
        // Someone else joined at the same moment and took this rider number: try the next one.
        if (tries >= 5) throw err;
      }
    }
  }

  async nextCode() {
    let n = (await this.riders.countDocuments()) + 1;
    for (;;) {
      const code = `PR-${String(n).padStart(4, '0')}`;
      if (!(await this.riders.exists({ code }))) return code;
      n += 1;
    }
  }

  /** Approves or declines a rider's request to be paid on a new MoMo number. */
  async decideMomo(riderId: string, decision: 'approve' | 'decline', actorEmail: string) {
    const row = await this.findRaw(riderId);
    if (!row.pendingMomoNumber) throw new BadRequestException('This rider has no MoMo change waiting.');
    const set: Record<string, unknown> = { pendingMomoNetwork: null, pendingMomoNumber: null, momoChangeRequestedAt: null };
    if (decision === 'approve') {
      set.momoNetwork = row.pendingMomoNetwork;
      set.momoNumber = row.pendingMomoNumber;
    }
    await this.riders.updateOne({ riderId }, { $set: set });
    this.logger.log(`MoMo change for ${row.code} ${decision}d by ${actorEmail}`);
    const message =
      decision === 'approve'
        ? `Parcela: your MoMo number is now ${row.pendingMomoNetwork} ${row.pendingMomoNumber}. Payouts will go there.`
        : 'Parcela: we could not change your MoMo number. It must be in your own name. Call 0536353665 for help.';
    keepAlive(this.sms.sendSms(row.phone, message)).catch(() => undefined);
    return { ...this.toRow(await this.findRaw(riderId)) };
  }

  /** Puts the rider's new picture on the profile and ID card, or keeps the old one. The face scan is never changed. */
  async decidePhoto(riderId: string, decision: 'approve' | 'decline', requestedAt: string, actorEmail: string) {
    const row = await this.findRaw(riderId);
    if (!row.pendingPhoto || !row.photoChangeRequestedAt) throw new BadRequestException('This rider has no new picture waiting.');
    if (iso(row.photoChangeRequestedAt) !== requestedAt) {
      throw new BadRequestException('The rider sent a newer picture. Refresh the page and check that one.');
    }
    const set: Record<string, unknown> = { pendingPhoto: null, photoChangeRequestedAt: null };
    if (decision === 'approve') set.photo = row.pendingPhoto;
    await this.riders.updateOne({ riderId }, { $set: set });
    this.logger.log(`Picture change for ${row.code} ${decision}d by ${actorEmail}`);
    const message =
      decision === 'approve'
        ? 'Parcela: your new profile picture is approved. It is now in the app and on your ID card.'
        : 'Parcela: we could not use your new picture. Send one that shows your face clearly, with no cap or sunglasses. Help: 0536353665.';
    keepAlive(this.sms.sendSms(row.phone, message)).catch(() => undefined);
    return { ...this.toRow(await this.findRaw(riderId)) };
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
      source: row.source ?? 'admin',
      hasLogin: Boolean(row.passwordHash),
      experience: row.experience ?? null,
      bikeOwnership: row.bikeOwnership ?? null,
      dateOfBirth: row.dateOfBirth ?? null,
      licenceNumber: row.licenceNumber ?? null,
      licenceExpiry: row.licenceExpiry ?? null,
      insuranceExpiry: row.insuranceExpiry ?? null,
      roadworthyExpiry: row.roadworthyExpiry ?? null,
      momoNetwork: row.momoNetwork ?? null,
      momoNumber: row.momoNumber ?? null,
      pendingMomoNetwork: row.pendingMomoNetwork ?? null,
      pendingMomoNumber: row.pendingMomoNumber ?? null,
      momoChangeRequestedAt: row.momoChangeRequestedAt ? iso(row.momoChangeRequestedAt) : null,
      pendingPhoto: row.pendingPhoto ?? null,
      photoChangeRequestedAt: row.photoChangeRequestedAt ? iso(row.photoChangeRequestedAt) : null,
      passwordResetRequestedAt: row.passwordResetRequestedAt ? iso(row.passwordResetRequestedAt) : null,
      guarantorName: row.guarantorName ?? null,
      guarantorPhone: row.guarantorPhone ?? null,
      guarantorRelation: row.guarantorRelation ?? null,
      steps: row.steps ?? [],
      submittedAt: row.submittedAt ? iso(row.submittedAt) : null,
      termsVersion: row.termsVersion ?? null,
      termsAcceptedAt: row.termsAcceptedAt ? iso(row.termsAcceptedAt) : null,
      online: isOnline(row),
      onlineAt: row.onlineAt ? iso(row.onlineAt) : null,
      reviewedAt: row.reviewedAt ? iso(row.reviewedAt) : null,
      reviewedBy: row.reviewedBy ?? null,
      reviewNote: row.reviewNote ?? null,
      policeDueAt: row.policeDueAt ? iso(row.policeDueAt) : null,
      bikePhotosAskedAt: row.bikePhotosAskedAt ? iso(row.bikePhotosAskedAt) : null,
      bikePhotosDueAt: row.bikePhotosDueAt ? iso(row.bikePhotosDueAt) : null,
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
    };
  }
}
