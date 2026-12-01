import type { Tables } from "@/integrations/supabase/types";
import type { MapData, Place, Visit } from "@/lib/map-data";
import { distanceKm } from "@/lib/city-selection";
import { BLUE_BOTTLE_MATCH_KM } from "@/lib/places-contract";

export type BrandStore = Tables<"brand_stores">;
export type DisplayPlace = Place & { confidence: string | null; coord_quality: string | null };
export const storePlaceId = (id: string) => `store:${id}`;
export const storeIdFromPlace = (id: string) => id.startsWith("store:") ? id.slice(6) : null;
export const needsVerification = (confidence: string | null) => confidence?.startsWith("C") ?? false;
export const validStoreCoordinates = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

export function nearbyBlueBottle<T extends { lat: number; lng: number }>(stores: T[], coordinates: { lat: number; lng: number }): T | undefined {
  return stores.map((store) => ({ store, distance: distanceKm(store, coordinates) }))
    .filter((match) => match.distance <= BLUE_BOTTLE_MATCH_KM)
    .sort((a, b) => a.distance - b.distance)[0]?.store;
}

export function catalogPlaces(stores: BrandStore[], data: MapData, mapId: string): DisplayPlace[] {
  const linked = new Map(data.places.filter((p) => p.brand_store_id).map((p) => [p.brand_store_id, p]));
  const catalog = stores.flatMap((s): DisplayPlace[] => {
    const place = linked.get(s.id);
    if (place?.archived) return [];
    return [{ id: storePlaceId(s.id), map_id: mapId, brand_store_id: s.id,
      name: s.name, address: s.addr, kind: "cafe", brand: s.brand,
      lat: s.lat, lng: s.lng, country: s.country, country_code: s.country_code,
      external_id: null, archived: false, created_by: place?.created_by ?? "",
      name_zh: null, name_en: null, country_zh: null, country_en: null, names_complete: false,
       google_place_id: place?.google_place_id ?? null, maps_url: place?.maps_url ?? null,
       created_at: place?.created_at ?? "", confidence: s.confidence, coord_quality: s.coord_quality }];
  });
  return [...catalog, ...data.places.filter((p) => !p.archived && !p.brand_store_id)
    .map((p) => ({ ...p, coord_quality: null }))];
}

export function catalogVisits(data: MapData): Visit[] {
  const linked = new Map(data.places.filter((p) => p.brand_store_id)
    .map((p) => [p.id, storePlaceId(p.brand_store_id ?? "")]));
  return data.visits.map((v) => ({ ...v, place_id: linked.get(v.place_id) ?? v.place_id }));
}