import type { Lang } from "@/lib/i18n";

export type CityNameFields = {
  name: string;
  name_zh?: string | null;
  name_en?: string | null;
  country?: string | null;
  country_zh?: string | null;
  country_en?: string | null;
  country_code?: string | null;
};

export type CityCandidate = CityNameFields & {
  kind: "city";
  lat: number;
  lng: number;
  external_id?: string | null;
};

export type CountrySelection = { code: string };

export const CITY_DUPLICATE_RADIUS_KM = 30;
export const NEAREST_CITY_RADIUS_KM = 60;

export function countryName(code: string | null | undefined, lang: Lang): string | null {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return null;
  try {
    return new Intl.DisplayNames([lang === "zh" ? "zh-CN" : "en"], { type: "region" })
      .of(code.toUpperCase()) ?? null;
  } catch {
    return null;
  }
}

export function localizedCityName(place: CityNameFields, lang: Lang): string {
  return (lang === "zh" ? place.name_zh || place.name_en : place.name_en || place.name_zh) || "—";
}

export function localizedCountryName(place: CityNameFields, lang: Lang): string | null {
  const saved = lang === "zh" ? place.country_zh ?? place.country_en : place.country_en ?? place.country_zh;
  return saved ?? countryName(place.country_code, lang);
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const lat1 = radians(a.lat);
  const lat2 = radians(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function normalizeCityName(name: string): string {
  return name.normalize("NFKD").toLocaleLowerCase()
    .replace(/[\p{Diacritic}\s\p{Punctuation}]/gu, "")
    .replace(/(?:city|市)$/u, "");
}

function editDistanceAtMostTwo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 2 || Math.min(a.length, b.length) < 5) return false;
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0] ?? 0;
    previous[0] = i;
    let rowMinimum = previous[0];
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j] ?? 0;
      const value = Math.min(above + 1, (previous[j - 1] ?? 0) + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
      previous[j] = value;
      rowMinimum = Math.min(rowMinimum, value);
    }
    if (rowMinimum > 2) return false;
  }
  return (previous[b.length] ?? 0) <= 2;
}

export function similarCityName(a: string, b: string): boolean {
  const left = normalizeCityName(a);
  const right = normalizeCityName(b);
  if (!left || !right) return false;
  return left === right || (Math.min(left.length, right.length) >= 3 &&
    (left.includes(right) || right.includes(left))) || editDistanceAtMostTwo(left, right);
}

function nameVariants(place: CityNameFields): string[] {
  return [...new Set([place.name, place.name_en, place.name_zh].filter((name): name is string => Boolean(name)))];
}

/** A duplicate must be both nearby and have a matching localized/English name. */
export function findDuplicateCity<T extends CityNameFields & { lat: number; lng: number }>(
  places: T[],
  candidate: CityNameFields & { lat: number; lng: number },
): T | undefined {
  return places.find((place) => distanceKm(place, candidate) <= CITY_DUPLICATE_RADIUS_KM &&
    nameVariants(place).some((a) => nameVariants(candidate).some((b) => similarCityName(a, b))));
}

function text(properties: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = properties[key];
    if (typeof value === "string" && value.trim()) return value.split(";")[0]?.trim() || null;
  }
  return null;
}

/** Uses the base tile's existing English/Chinese fields; no geocoding request is needed. */
export function cityFromBaseProperties(
  properties: Record<string, unknown>,
  coordinates: { lat: number; lng: number },
  countryCode: string | null,
): CityCandidate | null {
  const nameEn = text(properties, ["name_en", "name:en"]);
  const nameZh = text(properties, ["name:zh-Hans", "name:zh", "name_zh"]);
  if (!nameEn && !nameZh) return null;
  const osmId = properties["osm_id"];
  const osmType = properties["osm_type"];
  const countryEn = text(properties, ["country_en", "country:en"]);
  const countryZh = text(properties, ["country_zh", "country:zh-Hans", "country:zh"]);
  return {
    kind: "city",
    name: nameEn ?? nameZh ?? "",
    name_en: nameEn,
    name_zh: nameZh,
    country: countryEn ?? countryZh,
    country_en: countryEn,
    country_zh: countryZh,
    country_code: countryCode?.toUpperCase() ?? null,
    ...coordinates,
    external_id: typeof osmId === "number" && typeof osmType === "string" ? `${osmType}${osmId}` : null,
  };
}
