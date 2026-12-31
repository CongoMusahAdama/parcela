import { resolvePublicWebUrl } from '../config/public-web-url';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHash, randomBytes, randomInt, randomUUID } from 'crypto';
import { keepAlive } from '../common/utils/background.util';
import { sealDocument } from '../common/utils/doc-crypto.util';
import { hashSecret, verifySecret } from '../common/utils/password.util';
import { useLocalDevCredentials } from '../common/utils/temp-password.util';
import { SmsService } from '../sms/sms.service';
import { DeliveriesService } from './deliveries.service';
import { DeliveryRider, DeliveryRiderDocument, RIDER_STEPS, isOnline, type RiderStep } from './delivery-rider.schema';
import { PushService } from './push.service';
import type { RiderRegisterDto } from './rider-app.dto';
import {
  RiderDocumentDocument,
  RiderDocumentRecord,
  RiderOtp,
  RiderOtpDocument,
  RiderSession,
  RiderSessionDocument,
  type RiderDocKind,
} from './rider-account.schema';
import { RidersService } from './riders.service';
import { FIELD_RULES, isGhanaPhone, phoneKey, stillNeeded, STEP_SPEC, RIDER_TERMS_VERSION } from './rider-steps';
import { missingBikePhotos } from './bike-photos';
import { findRiderByPhone } from './rider-lookup';

type RiderSource = DeliveryRider & { createdAt?: Date; updatedAt?: Date };

export { phoneKey } from './rider-steps';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/** SMS can arrive late in Ghana, so a code stays good for a while. */
const OTP_MINUTES = 30;
const SESSION_DAYS = 60;
/** Fixed code on localhost, where SMS is usually off. */
const DEV_CODE = '123456';
/**
 * While SMS is not reaching phones: "000000" works as the code, but only for the
 * phone numbers listed in RIDER_TEST_PHONES on the server (comma separated).
 * Remove that setting to switch it off.
 */
const TEST_CODE = '000000';
/** Wrong codes allowed across a phone's live codes before a new one is needed. */
const MAX_CODE_TRIES = 5;
const testPhones = () =>
  (process.env.RIDER_TEST_PHONES ?? '')
    .split(',')
    .map((p) => phoneKey(p))
    .filter((p) => p.length === 10);

/** Wrong passwords in a row before the login locks, and for how long. */
const MAX_FAILED_LOGINS = 5;
/** A rider can carry this many deliveries at once. */
const MAX_OPEN_JOBS = 3;
const LOCK_MS = 15 * 60_000;

const HAS_ACCOUNT = 'This number already has a Parcela rider account. Log in instead.';

@Injectable()
export class RiderAppService {
  private readonly logger = new Logger(RiderAppService.name);

  constructor(
    @InjectModel(DeliveryRider.name) private readonly riders: Model<DeliveryRiderDocument>,
    @InjectModel(RiderDocumentRecord.name) private readonly docs: Model<RiderDocumentDocument>,
    @InjectModel(RiderOtp.name) private readonly otps: Model<RiderOtpDocument>,
    @InjectModel(RiderSession.name) private readonly sessions: Model<RiderSessionDocument>,
    private readonly ridersService: RidersService,
    private readonly deliveries: DeliveriesService,
    private readonly sms: SmsService,
    private readonly push: PushService,
  ) {}

  /* ------------------------------ sign-up and log-in ------------------------------ */

  async register(dto: RiderRegisterDto) {
    const phone = phoneKey(dto.phone);
    if (!isGhanaPhone(phone)) throw new BadRequestException('Enter a valid phone number.');
    const existing = await this.findByPhone(phone);
    if (existing && (existing.passwordHash || existing.status !== 'applicant')) {
      throw new BadRequestException(HAS_ACCOUNT);
    }
    const fields = {
      name: `${dto.firstName.trim()} ${dto.lastName.trim()}`,
      phone,
      phoneKey: phone,
      area: dto.area.trim(),
      experience: dto.experience,
      bikeOwnership: dto.bikeOwnership,
    };
    if (existing) {
      // Kept aside until the SMS code proves this is the phone's owner.
      await this.riders.updateOne({ riderId: existing.riderId }, { $set: { pendingDetails: fields } });
    } else {
      await this.ridersService.createRider(
        { ...fields, status: 'applicant', source: 'signup', steps: ['details'], updatedBy: 'rider sign-up' },
        HAS_ACCOUNT,
      );
    }
    return this.issueCode(phone);
  }

  /** Log in (or reset a password) with an SMS code. */
  /** The rider forgot their password: flag it for the team and alert them. */
  async askReset(rawPhone: string) {
    const rider = await this.findByPhone(phoneKey(rawPhone));
    if (rider && rider.status !== 'rejected') {
      await this.riders.updateOne({ riderId: rider.riderId }, { $set: { passwordResetRequestedAt: new Date() } });
      this.logger.log(`Rider ${rider.code} asked for a password reset`);
      keepAlive(
        this.push.sendToAll({
          title: `Password reset: ${rider.name}`,
          body: `${rider.code} forgot their password. Open Riders and tap Reset password.`,
          url: '/platform/riders',
        }),
      ).catch(() => undefined);
    }
    return { ok: true };
  }

  async requestCode(rawPhone: string) {
    const phone = phoneKey(rawPhone);
    const rider = await this.findByPhone(phone);
    // Same answer either way, so nobody can test which numbers are riders.
    if (!rider) return { sent: true, devCode: useLocalDevCredentials() ? DEV_CODE : undefined };
    return this.issueCode(phone);
  }

  async verifyCode(rawPhone: string, code: string) {
    const phone = phoneKey(rawPhone);
    if (useLocalDevCredentials() && code === TEST_CODE && testPhones().includes(phone)) {
      // Local testing only (never on the live site): the numbers in RIDER_TEST_PHONES.
      this.logger.warn(`Test code used for ${phone}`);
      await this.otps.updateMany({ phone, used: false }, { $set: { used: true } });
      return this.finishVerify(phone);
    }
    // Any code we sent that is still good works: a late SMS from an earlier request still counts.
    const live = (await this.otps.find({ phone, used: false }).lean<Array<RiderOtp & { createdAt?: Date }>>())
      .filter((o) => new Date(o.expiresAt).getTime() >= Date.now())
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
    const newest = live[0];
    if (!newest) throw new BadRequestException('This code has expired. Ask for a new one.');
    // Count this try before checking it, in one database step, so many guesses sent
    // at once can't all slip in under the limit.
    await this.otps.updateOne({ otpId: newest.otpId }, { $inc: { attempts: 1 } });
    const tries = (await this.otps.find({ phone, used: false }).lean<RiderOtp[]>())
      .filter((o) => new Date(o.expiresAt).getTime() >= Date.now())
      .reduce((n, o) => n + (o.attempts ?? 0), 0);
    if (tries > MAX_CODE_TRIES) throw new BadRequestException('Too many tries. Ask for a new code.');
    const match = live.find((o) => verifySecret(code, o.codeHash));
    if (!match) throw new BadRequestException('That code is not right. Check the SMS and try again.');
    await this.otps.updateMany({ phone, used: false }, { $set: { used: true } });
    return this.finishVerify(phone);
  }

  private async finishVerify(phone: string) {
    const rider = await this.findByPhone(phone);
    if (!rider) throw new NotFoundException('No rider account for this number.');
    const isNew = !rider.phoneVerifiedAt && rider.status === 'applicant';
    const pending = (rider as { pendingDetails?: Record<string, unknown> }).pendingDetails;
    await this.riders.updateOne(
      { riderId: rider.riderId },
      {
        // Details typed again during sign-up take effect only now the code is confirmed.
        $set: { phoneVerifiedAt: new Date(), ...(pending && rider.status === 'applicant' && !rider.passwordHash ? pending : {}) },
        ...(pending ? { $unset: { pendingDetails: '' } } : {}),
      },
    );
    // Their very first code: the number is theirs, so the account is real. Say welcome, once.
    if (isNew) {
      const first = String(pending?.name ?? rider.name).trim().split(/\s+/)[0];
      keepAlive(
        this.sms.sendSms(
          rider.phone,
          `Welcome to Parcela, ${first}! Your rider account is ready. Finish your details in the app and send your application: ${resolvePublicWebUrl()}/ride Need help? Call or WhatsApp 0536353665.`,
        ),
      ).catch(() => undefined);
    }
    return this.startSession(rider.riderId);
  }

  async login(rawPhone: string, password: string) {
    const rider = await this.findByPhone(phoneKey(rawPhone));
    const lockedFor = rider?.loginLockedUntil ? new Date(rider.loginLockedUntil).getTime() - Date.now() : 0;
    if (lockedFor > 0) {
      throw new UnauthorizedException(
        `Too many wrong passwords. Try again in ${Math.ceil(lockedFor / 60_000)} minutes, or tap Forgot password.`,
      );
    }
    // Count the try first, in one database step, so parallel guesses can't skip the lock.
    let tries = 0;
    if (rider) {
      await this.riders.updateOne({ riderId: rider.riderId }, { $inc: { failedLogins: 1 } });
      tries = (await this.findByPhone(phoneKey(rider.phone)))?.failedLogins ?? 1;
    }
    const lockNow = () =>
      this.riders.updateOne(
        { riderId: rider!.riderId },
        { $set: { failedLogins: 0, loginLockedUntil: new Date(Date.now() + LOCK_MS) } },
      );
    if (rider && tries > MAX_FAILED_LOGINS) {
      await lockNow();
      throw new UnauthorizedException('Too many wrong passwords. Try again later, or tap Forgot password.');
    }
    if (!rider?.passwordHash || !verifySecret(password, rider.passwordHash)) {
      if (rider && tries >= MAX_FAILED_LOGINS) await lockNow();
      throw new UnauthorizedException('Phone number or password is not right.');
    }
    {
      await this.riders.updateOne({ riderId: rider.riderId }, { $set: { failedLogins: 0, loginLockedUntil: null } });
    }
    return this.startSession(rider.riderId);
  }

  async setPassword(rider: RiderSource, password: string, currentToken: string) {
    await this.riders.updateOne(
      { riderId: rider.riderId },
      { $set: { passwordHash: hashSecret(password), mustChangePassword: false } },
    );
    // Sign out any other phone that was logged in with the old password.
    const others = (await this.sessions.find({ riderId: rider.riderId }).lean<RiderSession[]>()).filter(
      (s) => s.tokenHash !== sha256(currentToken),
    );
    for (const s of others) await this.sessions.deleteOne({ tokenHash: s.tokenHash });
    return this.me(await this.reload(rider.riderId));
  }

  async resolve(token: string): Promise<RiderSource> {
    const session = await this.sessions.findOne({ tokenHash: sha256(token) }).lean<RiderSession | null>();
    if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
      throw new UnauthorizedException('Please log in again.');
    }
    const rider = await this.riders.findOne({ riderId: session.riderId }).lean<RiderSource | null>();
    if (!rider) throw new UnauthorizedException('Please log in again.');
    const started = new Date((session as RiderSession & { createdAt?: Date }).createdAt ?? 0).getTime();
    if (rider.sessionsValidAfter && started < new Date(rider.sessionsValidAfter).getTime()) {
      throw new UnauthorizedException('Please log in again.');
    }
    if (rider.status === 'suspended' || rider.status === 'rejected') {
      throw new UnauthorizedException('Your rider account is closed. Call Parcela.');
    }
    return rider;
  }

  async logout(token: string) {
    await this.sessions.deleteOne({ tokenHash: sha256(token) });
    return { ok: true };
  }

  /* ------------------------------ application ------------------------------ */

  /** "Go online" / "Go offline" on the rider's home screen. The team sees who is online. */
  async setOnline(rider: RiderSource, online: boolean) {
    if (online && rider.status !== 'active') {
      throw new ForbiddenException('Only approved riders can go online.');
    }
    await this.riders.updateOne({ riderId: rider.riderId }, { $set: { online, onlineAt: new Date() } });
    return this.me(await this.reload(rider.riderId));
  }

  async me(rider: RiderSource) {
    const kinds = (await this.docs.find({ riderId: rider.riderId }).lean<RiderDocumentRecord[]>()).map((d) => d.kind);
    return {
      id: rider.riderId,
      code: rider.code,
      name: rider.name,
      firstName: rider.name.split(/\s+/)[0] ?? rider.name,
      phone: rider.phone,
      area: rider.area,
      status: rider.status,
      source: rider.source ?? 'admin',
      hasPassword: Boolean(rider.passwordHash),
      mustChangePassword: Boolean(rider.mustChangePassword),
      steps: this.openSteps(rider, kinds),
      documents: kinds,
      photo: rider.photo ?? null,
      experience: rider.experience ?? null,
      bikeOwnership: rider.bikeOwnership ?? null,
      dateOfBirth: rider.dateOfBirth ?? null,
      ghanaCard: rider.ghanaCard ?? null,
      licenceNumber: rider.licenceNumber ?? null,
      licenceExpiry: rider.licenceExpiry ?? null,
      bikePlate: rider.bikePlate ?? null,
      bikeModel: rider.bikeModel ?? null,
      insuranceExpiry: rider.insuranceExpiry ?? null,
      roadworthyExpiry: rider.roadworthyExpiry ?? null,
      momoNetwork: rider.momoNetwork ?? null,
      momoNumber: rider.momoNumber ?? null,
      pendingMomoNetwork: rider.pendingMomoNetwork ?? null,
      pendingMomoNumber: rider.pendingMomoNumber ?? null,
      pendingPhoto: rider.pendingPhoto ?? null,
      guarantorName: rider.guarantorName ?? null,
      guarantorPhone: rider.guarantorPhone ?? null,
      guarantorRelation: rider.guarantorRelation ?? null,
      submittedAt: rider.submittedAt ? new Date(rider.submittedAt).toISOString() : null,
      termsAccepted: rider.termsVersion === RIDER_TERMS_VERSION,
      termsVersion: RIDER_TERMS_VERSION,
      termsAcceptedAt: rider.termsAcceptedAt ? new Date(rider.termsAcceptedAt).toISOString() : null,
      reviewNote: rider.reviewNote ?? null,
      policeDueAt: rider.policeDueAt ? new Date(rider.policeDueAt).toISOString() : null,
      bikePhotosDueAt: rider.bikePhotosDueAt ? new Date(rider.bikePhotosDueAt).toISOString() : null,
      online: isOnline(rider),
      rating: await this.deliveries.riderRating(rider.phone),
      createdAt: new Date(rider.createdAt ?? Date.now()).toISOString(),
    };
  }

  /** Someone still applying who did the motorbike step before we asked for photos of the bike does it again. */
  private openSteps(rider: RiderSource, kinds: string[]) {
    const steps = rider.steps ?? [];
    return rider.status === 'applicant' && missingBikePhotos(kinds).length ? steps.filter((s) => s !== 'bike') : steps;
  }

  /** Asks the team to switch payouts to a new MoMo number. Nothing changes until they approve. */
  async requestMomoChange(rider: RiderSource, network: string, number: string) {
    const clean = phoneKey(number);
    if (!/^0\d{9}$/.test(clean)) throw new BadRequestException('Enter a valid MoMo number.');
    await this.riders.updateOne(
      { riderId: rider.riderId },
      { $set: { pendingMomoNetwork: network, pendingMomoNumber: clean, momoChangeRequestedAt: new Date() } },
    );
    this.logger.log(`Rider ${rider.code} asked to change MoMo to ${network}`);
    return this.me(await this.reload(rider.riderId));
  }

  /** A new profile picture. The old one stays on the ID card until the team approves the new one. */
  async requestPhotoChange(rider: RiderSource, image: string) {
    if (rider.status !== 'active' && rider.status !== 'paused') {
      throw new ForbiddenException('You can change your picture once your account is approved.');
    }
    await this.riders.updateOne({ riderId: rider.riderId }, { $set: { pendingPhoto: image, photoChangeRequestedAt: new Date() } });
    keepAlive(
      this.push.sendToAll({
        title: `New profile picture: ${rider.name}`,
        body: `${rider.code} wants to change their picture. Open Riders to check it.`,
        url: `/platform/riders?rider=${rider.riderId}`,
        tag: `photo-${rider.riderId}`,
      }),
    ).catch(() => undefined);
    return this.me(await this.reload(rider.riderId));
  }

  /** A photo for the application or the motorbike. The selfie is also the picture on the ID card. */
  async uploadDocument(rider: RiderSource, kind: RiderDocKind, image: string) {
    if (rider.status === 'rejected' || rider.status === 'suspended') {
      throw new ForbiddenException('Your account cannot be changed. Call Parcela for help.');
    }
    // The face scan is the photo on the ID card, so only an applicant can redo it.
    if (kind === 'selfie' && rider.status !== 'applicant') {
      throw new ForbiddenException('To change your picture, open your profile in the app.');
    }
    const current = await this.docs.findOne({ riderId: rider.riderId, kind }).lean<RiderDocumentRecord | null>();
    const sealed = sealDocument(image);
    if (current) await this.docs.updateOne({ docId: current.docId }, { $set: { image: sealed } });
    else await this.docs.create({ docId: randomUUID(), riderId: rider.riderId, kind, image: sealed });
    // The live selfie becomes the profile photo (on the ID card) when it is small enough.
    if (kind === 'selfie' && image.length <= 280_000) {
      await this.riders.updateOne({ riderId: rider.riderId }, { $set: { photo: image } });
    }
    // A rider who joined before sent the last motorbike photo: the team can check them.
    if (!current && kind.startsWith('bike-') && rider.status !== 'applicant') {
      const kinds = (await this.docs.find({ riderId: rider.riderId }).lean<RiderDocumentRecord[]>()).map((d) => d.kind);
      if (!missingBikePhotos(kinds).length) {
        keepAlive(
          this.push.sendToAll({
            title: `Motorbike photos: ${rider.name}`,
            body: `${rider.code} added all 4 photos. Open Riders to check them.`,
            url: `/platform/riders?rider=${rider.riderId}`,
            tag: `bike-${rider.riderId}`,
          }),
        ).catch(() => undefined);
      }
    }
    return { kind, saved: true };
  }

  async saveStep(rider: RiderSource, step: RiderStep, raw: Record<string, string> = {}) {
    if (rider.status !== 'applicant') {
      throw new ForbiddenException('Your application was already sent. Call Parcela to change it.');
    }
    const spec = STEP_SPEC[step];
    const set: Record<string, string> = {};
    const empty = spec.fields.filter((key) => !String(raw[key] ?? '').trim());
    if (empty.length) throw new BadRequestException(stillNeeded(empty));
    for (const key of [...spec.fields, ...(spec.optional ?? [])]) {
      const value = String(raw[key] ?? '').trim();
      if (!value) continue;
      const problem = FIELD_RULES[key]?.(value);
      if (problem) throw new BadRequestException(problem);
      set[key] =
        key === 'ghanaCard' || key === 'bikePlate' || key === 'licenceNumber'
          ? value.toUpperCase()
          : key === 'momoNumber' || key === 'guarantorPhone'
            ? phoneKey(value)
            : value.slice(0, 120);
    }
    if (spec.docs.length) {
      const have = new Set(
        (await this.docs.find({ riderId: rider.riderId }).lean<RiderDocumentRecord[]>()).map((d) => d.kind),
      );
      const missing = spec.docs.filter((k) => !have.has(k));
      if (missing.length) throw new BadRequestException(stillNeeded(missing));
    }
    const steps = Array.from(new Set([...(rider.steps ?? []), step]));
    await this.riders.updateOne({ riderId: rider.riderId }, { $set: { ...set, steps } });
    return this.me(await this.reload(rider.riderId));
  }

  /** The rider ticked "I accept the rider terms". Saved with the version and time. */
  async acceptTerms(rider: RiderSource, version: string) {
    if (version !== RIDER_TERMS_VERSION) {
      throw new BadRequestException('The rider terms have changed. Close the app, open it again and read the new terms.');
    }
    await this.riders.updateOne(
      { riderId: rider.riderId },
      { $set: { termsVersion: RIDER_TERMS_VERSION, termsAcceptedAt: new Date() } },
    );
    this.logger.log(`Rider ${rider.code} accepted rider terms ${RIDER_TERMS_VERSION}`);
    return this.me(await this.reload(rider.riderId));
  }

  async submit(rider: RiderSource) {
    if (rider.status !== 'applicant') return this.me(rider);
    const kinds = (await this.docs.find({ riderId: rider.riderId }).lean<RiderDocumentRecord[]>()).map((d) => d.kind);
    const done = this.openSteps(rider, kinds);
    const missing = RIDER_STEPS.filter((s) => !done.includes(s));
    if (missing.length) throw new BadRequestException('Finish every step before you send your application.');
    if (rider.termsVersion !== RIDER_TERMS_VERSION) {
      throw new BadRequestException('Read and accept the rider terms before you send your application.');
    }
    await this.riders.updateOne(
      { riderId: rider.riderId },
      { $set: { status: 'pending', submittedAt: new Date(), consentAt: new Date() }, $unset: { reviewNote: 1 } },
    );
    const firstName = rider.name.split(/\s+/)[0];
    keepAlive(
      Promise.all([
        this.sms.sendSms(
          rider.phone,
          `Parcela: thanks ${firstName}, we got your rider application. We'll check it in 1 to 3 working days and call you.`,
        ),
        this.push.sendToAll({
          title: 'New rider application',
          body: `${rider.name} · ${rider.area}. Open Riders to review.`,
          url: '/platform/riders',
          tag: `rider-${rider.riderId}`,
        }),
      ]),
    ).catch((err) => this.logger.error(`Application alerts failed: ${String(err)}`));
    return this.me(await this.reload(rider.riderId));
  }

  /* ------------------------------ orders ------------------------------ */

  /** Orders the team assigned to this rider (matched by phone number). */
  async orders(rider: RiderSource) {
    const key = phoneKey(rider.phone);
    const all = await this.deliveries.list();
    return all
      .filter((o) => o.riderPhone && phoneKey(o.riderPhone) === key)
      .map((o) => ({
        id: o.id,
        reference: o.reference,
        status: o.status,
        businessName: o.businessName,
        businessPhone: o.businessPhone,
        pickupArea: o.pickupArea,
        pickupAddress: o.pickupAddress,
        pickupCode: o.pickupCode,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        dropoffArea: o.dropoffArea,
        dropoffAddress: o.dropoffAddress,
        item: o.item,
        size: o.size,
        notes: o.notes,
        price: o.price ?? o.estimateHigh ?? null,
        goodsAmount: o.collectGoods ? (o.goodsAmount ?? null) : null,
        amountDue: o.price ? o.amountDue : null,
        paymentStatus: o.paymentStatus,
        payChoice: o.payChoice ?? null,
        paymentMethod: o.paymentMethod,
        payLink: o.payLink,
        // The customer paid the business: the rider collects nothing.
        businessCollects: o.businessCollects,
        riderShare: o.riderShare,
        confirmed: Boolean(o.deliveryConfirmedAt),
        riderAssignedAt: o.riderAssignedAt,
        timeline: o.timeline,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      }));
  }

  /** At the door: the customer pays by MoMo/card from an SMS link. */
  /** New deliveries an online rider can accept, in their city, minus ones they declined. */
  async offers(rider: RiderSource) {
    if (!isOnline(rider)) return [];
    const city = this.deliveries.riderCity(rider.area);
    const { commissionPercent } = await this.deliveries.getSettings();
    return (await this.deliveries.openOffers())
      .filter(
        (o) =>
          (o.offerOnlyTo ? o.offerOnlyTo === rider.riderId : this.deliveries.offeredTo(o, city)) &&
          !(o.declinedBy ?? []).includes(rider.riderId),
      )
      .map((o) => {
        const fee = o.price ?? o.estimateHigh ?? null;
        return {
          id: o.orderId,
          reference: o.reference,
          businessName: o.businessName,
          pickupArea: o.pickupArea,
          pickupAddress: o.pickupAddress,
          dropoffArea: o.dropoffArea,
          dropoffAddress: o.dropoffAddress,
          item: o.item,
          size: o.size,
          notes: o.notes ?? null,
          payChoice: o.payChoice ?? null,
          businessCollects: Boolean(o.businessCollects),
          // What the rider keeps (90%), from the price or the website estimate.
          earning: fee == null ? null : Math.round(fee * (100 - commissionPercent)) / 100,
          priceConfirmed: o.price != null,
          createdAt: new Date(o.createdAt ?? Date.now()).toISOString(),
        };
      });
  }

  async acceptOffer(rider: RiderSource, orderId: string) {
    if (rider.status !== 'active') throw new ForbiddenException('Your account is not active.');
    if (!isOnline(rider)) throw new ForbiddenException('Go online first to take deliveries.');
    const open = (await this.orders(rider)).filter((o) => o.status !== 'delivered' && o.status !== 'cancelled');
    if (open.length >= MAX_OPEN_JOBS) {
      throw new BadRequestException(`Finish your ${open.length} open deliveries before taking another.`);
    }
    // Only a delivery actually offered to this rider (their city, recent, not declined).
    if (!(await this.offers(rider)).some((o) => o.id === orderId)) {
      throw new BadRequestException('This delivery is no longer available.');
    }
    await this.deliveries.claimForRider(orderId, { riderId: rider.riderId, name: rider.name, phone: rider.phone, code: rider.code });
    return this.orders(rider);
  }

  async declineOffer(rider: RiderSource, orderId: string) {
    await this.deliveries.declineOffer(orderId, rider.riderId);
    return { ok: true };
  }

  async sendPayLink(rider: RiderSource, orderId: string) {
    if (rider.status !== 'active') throw new ForbiddenException('Your account is not active.');
    const mine = (await this.orders(rider)).find((o) => o.id === orderId);
    if (!mine) throw new NotFoundException('This order is not assigned to you.');
    const row = await this.deliveries.sendPayLink(orderId, `rider ${rider.code}`);
    return { sent: row.smsSent, link: row.payLink };
  }

  async updateOrderStatus(rider: RiderSource, orderId: string, status: 'picked_up' | 'delivered') {
    if (rider.status !== 'active') throw new ForbiddenException('Your account is not active.');
    const mine = (await this.orders(rider)).find((o) => o.id === orderId);
    if (!mine) throw new NotFoundException('This order is not assigned to you.');
    const allowed =
      (status === 'picked_up' && (mine.status === 'new' || mine.status === 'confirmed')) ||
      (status === 'delivered' && mine.status === 'picked_up');
    if (!allowed) throw new BadRequestException('This order cannot move to that step now.');
    await this.deliveries.updateStatus(orderId, status, `rider ${rider.code}`);
    return (await this.orders(rider)).find((o) => o.id === orderId);
  }

  /* ------------------------------ helpers ------------------------------ */

  private async issueCode(phone: string) {
    const since = Date.now() - 60 * 60_000;
    const recent = (await this.otps.find({ phone }).lean<Array<RiderOtp & { createdAt?: Date }>>()).filter(
      (o) => new Date(o.createdAt ?? 0).getTime() >= since,
    ).length;
    if (recent >= 5) throw new BadRequestException('Too many codes. Wait an hour, or call Parcela.');
    const dev = useLocalDevCredentials();
    const code = dev ? DEV_CODE : String(randomInt(100000, 1000000));
    await this.otps.create({
      otpId: randomUUID(),
      phone,
      codeHash: hashSecret(code),
      expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000),
    });
    const sent = await this.sms.sendSms(
      phone,
      `Parcela: your rider code is ${code}. It expires in ${OTP_MINUTES} minutes. Don't share it with anyone.`,
    );
    if (!sent) throw new BadRequestException("We couldn't send the SMS. Try again in a minute.");
    return { sent: true, devCode: dev ? code : undefined };
  }

  private async startSession(riderId: string) {
    const token = randomBytes(32).toString('base64url');
    await this.sessions.create({
      tokenHash: sha256(token),
      riderId,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
    });
    return { token, rider: await this.me(await this.reload(riderId)) };
  }

  private async reload(riderId: string) {
    const rider = await this.riders.findOne({ riderId }).lean<RiderSource | null>();
    if (!rider) throw new NotFoundException('Rider not found.');
    return rider;
  }

  private findByPhone(phone: string) {
    return findRiderByPhone<RiderSource>(this.riders, phone);
  }
}
