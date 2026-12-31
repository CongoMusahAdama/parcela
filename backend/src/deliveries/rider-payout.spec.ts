/** Paid + delivered + confirmed by the team = the rider's 90% goes to their MoMo by itself, once. */
/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { WalletService } from './wallet.service';

jest.mock('@nestjs/mongoose', () => {
  const noop = () => () => undefined;
  const schema = new Proxy({}, { get: () => () => schema });
  return { Prop: noop, Schema: noop, InjectModel: noop, SchemaFactory: { createForClass: () => schema } };
});

type Doc = Record<string, any>;

function table(rows: Doc[], unique?: string) {
  const hit = (q: Doc) => (r: Doc) => Object.entries(q).every(([k, v]) => r[k] === v);
  return {
    rows,
    find: (q: Doc = {}) => ({ lean: async () => rows.filter(hit(q)).map((r) => ({ ...r })) }),
    findOne: (q: Doc) => ({ lean: async () => { const r = rows.find(hit(q)); return r ? { ...r } : null; } }),
    exists: async (q: Doc) => rows.some(hit(q)),
    create: async (d: Doc) => {
      if (unique && rows.some((r) => r[unique] === d[unique])) throw Object.assign(new Error('E11000'), { code: 11000 });
      rows.push({ createdAt: new Date(), ...d });
      return d;
    },
    updateOne: async (q: Doc, u: Doc) => {
      const r = rows.find(hit(q));
      if (r) Object.assign(r, u.$set);
      return { modifiedCount: r ? 1 : 0 };
    },
  };
}

function setup(order: Doc, transferFails = false) {
  const sent: Doc[] = [];
  const orders = table([{ orderId: 'o1', reference: 'PD-SAMPLE', status: 'delivered', riderPhone: '0240000001', price: 30, payChoice: 'online', deliveryConfirmedAt: new Date(), pickupArea: 'A', dropoffArea: 'B', ...order }]);
  const entries = table([], 'key');
  const riders = table([{ riderId: 'r1', code: 'PR-0001', name: 'Kofi', phone: '0240000001', phoneKey: '0240000001', status: 'active', momoNetwork: 'MTN', momoNumber: '0240000001' }]);
  const paystack = {
    enabled: true,
    readCode: () => null,
    tagCode: (c: string) => c,
    createRecipient: async () => 'RCP_1',
    transfer: async (t: Doc) => {
      if (transferFails) throw new Error('Your balance is not enough');
      sent.push(t);
      return { status: 'success', transfer_code: 'TRF_1' };
    },
  };
  const alerts: string[] = [];
  const quiet = { sendSms: async () => true, sendToRider: async () => 0, sendToAll: async (p: Doc) => alerts.push(p.title) };
  const wallet = new (WalletService as any)(entries, riders, orders, table([]), paystack, quiet, quiet, {}) as WalletService;
  return { wallet, orders, sent, alerts };
}

describe('automatic rider payout', () => {
  it('sends 90% to the rider when the paid parcel is delivered, and only once', async () => {
    const { wallet, sent } = setup({ paymentStatus: 'paid' });
    await wallet.creditDelivery('o1');
    await wallet.creditDelivery('o1');
    expect(sent.map((t) => t.amount)).toEqual([27]);
    expect((await wallet.summary('r1')).balance).toBe(0);
  });

  it('waits for the customer to pay, then sends', async () => {
    const { wallet, orders, sent } = setup({ paymentStatus: 'unpaid' });
    await wallet.creditDelivery('o1');
    expect(sent).toHaveLength(0);
    orders.rows[0]!.paymentStatus = 'paid';
    await wallet.creditDelivery('o1');
    expect(sent.map((t) => t.amount)).toEqual([27]);
  });

  it('sends nothing before the parcel is delivered', async () => {
    const { wallet, sent } = setup({ paymentStatus: 'paid', status: 'picked_up' });
    await wallet.creditDelivery('o1');
    expect(sent).toHaveLength(0);
  });

  it('pays nothing on the rider\'s tap alone: the team confirms with the customer first', async () => {
    const { wallet, orders, sent } = setup({ paymentStatus: 'paid', deliveryConfirmedAt: null });
    await wallet.creditDelivery('o1');
    await wallet.autoPayoutAll();
    expect(sent).toHaveLength(0);
    expect((await wallet.summary('r1')).balance).toBe(0);
    expect(await wallet.payoutState('o1')).toBe('waiting-payment');
    orders.rows[0]!.deliveryConfirmedAt = new Date();
    await wallet.creditDelivery('o1');
    expect(sent.map((t) => t.amount)).toEqual([27]);
    expect(await wallet.payoutState('o1')).toBe('sent');
  });

  it('records cash the rider holds before the team confirms', async () => {
    const { wallet, sent } = setup({ paymentStatus: 'paid', cashWithRider: true, deliveryConfirmedAt: null });
    await wallet.creditDelivery('o1');
    expect((await wallet.summary('r1')).cashOwed).toBe(30);
    expect(sent).toHaveLength(0);
  });

  it('shares only the delivery fee, never the price of the goods', async () => {
    const { wallet, sent } = setup({ paymentStatus: 'paid', collectGoods: true, goodsAmount: 200 });
    await wallet.creditDelivery('o1');
    expect(sent.map((t) => t.amount)).toEqual([27]);
  });

  it('keeps the money in the wallet and tells the team when Paystack cannot send it', async () => {
    const { wallet, sent, alerts } = setup({ paymentStatus: 'paid' }, true);
    await wallet.creditDelivery('o1');
    expect(sent).toHaveLength(0);
    expect((await wallet.summary('r1')).balance).toBe(27);
    expect(alerts).toEqual(['Kofi was not paid GHS 27']);
  });
});
