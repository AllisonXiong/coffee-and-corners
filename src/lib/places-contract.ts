import { z } from "zod";

export const PLACES_DEBOUNCE_MS = 500;
export const PLACES_MIN_QUERY_LENGTH = 2;
export const PLACES_RESULT_LIMIT = 6;
export const PLACES_BIAS_RADIUS_METERS = 20000;
/** Google allows at most 50 km for a bias circle. */
export const PLACES_REGION_BIAS_RADIUS_METERS = 50000;
export const BLUE_BOTTLE_MATCH_KM = 0.15;
export const BACKFILL_ROW_LIMIT = 20;
export const PLACES_FIELD_MASK = "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri,places.types,places.primaryType";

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
export type GooglePlace = {
  place_id: string; name: string; address: string; lat: number; lng: number; maps_url: string;
  /** Google 返回的全部类型和主类型，用于搜索过滤和保存前的再次校验。 */
  types: string[]; primary_type: string | null;
};

// ───────── 搜索与添加的类型白名单：想放行或收紧，只改这里 ─────────
/** 旅行页：结果的类型里含有其中任意一个才保留（城市、省/州、市/县级行政区）。学校、医院、商场、景点、街道、sublocality 等都不在内。 */
export const CITY_ALLOWED_TYPES: readonly string[] = ["locality", "administrative_area_level_1", "administrative_area_level_2"];
/** 旅行页：城市型国家单独放行。类型是 country 且名称与下面任意一个完全相同（不分大小写）时保留，含中英文写法。 */
export const CITY_STATE_NAMES: readonly string[] = [
  "Singapore", "新加坡", "Hong Kong", "香港", "Macau", "Macao", "澳门", "澳門",
  "Monaco", "摩纳哥", "Vatican City", "梵蒂冈",
];
/** 咖啡页：结果的类型里含有其中任意一个才保留。这些名字都在 Google Places (New) 当前的类型表里。 */
export const CAFE_ALLOWED_TYPES: readonly string[] = ["coffee_shop", "cafe", "coffee_roastery", "tea_house", "juice_shop", "bakery"];
/** 咖啡页：名称含 Blue Bottle（英、日、韩、中文写法）的结果不看类型，一律放行。 */
export const CAFE_ALWAYS_ALLOWED_NAME = /blue\s*bottle|ブルーボトル|블루보틀|蓝瓶|藍瓶/i;

/** 一条 Google 结果能不能出现在这个页面的搜索里、能不能被保存。服务端过滤和保存前校验共用这一条规则。 */
export function placeTypeAllowed(type: "cafe" | "locality", place: { name: string; types: readonly string[] }): boolean {
  if (type === "cafe") {
    return CAFE_ALWAYS_ALLOWED_NAME.test(place.name) || place.types.some((t) => CAFE_ALLOWED_TYPES.includes(t));
  }
  if (place.types.some((t) => CITY_ALLOWED_TYPES.includes(t))) return true;
  const name = place.name.trim().toLocaleLowerCase();
  return place.types.includes("country") && CITY_STATE_NAMES.some((n) => n.toLocaleLowerCase() === name);
}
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
export const isBlueBottleName = (name: string) => CAFE_ALWAYS_ALLOWED_NAME.test(name);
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