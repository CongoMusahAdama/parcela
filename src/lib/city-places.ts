import { AREAS, CITIES, cityOf, SERVICE_CITY } from "@/components/home/PricingSection";

/** Cities to choose from when saying where a pickup or delivery is. */
export const CITY_NAMES: string[] = [SERVICE_CITY, ...CITIES.map((c) => c.name)];

/** Well-known places in each city. Only suggestions: any other place can be typed. */
const CITY_PLACES: Record<string, readonly string[]> = {
  [SERVICE_CITY]: AREAS.map((a) => a.name),
  Accra: [
    "Accra Central", "Achimota", "Adabraka", "Adenta", "Airport", "Cantonments", "Circle", "Dansoman", "Darkuman",
    "Dome", "East Legon", "Haatso", "Kaneshie", "Kokomlemle", "Labadi", "Labone", "Lapaz", "Legon", "Madina",
    "Makola", "Nima", "Nungua", "Osu", "Spintex", "Teshie", "Tesano", "Weija",
  ],
  Tema: ["Ashaiman", "Community 1", "Community 2", "Community 4", "Community 8", "Community 11", "Community 18", "Community 25", "Sakumono", "Tema Harbour", "Tema New Town"],
  Kasoa: ["Kasoa New Market", "Kasoa Old Market", "Millennium City", "Ofaakor", "Opeikuma"],
  Winneba: ["UEW North Campus", "UEW South Campus", "Winneba Junction"],
  "Cape Coast": ["Abura", "Adisadel", "Amamoma", "Kotokuraba", "Ola", "Pedu", "UCC Campus"],
  Tarkwa: ["Aboso", "Cyanide", "Tamso", "Tarkwa Station", "UMaT"],
  Kumasi: [
    "Abrepo", "Adum", "Ahodwo", "Asafo", "Asokwa", "Atonsu", "Ayeduase", "Ayigya", "Bantama", "Bomso", "Dichemso",
    "Kejetia", "KNUST", "Kotei", "Krofrom", "Kwadaso", "Manhyia", "Nhyiaeso", "Oforikrom", "Santasi", "Suame",
    "Tafo", "Tanoso", "Tech Junction",
  ],
  Sunyani: ["Abesim", "Fiapre", "Penkwase", "Sunyani Central Market"],
  Koforidua: ["Adweso", "Effiduase", "Koforidua Central Market", "Oyoko", "Srodae"],
  Ho: ["Ahoe", "Bankoe", "Dome", "Ho Central Market", "Heve", "UHAS"],
  Tamale: ["Aboabo", "Choggu", "Jisonayili", "Kalpohin", "Lamashegu", "Sakasaka", "Tamale Central Market", "Vittin"],
  Bolgatanga: ["Bolgatanga Central Market", "Bukere", "Sumbrungu", "Yikene", "Zaare"],
  Wa: ["Bamahu", "Dobile", "Kambali", "Kpaguri", "Wa Central Market"],
};

export const placesIn = (city: string): readonly string[] => CITY_PLACES[city] ?? [];

/** "Adum, Kumasi" -> city Kumasi, place Adum. A place without a city is in Sekondi-Takoradi. */
export function splitPlace(value: string): { city: string; place: string } {
  if (!value) return { city: "", place: "" };
  const comma = value.lastIndexOf(", ");
  const last = comma >= 0 ? value.slice(comma + 2) : value;
  if (CITY_NAMES.includes(last)) return { city: last, place: comma >= 0 ? value.slice(0, comma) : "" };
  const city = cityOf(value);
  if (city) return { city, place: value.trim().slice(0, -city.length).replace(/[\s,]+$/, "") };
  return { city: SERVICE_CITY, place: value };
}

/** While editing we always keep the city on the end, even before a place is chosen. */
export const joinPlace = (city: string, place: string) => (city ? `${place}, ${city}` : place);

/**
 * How a place is saved: "Adum, Kumasi", just "Kumasi", or "Anaji" for our home
 * city. Empty when Sekondi-Takoradi has no place chosen.
 */
export function cleanPlace(value: string): string {
  const { city, place } = splitPlace(value);
  const name = place.trim();
  if (city === SERVICE_CITY) return name;
  return name ? `${name}, ${city}` : city;
}
