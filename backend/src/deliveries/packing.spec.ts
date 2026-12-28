/**
 * "Business collects all" orders: no rider alert or offer until the business
 * presses "Packed, call rider", no payment link, and the rider collects nothing.
 */
/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { Query } from 'mingo';
import { DeliveriesService } from './deliveries.service';

// The schemas only matter to a real database: skip building them here.
jest.mock('@nestjs/mongoose', () => {
  const noop = () => () => undefined;
  const schema = new Proxy({}, { get: () => () => schema });
  return {
    Prop: noop,
    Schema: noop,
    InjectModel: noop,
    SchemaFactory: { createForClass: () => schema },
  };
});

type Doc = Record<string, any>;

/** Just enough of a Mongoose model, kept in memory. */
function fakeModel(rows: Doc[] = []) {
  const match = (q: Doc) => rows.filter((r) => new Query(q).test(r));
  const lean = <T>(v: T) => ({
    lean: () => Promise.resolve(v),
    sort: () => ({ limit: () => ({ lean: () => Promise.resolve(v) }) }),
  });
  return {
    rows,
    create: async (d: Doc) => {
      const doc = {
        paymentStatus: 'unpaid',
        createdAt: new Date(),
        updatedAt: new Date(),
        ...d,
      };
      rows.push(doc);
      return doc;
    },
    find: (q: Doc = {}) => lean(match(q)),
    findOne: (q: Doc = {}) => lean(match(q)[0] ?? null),
    updateOne: async (q: Doc, u: Doc) => {
      const r = match(q)[0];
      if (r) Object.assign(r, u.$set ?? {});
      return { matchedCount: r ? 1 : 0, modifiedCount: r ? 1 : 0 };
    },
    countDocuments: async (q: Doc = {}) => match(q).length,
    exists: async (q: Doc = {}) => (match(q).length ? { _id: 1 } : null),
    deleteOne: async (q: Doc) => {
      const r = match(q)[0];
      if (r) rows.splice(rows.indexOf(r), 1);
      return { deletedCount: r ? 1 : 0 };
    },
    deleteMany: async (q: Doc) => {
      const gone = match(q);
      for (const r of gone) rows.splice(rows.indexOf(r), 1);
      return { deletedCount: gone.length };
    },
  };
}

function setup(paymentMode: string, riderCall?: string) {
  const orders = fakeModel();
  const riders = fakeModel([
    {
      riderId: 'r1',
      phone: '0240000001',
      online: true,
      onlineAt: new Date(),
      area: 'Anaji',
      status: 'active',
    },
    {
      riderId: 'r2',
      phone: '0240000002',
      online: true,
      onlineAt: new Date(),
      area: 'Kaneshie, Accra',
      status: 'active',
    },
  ]);
  const businesses = fakeModel([
    { businessId: 'b1', name: 'HOLYVERSE', phone: '0241112222', paymentMode, riderCall },
  ]);
  const riderPushes: string[] = [];
  const sms: string[] = [];
  const service = new DeliveriesService(
    orders as any,
    fakeModel([]) as any,
    fakeModel([]) as any,
    riders as any,
    businesses as any,
    {} as any,
    {
      sendSms: async (_to: string, text: string) => (sms.push(text), true),
    } as any,
    { get: () => undefined } as any,
    {
      sendToAll: async () => 1,
      sendToRider: async (_k: string, p: { tag: string }) => (
        riderPushes.push(p.tag),
        1
      ),
    } as any,
    {} as any,
    { enabled: true } as any,
  );
  return { service, orders, riderPushes, sms };
}

const order = {
  businessName: 'HOLYVERSE',
  businessPhone: '0241112222',
  pickupArea: 'Market Circle',
  pickupAddress: 'Shop 3',
  customerName: 'Esi Mensah',
  customerPhone: '0559031124',
  dropoffArea: 'Anaji',
  dropoffAddress: 'Blue gate',
  item: 'Dress',
  size: 'small' as const,
  payChoice: 'on-delivery' as const,
};

const settle = () => new Promise((r) => setTimeout(r, 20));

describe('business collects all', () => {
  it('holds the order from riders until it is packed', async () => {
    const { service, orders, riderPushes, sms } = setup('business-collects', 'packed');
    const created = await service.create(order, {
      source: 'team',
      businessId: 'b1',
    });
    await settle();
    const saved = orders.rows[0];
    expect(saved.businessCollects).toBe(true);
    expect(saved.waitForPacking).toBe(true);
    expect(saved.payChoice).toBeUndefined();
    expect(riderPushes).toHaveLength(0);
    expect(sms.some((t) => t.includes(`/packed/${saved.packToken}`))).toBe(
      true,
    );
    expect(await service.openOffers()).toHaveLength(0);

    const page = await service.packingByToken(saved.packToken);
    expect(page.reference).toBe(created.reference);
    expect(page.packedAt).toBeNull();

    await service.packByToken(saved.packToken);
    await settle();
    expect(riderPushes).toEqual([`offer-${created.reference}`]);
    expect(await service.openOffers()).toHaveLength(1);

    // Pressing again doesn't alert riders twice.
    const again = await service.markPacked(saved.orderId, 'team');
    await settle();
    expect(again.already).toBe(true);
    expect(riderPushes).toHaveLength(1);
  });

  it('never sends the customer a payment link and shows nothing to pay', async () => {
    const { service, orders } = setup('business-collects');
    const created = await service.create(order, {
      source: 'team',
      businessId: 'b1',
    });
    orders.rows[0].price = 30;
    await expect(
      service.sendPayLink(orders.rows[0].orderId, 'team'),
    ).rejects.toThrow(/paid HOLYVERSE/);
    const track = await service.track(created.reference);
    expect(track.paidToBusiness).toBe(true);
    expect(track.price).toBeNull();
  });

  it('a website can mark only its own orders packed', async () => {
    const { service } = setup('business-collects');
    const created = await service.create(order, {
      source: 'website',
      businessId: 'b1',
    });
    await expect(
      service.packForBusiness('someone-else', created.reference),
    ).rejects.toThrow(/No order of yours/);
    const done = await service.packForBusiness(
      'b1',
      created.reference.toLowerCase(),
    );
    expect(done.alreadyPacked).toBe(false);
    expect(done.packedAt).not.toBeNull();
  });

  it('a business set to "straight away" alerts riders at once', async () => {
    const { service, orders, riderPushes } = setup('fee-only', 'now');
    await service.create(order, { source: 'team', businessId: 'b1' });
    await settle();
    expect(orders.rows[0].waitForPacking).toBeUndefined();
    expect(riderPushes).toHaveLength(1);
    expect(await service.openOffers()).toHaveLength(1);
  });

  it('Accra orders wait until the team ticks Arrived at the pickup point', async () => {
    const { service, orders, riderPushes, sms } = setup('fee-only');
    const created = await service.create(
      { ...order, pickupArea: 'Spintex, Accra', dropoffArea: 'Osu, Accra' },
      { source: 'team', businessId: 'b1' },
    );
    await settle();
    const saved = orders.rows[0];
    expect(saved.holdFor).toBe('at-pickup');
    expect(riderPushes).toHaveLength(0);
    expect(sms.some((t) => t.includes('bring it to our pickup point: Kaneshie, Accra'))).toBe(true);

    // Packed and on the way: still nothing for riders.
    await service.markPacked(saved.orderId, 'business');
    await settle();
    expect(riderPushes).toHaveLength(0);
    expect(await service.openOffers()).toHaveLength(0);

    // The team ticks Arrived: riders are alerted and collect at the pickup point.
    const { row } = await service.markArrived(saved.orderId, 'team');
    await settle();
    expect(riderPushes).toEqual([`offer-${created.reference}`]);
    expect(await service.openOffers()).toHaveLength(1);
    expect(row.pickupArea).toBe('Kaneshie, Accra');
    expect(row.businessPickupArea).toBe('Spintex, Accra');

    // Pressing again doesn't alert riders twice.
    expect((await service.markArrived(saved.orderId, 'team')).already).toBe(true);
  });

  it('a test can alert one chosen rider only', async () => {
    const { service, orders, riderPushes } = setup('fee-only');
    await service.create({ ...order, pickupArea: 'Spintex, Accra', dropoffArea: 'Osu, Accra' }, { source: 'team', businessId: 'b1' });
    await settle();
    const saved = orders.rows[0];
    await service.markArrived(saved.orderId, 'team', 'r2');
    await settle();
    expect(riderPushes).toHaveLength(1);
    expect(saved.offerOnlyTo).toBe('r2');
    await expect(service.markArrived(saved.orderId, 'team', 'nobody')).rejects.toThrow(/Rider not found/);
  });
});

describe('paying Parcela online at a shop checkout', () => {
  const online = { ...order, payChoice: 'online' as const };
  const website = { source: 'website', businessId: 'b1', externalRef: '1042' };

  function shop(paymentMode = 'fee-only', mode = 'live') {
    const s = setup(paymentMode);
    const made: Doc[] = [];
    const paystack: Doc = {
      enabled: true,
      mode,
      createPaymentLink: async (input: Doc) => (made.push(input), { url: `https://checkout.paystack.com/${made.length}`, reference: input.reference }),
    };
    (s.service as any).paystack = paystack;
    (s.service as any).businessPayouts = { splitFor: async () => null };
    (s.service as any).listedPrice = async () => ({ low: 30, high: 45 });
    return { ...s, made, paystack };
  }

  it('gives the shop the Paystack page for the price the checkout showed, and texts no payment link', async () => {
    const { service, orders, made, sms } = shop();
    const created = await service.create(online, website);
    await settle();
    expect(created.payUrl).toBe('https://checkout.paystack.com/1');
    expect(made).toHaveLength(1);
    expect(made[0].amount).toBe(45);
    expect(made[0].metadata).toEqual({ kind: 'order', orderId: orders.rows[0].orderId });
    expect(orders.rows[0]).toMatchObject({ price: 45, payLink: created.payUrl, payReference: made[0].reference });
    expect(sms.some((t) => t.includes('checkout.paystack.com'))).toBe(false);
    expect(sms.some((t) => t.includes('Follow it and pay online here'))).toBe(true);

    // The shop asks again after a lost reply: the same page, until it is paid.
    expect((await service.findExisting('b1', '1042'))?.payUrl).toBe(created.payUrl);
    orders.rows[0].paymentStatus = 'paid';
    expect((await service.findExisting('b1', '1042'))?.payUrl).toBeNull();
  });

  it('includes the goods for a one-payment business, and waits when their price is missing', async () => {
    const { service, made } = shop('one-payment');
    expect((await service.create(online, website)).payUrl).toBeNull();
    expect(made).toHaveLength(0);
    await service.create({ ...online, goodsAmount: 180 }, website);
    expect(made[0].amount).toBe(225);
  });

  it.each([
    ['the customer pays the rider', 'fee-only', 'live', order, 'website'],
    ['the business collects all', 'business-collects', 'live', online, 'website'],
    ['Paystack is in test mode', 'fee-only', 'test', online, 'website'],
    ['it is a public booking', 'fee-only', 'live', online, 'book'],
  ])('makes no payment page when %s', async (_why, paymentMode, mode, dto, source) => {
    const { service, orders, made } = shop(paymentMode, mode);
    expect((await service.create(dto, { ...website, source })).payUrl).toBeNull();
    expect(made).toHaveLength(0);
    expect(orders.rows[0].price).toBeUndefined();
  });

  it('still books the order when Paystack fails, and the team can price it as before', async () => {
    const { service, orders, paystack } = shop();
    paystack.createPaymentLink = async () => {
      throw new Error('down');
    };
    const created = await service.create(online, website);
    expect(created.reference).toMatch(/^PD-/);
    expect(created.payUrl).toBeNull();
    expect(orders.rows[0].price).toBeUndefined();
  });

  it('makes a new page when the team changes the price', async () => {
    const { service, orders, made, sms } = shop();
    await service.create(online, website);
    await service.setPrice(orders.rows[0].orderId, 45, 'team');
    expect(made).toHaveLength(1);
    await service.setPrice(orders.rows[0].orderId, 35, 'team');
    expect(made[1].amount).toBe(35);
    expect(orders.rows[0].payLink).toBe('https://checkout.paystack.com/2');
    expect(sms.some((t) => t.includes('pay GHS 35') && t.includes('checkout.paystack.com/2'))).toBe(true);
  });
});

describe('deleting test orders', () => {
  it('removes the order and its wallet lines, but keeps Paystack-paid ones', async () => {
    const { service, orders } = setup('fee-only');
    const forgotten: string[] = [];
    (service as any).wallet = {
      forgetOrder: async (id: string) => (forgotten.push(id), 18),
    };
    await service.create({ ...order, item: 'Test order' }, { source: 'team' });
    await service.create(order, { source: 'team' });
    const [test, paid] = orders.rows;
    Object.assign(paid, { paymentStatus: 'paid', payReference: 'PSK-1' });

    const out = await service.removeOrder(test.orderId);
    expect(out).toEqual({ ok: true, reference: test.reference, walletRemoved: 18 });
    expect(forgotten).toEqual([test.orderId]);
    expect(orders.rows).toEqual([paid]);

    await expect(service.removeOrder(paid.orderId)).rejects.toThrow(/Paystack/);
    expect(orders.rows).toHaveLength(1);
  });
});
