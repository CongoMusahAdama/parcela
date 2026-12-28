import { ACCRA_ZONES, DEFAULT_BUSY, cleanBusy, isBusyNow, cleanZonePrices, distanceRule, rangeForKm, roadKmBetween, zonePlaceOf, zonePriceFor } from './accra-zones';

describe('Accra zone prices', () => {
  it('finds the zone place in what was typed', () => {
    expect(zonePlaceOf('Spintex, Accra')).toBe('Spintex');
    expect(zonePlaceOf('korle bu')).toBe('Korle-Bu');
    expect(zonePlaceOf('Tema Community 5')).toBe('Tema Communities 1–25');
    expect(zonePlaceOf('Comm. 18, Tema')).toBe('Tema Communities 1–25');
    expect(zonePlaceOf('Anaji, Takoradi')).toBe('Anaji');
    expect(zonePlaceOf('Kumasi')).toBeUndefined();
  });

  it('keeps known places with a sensible range', () => {
    expect(cleanZonePrices({ Spintex: [60, 45], Kasoa: 60, Osu: { low: 30 }, Nowhere: 10, Labone: 0 })).toEqual({
      Spintex: [45, 60],
      Kasoa: [60, 60],
      Osu: [30, 30],
    });
  });

  it('uses the Kaneshie price, or works one out by distance for another pickup', () => {
    const live = cleanZonePrices({ Osu: [30, 35], Spintex: [45, 55], Kasoa: [60, 70], Madina: [45, 50] });
    expect(zonePriceFor(live, 'Kaneshie, Accra', 'Spintex, Accra')).toEqual([45, 55]);
    expect(zonePriceFor(live, 'Lapaz, Accra', 'Kasoa')).toEqual([60, 70]);
    expect(zonePriceFor(live, 'Kaneshie', 'Labone, Accra')).toBeNull();
    // A Takoradi pickup can't use Accra prices.
    expect(zonePriceFor(live, 'Market Circle', 'Spintex, Accra')).toBeNull();

    // Pickup in Teshie: Spintex is close, Kasoa is far.
    const near = zonePriceFor(live, 'Teshie, Accra', 'Spintex, Accra')!;
    const far = zonePriceFor(live, 'Teshie, Accra', 'Kasoa')!;
    expect(near[0]).toBeLessThan(far[0]);
    expect(near[0] % 5).toBe(0);
    expect(near[1]).toBeGreaterThanOrEqual(near[0]);
  });

  it('gives sensible distances and a rising price', () => {
    expect(roadKmBetween('Kaneshie', 'Kaneshie')).toBe(0);
    expect(roadKmBetween('Kaneshie', 'Kasoa')).toBeGreaterThan(20);
    const rule = distanceRule(cleanZonePrices({ Osu: [30, 35], Kasoa: [60, 70] }))!;
    expect(rangeForKm(rule, 30)[0]).toBeGreaterThan(rangeForKm(rule, 5)[0]);
    expect(rangeForKm(rule, 0)[0]).toBeGreaterThanOrEqual(30);
  });

  it('adds the busy-hours extra only inside busy hours (Ghana time)', () => {
    const live = cleanZonePrices({ Spintex: [45, 55] });
    const busy = DEFAULT_BUSY; // weekdays 07:00-09:00 and 16:00-19:00, +2 / +5
    const wedRush = new Date('2026-12-23T17:30:00Z');
    const wedNoon = new Date('2026-12-23T12:00:00Z');
    const satRush = new Date('2026-12-26T17:30:00Z');
    expect(zonePriceFor(live, 'Kaneshie', 'Spintex', busy, wedRush)).toEqual([47, 60]);
    expect(zonePriceFor(live, 'Kaneshie', 'Spintex', busy, wedNoon)).toEqual([45, 55]);
    expect(zonePriceFor(live, 'Kaneshie', 'Spintex', busy, satRush)).toEqual([45, 55]);
    expect(zonePriceFor(live, 'Kaneshie', 'Spintex', { ...busy, on: false }, wedRush)).toEqual([45, 55]);
    expect(isBusyNow({ ...busy, weekdaysOnly: false }, satRush)).toBe(true);
  });

  it('keeps only sensible busy hours', () => {
    const b = cleanBusy({ on: true, windows: [{ from: '07:00', to: '09:00' }, { from: '25:00', to: '26:00' }, { from: '10:00', to: '09:00' }], extra: [5, 2] });
    expect(b.windows).toEqual([{ from: '07:00', to: '09:00' }]);
    expect(b.extra).toEqual([2, 5]);
  });

  it('prices Sekondi-Takoradi from Anaji', () => {
    const live = cleanZonePrices({ 'Market Circle': [20, 25], Tarkwa: [80, 100], Spintex: [45, 55] });
    expect(zonePriceFor(live, 'Anaji', 'Market Circle')).toEqual([20, 25]);
    expect(zonePriceFor(live, 'Shop 5, Anaji', 'Tarkwa')).toEqual([80, 100]);
    // A pickup we don't know in the home city counts as the pickup point.
    expect(zonePriceFor(live, 'Opposite the post office', 'Market Circle')).toEqual([20, 25]);
    // Another Takoradi pickup: by distance, from the Takoradi prices only.
    const fromEffia = zonePriceFor(live, 'Effia', 'Tarkwa')!;
    expect(fromEffia[0]).toBeGreaterThan(25);
    expect(fromEffia[0] % 5).toBe(0);
    // Cities don't mix.
    expect(zonePriceFor(live, 'Anaji', 'Spintex, Accra')).toBeNull();
    expect(zonePriceFor(live, 'Kaneshie, Accra', 'Market Circle')).toBeNull();
  });

  it('one flat Takoradi price covers every pickup in the city, not the far towns', () => {
    const city = ACCRA_ZONES.filter((z) => z.city === 'Sekondi-Takoradi' && z.group !== 'Inter-town').flatMap((z) => z.places);
    const live = cleanZonePrices(Object.fromEntries(city.map((p) => [p, [30, 65]])));
    for (const from of city) for (const to of city) expect(zonePriceFor(live, from, to)).toEqual([30, 65]);
    expect(zonePriceFor(live, 'Anaji', 'Tarkwa')).toBeNull();
    expect(zonePriceFor(live, 'Effia', 'Tarkwa')).toBeNull();
    expect(zonePriceFor(live, 'Tarkwa', 'Market Circle')).toBeNull();
  });
});
