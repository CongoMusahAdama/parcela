/**
 * "Business collects all" orders: no rider alert or offer until the business
 * presses "Packed, call rider", no payment link, and the rider collects nothing.
 */
/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
import { WalletService } from './wallet.service';
import { Query } from 'mingo';
import { DeliveriesService } from './deliveries.service';
import { BusinessPayoutsService } from './business-payouts.service';
import { businessFee, goodsToSend } from './order-money';
import { PaystackService } from './paystack.service';
import { secureUrl } from './website-check';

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

describe('one payment: fee, split and the paid check', () => {
  const online = { ...order, payChoice: 'online' as const, goodsAmount: 200 };
  const website = { source: 'website', businessId: 'b1', externalRef: '7', returnUrl: 'https://shop.test/orders/7' };

  function shop(tx: Doc) {
    const s = setup('one-payment', 'packed');
    const made: Doc[] = [];
    const credited: string[] = [];
    const verified: string[] = [];
    (s.service as any).paystack = {
      enabled: true,
      mode: 'live',
      createPaymentLink: async (input: Doc) => (made.push(input), { url: 'https://checkout.paystack.com/x', reference: input.reference }),
      verify: async (ref: string) => (verified.push(ref), { currency: 'GHS', channel: 'mobile_money', metadata: null, ...tx }),
    };
    (s.service as any).businessPayouts = {
      splitFor: async (o: Doc) => ({ subaccount: 'ACCT_1', parcelaAmount: o.price, businessPaysFee: businessFee(o) > 0 }),
    };
    (s.service as any).wallet = { creditDelivery: async (id: string) => void credited.push(id) };
    (s.service as any).listedPrice = async () => ({ low: 30, high: 30 });
    return { ...s, made, credited, verified };
  }

  it('charges the business 1.95% of the whole payment, unless its goods are too cheap to cover it', () => {
    const o = { collectGoods: true, goodsAmount: 200, price: 30 };
    expect(businessFee(o)).toBe(4.49);
    expect(goodsToSend({ ...o, goodsFee: businessFee(o) })).toBe(195.51);
    expect(businessFee({ ...o, goodsAmount: 1 })).toBe(0);
    expect(businessFee({ price: 30 })).toBe(0);
  });

  it('counts the payment when the shop asks, even if Paystack never called us, and frees packing', async () => {
    const { service, orders, sms, made, verified } = shop({ status: 'success', amount: 23000, fees: 449 });
    const created = await service.create(online, website);
    await settle();
    expect(made[0]).toMatchObject({ amount: 230, callbackUrl: website.returnUrl, split: { subaccount: 'ACCT_1', parcelaAmount: 30, businessPaysFee: true } });
    expect(sms.some((t) => t.includes('NOT PAID YET'))).toBe(true);
    expect((await service.track(created.reference)).paid).toBe(true);
    await settle();
    expect(orders.rows[0]).toMatchObject({ paymentStatus: 'paid', goodsFee: 4.49, goodsPayout: 'paid', riderShare: 27, parcelaShare: 3 });
    expect(sms.some((t) => t.includes('PAID. The customer paid GHS 230'))).toBe(true);
    await service.packForBusiness('b1', created.reference);
    expect(orders.rows[0].packedAt).toBeTruthy();
    await service.track(created.reference);
    expect(verified).toHaveLength(1);
  });

  it('refuses Packed while the customer has not paid, but lets the team decide', async () => {
    const { service, orders, verified } = shop({ status: 'abandoned', amount: 23000 });
    const created = await service.create(online, website);
    await expect(service.packForBusiness('b1', created.reference)).rejects.toThrow(/not paid yet/);
    await expect(service.packByToken(orders.rows[0].packToken)).rejects.toThrow(/not paid yet/);
    expect(verified).toHaveLength(1); // not asked again within 10 seconds
    await service.markPacked(orders.rows[0].orderId, 'team');
    expect(orders.rows[0].packedAt).toBeTruthy();
  });

  it('does not count less money than is owed', async () => {
    const { service, created } = await (async () => {
      const s = shop({ status: 'success', amount: 3000, fees: 59 });
      return { ...s, created: await s.service.create(online, website) };
    })();
    expect((await service.track(created.reference)).paid).toBe(false);
  });

  it('makes payout codes again when the Paystack account changes', async () => {
    const key = { value: 'sk_live_a' };
    const paystack = new PaystackService({ get: () => key.value } as any);
    let n = 0;
    (paystack as any).createSubaccount = async () => `ACCT_${++n}`;
    const businesses = fakeModel([
      { businessId: 'b1', name: 'H', paymentMode: 'one-payment', payoutMethod: 'momo', payoutNetwork: 'MTN', payoutNumber: '0240000000', payoutName: 'H', paystackSubaccount: 'ACCT_old' },
    ]);
    const payouts = new BusinessPayoutsService(fakeModel() as any, businesses as any, paystack, { sendToAll: async () => 1 } as any);
    const o = { businessId: 'b1', price: 30, goodsAmount: 200, collectGoods: true };
    expect((await payouts.splitFor(o))?.subaccount).toBe('ACCT_1');
    expect((await payouts.splitFor(o))?.subaccount).toBe('ACCT_1');
    key.value = 'sk_live_b';
    expect((await payouts.splitFor(o))?.subaccount).toBe('ACCT_2');
  });

  it('only accepts public https addresses from shops', () => {
    expect(secureUrl('https://shop.com/paid')).toBe('https://shop.com/paid');
    for (const bad of ['http://shop.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://shop.com:8080/', 'shop.com', undefined]) expect(secureUrl(bad)).toBeNull();
  });
});

describe('orders on a business website stay with the business until it sends them', () => {
  const website = { source: 'website', businessId: 'b1', externalRef: '1042' };

  function shop(paymentMode: string, riderCall?: string, tx?: Doc) {
    const s = setup(paymentMode, riderCall);
    const team: string[] = [];
    const svc = s.service as any;
    svc.push = { ...svc.push, sendToAll: async (p: Doc) => (team.push(p.title), 1) };
    svc.riders.rows[0].area = 'Cape Coast';
    svc.teamPhones = () => ['0200000000'];
    svc.listedPrice = async () => ({ low: 30, high: 30 });
    svc.businessPayouts = { splitFor: async () => null, payWhenPaid: () => undefined };
    svc.wallet = { creditDelivery: async () => undefined };
    svc.paystack = {
      enabled: true,
      mode: 'live',
      createPaymentLink: async (i: Doc) => ({ url: 'https://checkout.paystack.com/x', reference: i.reference }),
      verify: async () => ({ status: 'success', amount: 21000, currency: 'GHS', channel: 'mobile_money', metadata: null, ...tx }),
    };
    const teamTexts = () => s.sms.filter((t) => t.includes('new delivery'));
    return { ...s, team, teamTexts };
  }

  it.each(['packed', 'now', undefined])('paying reaches neither the team nor riders; sending does (riders: %s)', async (riderCall) => {
    const { service, orders, riderPushes, team, teamTexts } = shop('one-payment', riderCall);
    const paid = { ...order, pickupArea: 'Cape Coast', dropoffArea: 'Cape Coast', payChoice: 'online' as const, goodsAmount: 180 };
    const { reference } = await service.create(paid, website);
    await settle();
    expect((await service.track(reference)).paid).toBe(true);
    await settle();
    expect(orders.rows[0].paymentStatus).toBe('paid');
    expect([team, teamTexts(), riderPushes, await service.openOffers()]).toEqual([[], [], [], []]);
    expect(await service.listWithBusiness()).toHaveLength(1);
    expect((await service.track(reference)).sentToParcela).toBe(false);

    await service.packForBusiness('b1', reference);
    await settle();
    expect(team).toEqual([`New delivery ${reference}`]);
    expect(teamTexts()).toHaveLength(1);
    expect(riderPushes).toEqual([`offer-${reference}`]);
    expect(await service.listWithBusiness()).toHaveLength(0);
    expect((await service.track(reference)).sentToParcela).toBe(true);

    // Pressing again alerts nobody twice.
    await service.packForBusiness('b1', reference);
    await settle();
    expect([team.length, riderPushes.length]).toEqual([1, 1]);
  });

  it('riders still wait for the pickup point after the business sends it', async () => {
    const { service, orders, riderPushes, team } = shop('fee-only');
    const { reference } = await service.create({ ...order, pickupArea: 'Spintex, Accra', dropoffArea: 'Osu, Accra' }, website);
    await service.packForBusiness('b1', reference);
    await settle();
    expect(team).toHaveLength(1);
    expect(riderPushes).toHaveLength(0);
    await service.markArrived(orders.rows[0].orderId, 'team');
    await settle();
    expect(riderPushes).toHaveLength(1);
  });

  it('offers an order that was packed days after the customer ordered', async () => {
    const { service, orders } = shop('fee-only', 'packed');
    const { reference } = await service.create(order, website);
    orders.rows[0].createdAt = new Date(Date.now() - 5 * 86_400_000);
    await service.packForBusiness('b1', reference);
    expect(await service.openOffers()).toHaveLength(1);
  });

  it('shows the team an order early only when they must set its price', async () => {
    const { service, orders, team, riderPushes } = shop('fee-only', 'packed');
    (service as any).listedPrice = async () => null;
    await service.create({ ...order, payChoice: 'online' as const }, website);
    await settle();
    expect(orders.rows[0].withBusiness).toBe(false);
    expect(team).toHaveLength(1);
    expect(riderPushes).toHaveLength(0);
  });

  it('team orders and the test order button reach the team straight away', async () => {
    const { service, team } = shop('fee-only', 'packed');
    await service.create(order, { source: 'whatsapp', businessId: 'b1' });
    await service.create(order, { ...website, test: true });
    await settle();
    expect(team).toHaveLength(2);
  });
});

describe('customer stars', () => {
  it('thanks the customer with a link, and the stars count for that rider', async () => {
    const { service, orders, riderPushes, sms } = setup('fee-only');
    await service.create(order, { source: 'team' });
    const [row] = orders.rows;
    Object.assign(row, { riderName: 'Kofi Sample', riderPhone: '0240000001', status: 'delivered' });
    await (service as any).notifyCustomerOfStatus((service as any).toRow(row));
    const text = sms[sms.length - 1]!;
    expect(text).toContain('Hi Esi, your parcel from HOLYVERSE has been delivered. Thank you');
    expect(text).toContain('How was your rider, Kofi?');
    const token = /\/rate\/([\w-]+)/.exec(text)![1]!;

    // Marked delivered again: the first link still works.
    await (service as any).notifyCustomerOfStatus((service as any).toRow(row));
    await service.rate(token, { stars: 5 });
    await expect(service.rate(token, { stars: 1 })).rejects.toThrow(/already been rated/);
    expect(await service.riderRating('+233240000001')).toEqual({ average: 5, count: 1 });
    expect(await service.riderRating('0240000002')).toEqual({ average: null, count: 0 });
    expect(riderPushes).toContain(`rating-${row.reference}`);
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

describe('customers pay online unless Parcela agreed otherwise', () => {
  const { payChoice: _unused, ...noChoice } = order;

  it('orders with no choice are paid online, but a shop website is left as it sent it', async () => {
    const { service, orders } = setup('fee-only');
    await service.create(noChoice, { source: 'team' });
    await service.create(noChoice, { source: 'website', businessId: 'b1' });
    expect(orders.rows.map((o) => o.payChoice)).toEqual(['online', undefined]);
  });

  it('the team can agree that the rider collects, until the order is paid', async () => {
    const { service, orders } = setup('fee-only');
    await service.create(noChoice, { source: 'team' });
    const [row] = orders.rows;
    expect((await service.setPayChoice(row.orderId, 'on-delivery', 'a@b.c')).payChoice).toBe('on-delivery');
    row.paymentStatus = 'paid';
    await expect(service.setPayChoice(row.orderId, 'online', 'a@b.c')).rejects.toThrow(/already paid/);
  });

  it('never puts unpaid orders on the rider as cash, except agreed ones', async () => {
    const orders = fakeModel([
      { orderId: 'o1', status: 'delivered', riderPhone: '0240000001', price: 30 },
      { orderId: 'o2', status: 'delivered', riderPhone: '0240000001', price: 30, payChoice: 'on-delivery' },
    ]);
    const collected: string[] = [];
    const wallet = Object.assign(Object.create(WalletService.prototype), {
      orders,
      riderByPhone: async () => ({ riderId: 'r1' }),
      collectCash: async (_r: unknown, id: string) => void collected.push(id),
    });
    await wallet.cashAtDelivery('o1');
    await wallet.cashAtDelivery('o2');
    expect(collected).toEqual(['o2']);
  });
});

describe('the team confirms a delivery before the rider is paid', () => {
  async function delivered() {
    const s = setup('fee-only');
    await s.service.create(order, { source: 'team', businessId: 'b1' });
    await settle();
    const row = s.orders.rows[0];
    Object.assign(row, { status: 'picked_up', riderName: 'Kofi Sample', riderPhone: '0240000001', price: 30, paymentStatus: 'paid' });
    const credited: string[] = [];
    const team: Doc[] = [];
    const svc = s.service as any;
    svc.wallet = {
      cashAtDelivery: async () => undefined,
      creditDelivery: async (id: string) => void (row.deliveryConfirmedAt && credited.push(id)),
      payoutState: async () => 'sent',
    };
    svc.push.sendToAll = async (p: Doc) => (team.push(p), 1);
    s.sms.length = 0;
    await s.service.updateStatus(row.orderId, 'delivered', 'rider PR-0001');
    await settle();
    return { ...s, row, credited, team };
  }

  it('alerts the team with the rider, the customer and their number, and pays only after Confirm', async () => {
    const { service, row, credited, team } = await delivered();
    expect(team).toHaveLength(1);
    for (const text of ['Kofi Sample', 'Esi Mensah', '0559031124']) expect(team[0]!.body).toContain(text);
    expect(credited).toHaveLength(0);
    const out = await service.confirmDelivery(row.orderId, 'team');
    expect(out.deliveryConfirmedAt).toBeTruthy();
    expect(credited).toEqual([row.orderId]);
  });

  it('puts it back on the way and texts the rider when the customer did not get it', async () => {
    const { service, row, credited, sms } = await delivered();
    await service.updateStatus(row.orderId, 'picked_up', 'team');
    await settle();
    expect(sms.some((t) => t.includes('has not arrived'))).toBe(true);
    await expect(service.confirmDelivery(row.orderId, 'team')).rejects.toThrow('not marked delivered');
    expect(credited).toHaveLength(0);
  });
});
