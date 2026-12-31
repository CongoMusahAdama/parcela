/** A rider's new profile picture: used only after the team approves it. */
/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { RidersService } from './riders.service';
import { RiderAppService } from './rider-app.service';

jest.mock('@nestjs/mongoose', () => {
  const noop = () => () => undefined;
  const schema = new Proxy({}, { get: () => () => schema });
  return { Prop: noop, Schema: noop, InjectModel: noop, SchemaFactory: { createForClass: () => schema } };
});

type Doc = Record<string, any>;

function setup(status = 'active') {
  const row: Doc = { riderId: 'r', code: 'PR-0001', name: 'Kofi Test', phone: '0240000001', status, photo: 'old', createdAt: new Date(), updatedAt: new Date() };
  const pushes: string[] = [];
  const texts: string[] = [];
  const shared = {
    logger: { log: () => undefined },
    riders: { updateOne: async (_q: Doc, u: Doc) => void Object.assign(row, u.$set), findOne: () => ({ lean: async () => row }) },
    push: { sendToAll: async (p: Doc) => void pushes.push(p.title) },
    sms: { sendSms: async (_to: string, text: string) => (texts.push(text), true) },
    findRaw: async () => row,
    reload: async () => row,
    me: async (r: Doc) => r,
  };
  const app = Object.assign(Object.create(RiderAppService.prototype), shared) as RiderAppService;
  const team = Object.assign(Object.create(RidersService.prototype), shared) as RidersService;
  const send = (image: string) => app.requestPhotoChange(row as any, image);
  const at = () => (row.photoChangeRequestedAt as Date).toISOString();
  return { row, pushes, texts, team, send, at };
}

describe('a rider changes the profile picture', () => {
  it('keeps the old picture and tells the team', async () => {
    const { row, pushes, send } = setup();
    await send('new');
    expect(row).toMatchObject({ photo: 'old', pendingPhoto: 'new' });
    expect(pushes).toEqual(['New profile picture: Kofi Test']);
  });

  it('uses the new picture once approved', async () => {
    const { row, texts, team, send, at } = setup();
    await send('new');
    await team.decidePhoto('r', 'approve', at(), 'team');
    expect(row).toMatchObject({ photo: 'new', pendingPhoto: null });
    expect(texts[0]).toContain('approved');
    await expect(team.decidePhoto('r', 'approve', 'x', 'team')).rejects.toThrow('no new picture');
  });

  it('keeps the old picture when declined', async () => {
    const { row, team, send, at } = setup();
    await send('new');
    await team.decidePhoto('r', 'decline', at(), 'team');
    expect(row).toMatchObject({ photo: 'old', pendingPhoto: null });
  });

  it('does not approve a picture the team has not seen', async () => {
    const { row, team, send } = setup();
    await send('new');
    await expect(team.decidePhoto('r', 'approve', '2020-01-01T00:00:00.000Z', 'team')).rejects.toThrow('newer picture');
    expect(row.photo).toBe('old');
  });

  it('is only for approved riders', async () => {
    for (const status of ['applicant', 'pending', 'suspended', 'rejected']) await expect(setup(status).send('new')).rejects.toThrow('once your account is approved');
  });
});
