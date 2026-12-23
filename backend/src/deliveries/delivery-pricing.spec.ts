import { cleanPricing, priceFor } from './delivery-pricing';

describe('inside Accra price', () => {
  it('prices are GHS 70 when pickup and drop-off are both in Accra, even for prices saved before', () => {
    const saved = cleanPricing({ accraToHome: [50, 65] });
    expect(saved.withinAccra).toEqual([70, 70]);
    expect(priceFor(saved, 'Achimota, Accra', 'Legon, Accra', 'small')).toEqual(
      { low: 70, high: 70 },
    );
    expect(priceFor(saved, 'Accra', 'Dome, Accra', 'large')).toEqual({
      low: 70,
      high: 70,
    });
  });

  it('uses the price set in admin, and a route price still comes first', () => {
    const p = cleanPricing({
      withinAccra: [75, 90],
      routes: [{ from: 'Osu, Accra', to: 'Labone, Accra', small: 60 }],
    });
    expect(priceFor(p, 'Achimota, Accra', 'Legon, Accra', 'medium')).toEqual({
      low: 75,
      high: 90,
    });
    expect(priceFor(p, 'Osu, Accra', 'Labone, Accra', 'small')).toEqual({
      low: 60,
      high: 60,
    });
  });

  it('leaves other deliveries alone', () => {
    const p = cleanPricing({});
    expect(priceFor(p, 'Market Circle', 'Anaji', 'small')?.low).toBeLessThan(
      70,
    );
    expect(priceFor(p, 'Achimota, Accra', 'Adum, Kumasi', 'small')).toBeNull();
  });
});
