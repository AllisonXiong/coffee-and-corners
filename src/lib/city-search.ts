import { countryName, distanceKm, NEAREST_CITY_RADIUS_KM, type CityCandidate } from "@/lib/city-selection";
import type { Lang } from "@/lib/i18n";

export type CityResult = {
  externalId: string;
  name: string;
  nameZh: string | null;
  nameEn: string | null;
  region: string | null;
  country: string | null;
  countryZh: string | null;
  countryEn: string | null;
  countryCode: string | null;
  lat: number;
  lng: number;
};

type PhotonFeature = {
  geometry?: { coordinates?: number[] };
  properties?: {
    osm_id?: number; osm_type?: string; osm_key?: string; osm_value?: string;
    name?: string; name_en?: string; "name:en"?: string; "name:zh-Hans"?: string;
    "name:zh"?: string; name_zh?: string; state?: string; country?: string; countrycode?: string;
  };
};
type GeoCity = { id: number; name: string; latitude: number; longitude: number;
  feature_code: string; admin1?: string; country?: string; country_code?: string };

type NominatimReverse = {
  osm_id?: number; osm_type?: string; type?: string; name?: string; lat?: string; lon?: string;
  address?: { city?: string; town?: string; state?: string; country?: string; country_code?: string };
};

export const CITY_SEARCH_TIMEOUT_MS = 6000;

// A timer-backed deadline also works on browsers without AbortSignal.any/timeout.
async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, CITY_SEARCH_TIMEOUT_MS);
  try {
    signal.throwIfAborted();
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error("City search unavailable");
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

function localizedCountries(code: string | null, fallback: string | null) {
  return { country: fallback ?? countryName(code, "en"), countryEn: countryName(code, "en") ?? fallback,
    countryZh: countryName(code, "zh") };
}

export function photonCities(body: { features?: PhotonFeature[] }): CityResult[] {
  const seen = new Set<string>();
  return (body.features ?? []).flatMap((f): CityResult[] => {
    const p = f.properties;
    const [lng, lat] = f.geometry?.coordinates ?? [];
    if (!p?.name || p.osm_key !== "place" || !["city", "town"].includes(p.osm_value ?? "") ||
      typeof p.osm_id !== "number" || !p.osm_type || typeof lat !== "number" || typeof lng !== "number" ||
      !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    const externalId = `${p.osm_type}${p.osm_id}`;
    if (seen.has(externalId)) return [];
    seen.add(externalId);
    const countryCode = p.countrycode?.toUpperCase() ?? null;
    const nameEn = p.name_en ?? p["name:en"] ?? p.name;
    const nameZh = p["name:zh-Hans"] ?? p["name:zh"]?.split(";")[0] ?? p.name_zh ?? null;
    return [{ externalId, name: nameEn ?? nameZh ?? p.name, nameEn, nameZh, region: p.state ?? null,
      ...localizedCountries(countryCode, p.country ?? null), countryCode, lat, lng }];
  });
}

export function backupCities(body: { results?: GeoCity[] }): CityResult[] {
  return (body.results ?? []).filter((c) => /^PPL(?:A\d?|C)?$/.test(c.feature_code) &&
    Number.isFinite(c.latitude) && Number.isFinite(c.longitude)).map((c) => {
    const countryCode = c.country_code?.toUpperCase() ?? null;
    return { externalId: `geonames:${c.id}`, name: c.name, nameEn: c.name, nameZh: null,
      region: c.admin1 ?? null, ...localizedCountries(countryCode, c.country ?? null),
      countryCode, lat: c.latitude, lng: c.longitude };
  });
}

export async function searchCities(query: string, signal: AbortSignal): Promise<CityResult[]> {
  let primaryFailed = false;
  try {
    const body = await fetchJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=15&lang=en&layer=city`, signal);
    const results = photonCities(body as { features?: PhotonFeature[] });
    if (results.length) return results;
  } catch (error) {
    signal.throwIfAborted();
    primaryFailed = true;
  }
  try {
    const body = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=10&language=en&format=json`, signal);
    return backupCities(body as { results?: GeoCity[] });
  } catch (error) {
    signal.throwIfAborted();
    if (primaryFailed) throw error;
    return [];
  }
}

export function nearestCityWithin(
  candidates: CityResult[],
  origin: { lat: number; lng: number },
  maximumKm = NEAREST_CITY_RADIUS_KM,
): CityResult | null {
  const nearest = candidates.map((city) => ({ city, distance: distanceKm(origin, city) }))
    .sort((a, b) => a.distance - b.distance)[0];
  return nearest && nearest.distance <= maximumKm ? nearest.city : null;
}

export function nominatimCity(body: NominatimReverse, lang: Lang): CityResult[] {
  const address = body.address;
  const name = body.name || address?.city || address?.town;
  const lat = Number(body.lat);
  const lng = Number(body.lon);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) ||
    !["city", "town"].includes(body.type ?? "") && !address?.city && !address?.town) return [];
  const countryCode = address?.country_code?.toUpperCase() ?? null;
  return [{ externalId: `nominatim:${body.osm_type ?? "place"}${body.osm_id ?? `${lat},${lng}`}`,
    name, nameEn: lang === "en" ? name : null, nameZh: lang === "zh" ? name : null,
    region: address?.state ?? null, ...localizedCountries(countryCode, address?.country ?? null),
    countryCode, lat, lng }];
}

/** Reverse-geocodes blank land and returns only a city/town within 60 km. */
export async function reverseCity(
  coordinates: { lat: number; lng: number },
  lang: Lang,
  signal: AbortSignal,
): Promise<CityResult | null> {
  let primaryFailed = false;
  try {
    const body = await fetchJson(`https://photon.komoot.io/reverse?lon=${coordinates.lng}&lat=${coordinates.lat}`, signal);
    const nearest = nearestCityWithin(photonCities(body as { features?: PhotonFeature[] }), coordinates);
    if (nearest) return nearest;
  } catch (error) {
    signal.throwIfAborted();
    primaryFailed = true;
  }
  try {
    const body = await fetchJson(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coordinates.lat}&lon=${coordinates.lng}&zoom=10&addressdetails=1&accept-language=${lang === "zh" ? "zh-CN" : "en"}`, signal);
    return nearestCityWithin(nominatimCity(body as NominatimReverse, lang), coordinates);
  } catch (error) {
    signal.throwIfAborted();
    if (primaryFailed) throw error;
    return null;
  }
}

export function cityResultCandidate(city: CityResult): CityCandidate {
  return { kind: "city", name: city.name, name_en: city.nameEn, name_zh: city.nameZh,
    country: city.country, country_en: city.countryEn, country_zh: city.countryZh,
    country_code: city.countryCode, lat: city.lat, lng: city.lng, external_id: city.externalId };
}
