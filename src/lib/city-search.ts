export type CityResult = {
  externalId: string;
  name: string;
  region: string | null;
  country: string | null;
  countryCode: string | null;
  lat: number;
  lng: number;
};

type PhotonFeature = {
  geometry?: { coordinates?: number[] };
  properties?: { osm_id?: number; osm_type?: string; osm_key?: string; osm_value?: string;
    name?: string; state?: string; country?: string; countrycode?: string };
};
type GeoCity = { id: number; name: string; latitude: number; longitude: number;
  feature_code: string; admin1?: string; country?: string; country_code?: string };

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
    return [{ externalId, name: p.name, region: p.state ?? null, country: p.country ?? null,
      countryCode: p.countrycode?.toUpperCase() ?? null, lat, lng }];
  });
}

export function backupCities(body: { results?: GeoCity[] }): CityResult[] {
  return (body.results ?? []).filter((c) => /^PPL(?:A\d?|C)?$/.test(c.feature_code) &&
    Number.isFinite(c.latitude) && Number.isFinite(c.longitude)).map((c) => ({
    externalId: `geonames:${c.id}`, name: c.name, region: c.admin1 ?? null,
    country: c.country ?? null, countryCode: c.country_code?.toUpperCase() ?? null,
    lat: c.latitude, lng: c.longitude,
  }));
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