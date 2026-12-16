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

/** The city name when the text is exactly one of our other cities. */
export function matchCity(text: string) {
  const value = text.trim().toLowerCase();
  return DELIVERY_CITIES.find((city) => city.toLowerCase() === value);
}
