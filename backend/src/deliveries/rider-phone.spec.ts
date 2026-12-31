/** One phone number = one rider account, however it is typed and however fast it is sent. */
/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { RidersService } from './riders.service';
import { RiderAppService } from './rider-app.service';
import { MISSING_LABEL, STEP_SPEC, phoneKey } from './rider-steps';

jest.mock('@nestjs/mongoose', () => {
  const noop = () => () => undefined;
  const schema = new Proxy({}, { get: () => () => schema });
  return { Prop: noop, Schema: noop, InjectModel: noop, SchemaFactory: { createForClass: () => schema } };
});

type Doc = Record<string, any>;
const pause = () => new Promise((r) => setTimeout(r, 1));

/** A rider table that refuses a second phoneKey or code, as the database does. */
function setup() {
  const rows: Doc[] = [];
  const has = (q: Doc) => (r: Doc) => Object.entries(q).every(([k, v]) => r[k] === v);
  const clash = (d: Doc) => rows.some((r) => r !== d && (r.phoneKey === d.phoneKey || r.code === d.code));
  const duplicate = () => Object.assign(new Error('E11000'), { code: 11000 });
  const riders: any = {
    findOne: (q: Doc) => ({ lean: async () => (await pause(), rows.find(has(q)) ?? null) }),
    find: () => ({ lean: async () => [...rows] }),
    exists: async (q: Doc) => rows.some(has(q)),
    countDocuments: async () => rows.length,
    create: async (d: Doc) => {
      await pause();
      if (clash(d)) throw duplicate();
      rows.push(d);
      return d;
    },
    updateOne: async (q: Doc, u: Doc) => {
      const row = rows.find(has(q));
      if (row && clash(Object.assign({}, row, u.$set)) && u.$set.phoneKey !== row.phoneKey) throw duplicate();
      if (row) Object.assign(row, u.$set);
    },
  };
  const none: any = {};
  const service = new (RidersService as any)(riders, none, none, none, none, none, none, none) as RidersService;
  const app = new (RiderAppService as any)(riders, none, none, none, service, none, none, none) as RiderAppService;
  (app as any).issueCode = async () => ({ sent: true });
  (service as any).riders = riders;
  const join = (phone: string) =>
    app.register({ firstName: 'Ama', lastName: 'Test', phone, area: 'Anaji', experience: '1', bikeOwnership: 'own' } as any);
  return { rows, service, join };
}

describe('welcome SMS', () => {
  const verify = async (rider: Doc) => {
    const sms: string[] = [];
    const app = Object.assign(Object.create(RiderAppService.prototype), {
      findByPhone: async () => rider,
      riders: { updateOne: async (_q: Doc, u: Doc) => void Object.assign(rider, u.$set) },
      sms: { sendSms: async (_to: string, text: string) => (sms.push(text), true) },
      startSession: async () => ({}),
    });
    await app.finishVerify('0531234567');
    await app.finishVerify('0531234567');
    return sms;
  };

  it('goes out once, when a new rider confirms their number', async () => {
    const sms = await verify({ riderId: 'r1', name: 'Ama Test', phone: '0531234567', status: 'applicant' });
    expect(sms).toHaveLength(1);
    expect(sms[0]).toMatch(/^Welcome to Parcela, Ama!/);
  });

  it('is not sent to riders who only ask for a new password', async () => {
    expect(await verify({ riderId: 'r1', name: 'Ama Test', phone: '0531234567', status: 'active' })).toHaveLength(0);
  });
});

describe('one phone number, one rider account', () => {
  it('reads every way of typing a number as the same number', () => {
    for (const p of ['0531234567', '531234567', '233531234567', '+233 53 123 4567', '+2330531234567', '00233531234567']) {
      expect(phoneKey(p)).toBe('0531234567');
    }
  });

  it('keeps one account when the same sign-up is sent many times at once', async () => {
    const { rows, join } = setup();
    const res = await Promise.allSettled(Array.from({ length: 8 }, () => join('0531234567')));
    expect(rows).toHaveLength(1);
    const failed = res.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(failed.length).toBeGreaterThan(0);
    for (const f of failed) expect(f.reason.message).toContain('already has a Parcela rider account');
  });

  it('refuses a number that already has a finished, paused or rejected account', async () => {
    for (const status of ['pending', 'active', 'paused', 'suspended', 'rejected']) {
      const { rows, join } = setup();
      await join('0531234567');
      rows[0].status = status;
      await expect(join('+233531234567')).rejects.toThrow('Log in instead');
      expect(rows).toHaveLength(1);
    }
  });

  it('gives different people who join together their own rider numbers', async () => {
    const { rows, join } = setup();
    await Promise.all([join('0531234567'), join('0531234568'), join('0531234569')]);
    expect(new Set(rows.map((r) => r.code)).size).toBe(3);
  });

  it('stops the team adding or changing a rider to a used number', async () => {
    const { rows, service, join } = setup();
    await join('0531234567');
    await join('0240000001');
    await expect(service.create({ name: 'B', phone: '531234567', area: 'X' } as any, 'team')).rejects.toThrow('already exists');
    await expect(service.update(rows[1].riderId, { phone: '531234567' } as any, 'team')).rejects.toThrow('already exists');
    expect(rows[1].phoneKey).toBe('0240000001');
  });
});

describe('saving an application step', () => {
  it('says exactly which boxes are missing', async () => {
    const app = new (RiderAppService as any)({}, {}, {}, {}, {}, {}, {}, {}) as RiderAppService;
    const rider = { riderId: 'r1', status: 'applicant' } as any;
    const save = app.saveStep(rider, 'bike', { bikePlate: 'M-26-GR 1', insuranceExpiry: '2027-03-15', roadworthyExpiry: '' });
    await expect(save).rejects.toThrow('Still needed: roadworthy expiry date (type it like 15/03/2027).');
  });

  it('has a plain name for every box and photo', () => {
    for (const s of Object.values(STEP_SPEC)) for (const k of [...s.fields, ...s.docs]) expect(MISSING_LABEL[k]).toBeTruthy();
  });
});
