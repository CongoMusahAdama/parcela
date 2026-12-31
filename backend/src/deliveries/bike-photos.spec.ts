/** Photos of the motorbike: new riders must add them, riders who joined before get 3 working days. */
/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { RidersService } from './riders.service';
import { RiderAppService } from './rider-app.service';
import { BIKE_PHOTOS, workingDaysAfter } from './bike-photos';

jest.mock('@nestjs/mongoose', () => {
  const noop = () => () => undefined;
  const schema = new Proxy({}, { get: () => () => schema });
  return { Prop: noop, Schema: noop, InjectModel: noop, SchemaFactory: { createForClass: () => schema } };
});

type Doc = Record<string, any>;
const day = (d: Date) => d.toISOString().slice(0, 10);

function team(riders: Doc[], docs: Doc[] = [], smsWorks = true) {
  const texts: string[] = [];
  const service = Object.assign(Object.create(RidersService.prototype), {
    logger: { log: () => undefined },
    riders: {
      find: () => ({ sort: () => ({ lean: async () => riders }) }),
      updateOne: async (q: Doc, u: Doc) => void Object.assign(riders.find((r) => r.riderId === q.riderId)!, u.$set),
    },
    docs: { find: () => ({ select: () => ({ lean: async () => docs }) }) },
    sms: { enabled: true, sendSms: async (_to: string, text: string) => (smsWorks && texts.push(text), smsWorks) },
    push: { sendToRider: async () => 0 },
  }) as RidersService;
  return { service, texts };
}
const rider = (riderId: string, more: Doc = {}): Doc => ({ riderId, code: riderId, name: `${riderId} Test`, phone: '0240000001', status: 'active', steps: [], ...more });
const allPhotos = (riderId: string) => BIKE_PHOTOS.map((kind) => ({ riderId, kind }));

describe('3 working days', () => {
  it('skips weekends and public holidays', () => {
    expect(day(workingDaysAfter(new Date('2026-12-31T10:00:00Z'), 3))).toBe('2027-01-06');
    expect(day(workingDaysAfter(new Date('2027-01-11T10:00:00Z'), 3))).toBe('2027-01-14');
    expect(day(workingDaysAfter(new Date('2027-01-14T10:00:00Z'), 3))).toBe('2027-01-19');
  });
});

describe('asking riders who joined before', () => {
  it('texts only riders without all 4 photos, and only once', async () => {
    const rows = [rider('None'), rider('Some'), rider('Done'), rider('Closed', { status: 'suspended' }), rider('Starting', { status: 'applicant' })];
    const { service, texts } = team(rows, [{ riderId: 'Some', kind: 'bike-front' }, ...allPhotos('Done')]);
    expect((await service.askBikePhotos('team')).reached.sort()).toEqual(['None Test', 'Some Test']);
    expect(rows[0].bikePhotosDueAt).toBeInstanceOf(Date);
    expect((await service.askBikePhotos('team')).reached).toEqual([]);
    expect(texts).toHaveLength(2);
  });

  it('reminds a rider whose time is up', async () => {
    const past = new Date(Date.now() - 2 * 86_400_000);
    const { service, texts } = team([rider('Late', { bikePhotosDueAt: past, bikePhotosAskedAt: new Date(Date.now() - 6 * 86_400_000) })]);
    await service.askBikePhotos('team');
    expect(texts[0]).toContain('were due on');
  });

  it('does not start the time when nothing was delivered', async () => {
    const rows = [rider('Off')];
    const { service } = team(rows, [], false);
    expect((await service.askBikePhotos('team')).notReached).toEqual(['Off Test']);
    expect(rows[0].bikePhotosDueAt).toBeNull();
  });
});

describe('in the rider app', () => {
  const steps = ['details', 'ghana-card', 'licence', 'bike', 'momo', 'guarantor', 'face'];
  const app = (docs: Doc[], pushes: string[] = []) =>
    Object.assign(Object.create(RiderAppService.prototype), {
      docs: {
        find: () => ({ lean: async () => docs }),
        findOne: (q: Doc) => ({ lean: async () => docs.find((d) => d.kind === q.kind) ?? null }),
        create: async (d: Doc) => void docs.push(d),
        updateOne: async () => undefined,
      },
      push: { sendToAll: async (p: Doc) => void pushes.push(p.title) },
    });

  it('does not take an application without the 4 photos', async () => {
    await expect(app([]).submit(rider('A', { status: 'applicant', steps }))).rejects.toThrow('Finish every step');
  });

  it('tells the team once, when the last photo is in', async () => {
    const pushes: string[] = [];
    const a = app([], pushes);
    for (const kind of [...BIKE_PHOTOS, 'bike-front']) await a.uploadDocument(rider('Kofi'), kind, 'data:image/jpeg;base64,AAAA');
    expect(pushes).toEqual(['Motorbike photos: Kofi Test']);
  });
});
