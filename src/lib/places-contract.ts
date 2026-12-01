import { z } from "zod";

export const PLACES_DEBOUNCE_MS = 500;
export const PLACES_MIN_QUERY_LENGTH = 2;
export const PLACES_RESULT_LIMIT = 6;
export const PLACES_BIAS_RADIUS_METERS = 20000;
/** Google allows at most 50 km for a bias circle. */
export const PLACES_REGION_BIAS_RADIUS_METERS = 50000;
export const BLUE_BOTTLE_MATCH_KM = 0.15;
export const BACKFILL_ROW_LIMIT = 20;
export const PLACES_FIELD_MASK = "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri";

export const placesQuerySchema = z.object({
  query: z.string().trim().min(PLACES_MIN_QUERY_LENGTH).max(200),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  type: z.enum(["cafe", "locality"]),
  lang: z.enum(["zh-CN", "en"]),
  /** Optional hard limit: only results inside this rectangle (used when searching within a selected region). */
  bounds: z.object({
    south: z.number().finite().min(-90).max(90), west: z.number().finite().min(-180).max(180),
    north: z.number().finite().min(-90).max(90), east: z.number().finite().min(-180).max(180),
  }).refine((b) => b.south < b.north && b.west < b.east, "Invalid bounds").optional(),
}).refine((data) => (data.lat === undefined) === (data.lng === undefined), "Both coordinates are required");
export const placesRequestSchema = z.union([placesQuerySchema, z.object({ backfill: z.literal(true) })]);
export type PlacesQuery = z.infer<typeof placesQuerySchema>;
export type GooglePlace = { place_id: string; name: string; address: string; lat: number; lng: number; maps_url: string };
export type PlacesError = "unavailable" | "rate_limited" | "unauthorized" | "forbidden";
export type PlacesReply = { ok: true; results: GooglePlace[] } | { ok: false; error: PlacesError };
export type CityEnrichment = {
  name_zh: string; name_en: string; country_zh: string; country_en: string;
  country_code: string | null; google_place_id: string; maps_url: string; names_complete: true;
};
export type EnrichmentReply = { ok: true; fields: CityEnrichment } | { ok: false; error: PlacesError };
export type BackfillReply = { ok: true; processed: number; success: number; remaining: number; total: number } | { ok: false; error: PlacesError };
export const enrichCitySchema = z.object({
  name: z.string().trim().min(2).max(200), lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180), google_place_id: z.string().max(300).nullable().optional(),
});
export type EnrichCityInput = z.infer<typeof enrichCitySchema>;

/**
 * `restrict` only matters with bounds: true keeps results inside the rectangle and to the asked type;
 * false is the second try when that finds nothing, a bias towards the rectangle's centre instead.
 */
export function placesSearchBody(input: PlacesQuery, includeType = true, restrict = true) {
  const bounds = input.bounds;
  return {
    textQuery: input.query, languageCode: input.lang, pageSize: PLACES_RESULT_LIMIT,
    ...(includeType ? { includedType: input.type } : {}),
    ...(bounds && includeType ? { strictTypeFiltering: true } : {}),
    ...(bounds && !restrict ? {
      locationBias: { circle: { center: { latitude: (bounds.south + bounds.north) / 2, longitude: (bounds.west + bounds.east) / 2 },
        radius: PLACES_REGION_BIAS_RADIUS_METERS } },
    } : bounds ? {
      locationRestriction: { rectangle: {
        low: { latitude: bounds.south, longitude: bounds.west },
        high: { latitude: bounds.north, longitude: bounds.east } } },
    } : input.lat !== undefined && input.lng !== undefined ? {
      locationBias: { circle: { center: { latitude: input.lat, longitude: input.lng }, radius: PLACES_BIAS_RADIUS_METERS } },
    } : {}),
  };
}

/** Last address segment; unseparated addresses (common in Chinese) fall back to the known country name. */
export function countryFromAddress(address: string, knownName?: string | null): string {
  const parts = address.split(/[,，、]/u).map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1) return parts.at(-1) ?? "";
  return knownName || (parts[0] ?? "");
}
export const isBlueBottleName = (name: string) => /blue\s*bottle|ブルーボトル|블루보틀|蓝瓶|藍瓶/i.test(name);
/** 地图放大到这个级别以上，才算“正在看某个具体地方”，在美国境内也用地图中心作搜索偏置。 */
export const PLACES_LOCAL_BIAS_MIN_ZOOM = 6;
/** Café search has no default country: bias to the map centre only when it is abroad or zoomed in on one area. */
export const biasCafeSearch = (centerCountryCode: string | null, zoom: number) =>
  (centerCountryCode !== null && centerCountryCode !== "US") || zoom >= PLACES_LOCAL_BIAS_MIN_ZOOM;
export function placesCacheKey(userId: string, query: PlacesQuery) {
  // Bias is deliberately not a cache dimension: repeated keywords in this session are free.
  // A region limit changes the answer, so it is one.
  const area = query.bounds ? [query.bounds.south, query.bounds.west, query.bounds.north, query.bounds.east].map((n) => n.toFixed(2)).join(",") : "";
  return ["places-search", userId, query.type, query.lang, query.query.trim().toLocaleLowerCase(), area] as const;
}