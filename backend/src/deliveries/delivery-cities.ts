/** Our home city: places that are not in DELIVERY_CITIES are areas of it. */
export const HOME_CITY = 'Sekondi-Takoradi';

/** Other cities we deliver to. Keep in step with CITIES on the website (PricingSection.tsx). */
export const DELIVERY_CITIES = [
  'Accra',
  'Tema',
  'Kasoa',
  'Winneba',
  'Cape Coast',
  'Tarkwa',
  'Kumasi',
  'Sunyani',
  'Koforidua',
  'Ho',
  'Tamale',
  'Bolgatanga',
  'Wa',
];

/** Our city in a typed place: 'Kumasi' or 'Adum, Kumasi' -> 'Kumasi'. */
export function matchCity(text: string) {
  const value = text.trim().toLowerCase();
  return DELIVERY_CITIES.find((name) => {
    const city = name.toLowerCase();
    return (
      value === city || value.endsWith(` ${city}`) || value.endsWith(`,${city}`)
    );
  });
}
