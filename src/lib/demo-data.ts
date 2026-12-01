// Demo mode (?demo=states): sample check-ins laid over the real data in memory only. Nothing here is saved.
import type { BrandStore } from "@/lib/brand-stores";
import { distanceKm } from "@/lib/city-selection";
import type { MapData, Member, Place, Visit } from "@/lib/map-data";

export const DEMO_PARAM = "states";
export const DEMO_ID_PREFIX = "demo-";
export const DEMO_PARTNER_ID = "demo-partner";
export const isDemoId = (id: string) => id.startsWith(DEMO_ID_PREFIX);

type Who = "partner" | "both";
const DEMO_CITIES: { en: string; zh: string; countryEn: string; countryZh: string; code: string; lat: number; lng: number; who: Who }[] = [
  { en: "Austin", zh: "奥斯汀", countryEn: "United States", countryZh: "美国", code: "US", lat: 30.2672, lng: -97.7431, who: "partner" },
  { en: "Sacramento", zh: "萨克拉门托", countryEn: "United States", countryZh: "美国", code: "US", lat: 38.5816, lng: -121.4944, who: "both" },
  { en: "Kowloon", zh: "九龙", countryEn: "Hong Kong", countryZh: "香港", code: "HK", lat: 22.3193, lng: 114.1694, who: "both" },
];
const DEMO_CAFES: { name: string; lat: number; lng: number; who: Who }[] = [
  { name: "Demo Café · Seattle", lat: 47.6062, lng: -122.3321, who: "partner" },
  { name: "Demo Café · Denver", lat: 39.7392, lng: -104.9903, who: "both" },
  { name: "Demo Café · Austin", lat: 30.2672, lng: -97.7431, who: "partner" },
  { name: "Demo Café · Nashville", lat: 36.1627, lng: -86.7816, who: "both" },
];

/** Adds a second member when the map has none, sample cities, sample cafés and two sample Blue Bottle visits. */
export function withDemoData(data: MapData, stores: BrandStore[], members: Member[], mapId: string): { data: MapData; members: Member[] } {
  const first = members.find((m) => m.slot === 1);
  if (!first) return { data, members };
  const second = members.find((m) => m.slot === 2)
    ?? { ...first, id: `${DEMO_ID_PREFIX}member`, user_id: DEMO_PARTNER_ID, slot: 2, letter: first.letter === "K" ? "O" : "K" };
  const places: Place[] = [...data.places];
  const visits: Visit[] = [...data.visits];
  const base = { map_id: mapId, address: null, archived: false, brand_store_id: null, confidence: null, country: null,
    country_code: null, country_en: null, country_zh: null, created_at: "", created_by: first.user_id, external_id: null,
    google_place_id: null, maps_url: null, name_en: null, name_zh: null, names_complete: true };
  const visit = (placeId: string, who: Who) => {
    const users = who === "both" ? [first.user_id, second.user_id] : [second.user_id];
    for (const user_id of users) {
      const existing = visits.findIndex((v) => v.place_id === placeId && v.user_id === user_id);
      if (existing >= 0) visits.splice(existing, 1);
      visits.push({ id: `${DEMO_ID_PREFIX}visit-${placeId}-${user_id}`, place_id: placeId, map_id: mapId, user_id,
        visited: true, visited_on: null, note: null, updated_at: "" });
    }
  };
  DEMO_CITIES.forEach((city, i) => {
    const id = `${DEMO_ID_PREFIX}city-${i}`;
    places.push({ ...base, id, kind: "city", brand: "other", name: city.en, name_en: city.en, name_zh: city.zh,
      country: city.countryEn, country_en: city.countryEn, country_zh: city.countryZh, country_code: city.code, lat: city.lat, lng: city.lng });
    visit(id, city.who);
  });
  DEMO_CAFES.forEach((cafe, i) => {
    const id = `${DEMO_ID_PREFIX}cafe-${i}`;
    places.push({ ...base, id, kind: "cafe", brand: "other", name: cafe.name, lat: cafe.lat, lng: cafe.lng });
    visit(id, cafe.who);
  });
  // Two Blue Bottle stores nobody has visited or hidden, the most isolated first so they are not inside a cluster.
  const linked = new Map(data.places.filter((p) => p.brand_store_id).map((p) => [p.brand_store_id, p]));
  const visitedPlaces = new Set(data.visits.filter((v) => v.visited).map((v) => v.place_id));
  const free = stores.filter((s) => {
    const place = linked.get(s.id);
    return !place || (!place.archived && !visitedPlaces.has(place.id));
  }).map((s) => ({ s, crowd: stores.filter((o) => distanceKm(o, s) < 150).length }))
    .sort((a, b) => a.crowd - b.crowd || a.s.id.localeCompare(b.s.id));
  (["partner", "both"] as const).forEach((who, i) => {
    const store = free[i]?.s;
    if (!store) return;
    let place = linked.get(store.id);
    if (!place) {
      place = { ...base, id: `${DEMO_ID_PREFIX}store-${store.id}`, kind: "cafe", brand: store.brand, brand_store_id: store.id,
        name: store.name, address: store.addr, lat: store.lat, lng: store.lng };
      places.push(place);
    }
    visit(place.id, who);
  });
  return { data: { places, visits }, members: members.some((m) => m.slot === 2) ? members : [...members, second] };
}
