import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BACKFILL_ROW_LIMIT, biasCafeSearch, countryFromAddress, isBlueBottleName, placesCacheKey, placesQuerySchema,
  PLACES_DEBOUNCE_MS, PLACES_MIN_QUERY_LENGTH, PLACES_FIELD_MASK, placesSearchBody, placeTypeAllowed,
} from "@/lib/places-contract";
import { countryCodeAt } from "@/lib/country-boundaries";
import { nearbyBlueBottle } from "@/lib/brand-stores";
import { enrichGoogleCity, fetchGooglePlaces } from "@/lib/places-search.server";

afterEach(() => { vi.unstubAllGlobals(); });
const input = { query: "Seattle", type: "locality", lang: "en", lat: 47.61, lng: -122.33 } as const;
const place = (id: string, name: string, country: string, types: string[] = ["locality", "political"]) => ({ id, types, primaryType: types[0], displayName: { text: name },
  formattedAddress: `${name}, WA, ${country}`, location: { latitude: 47.61, longitude: -122.33 },
  googleMapsUri: `https://www.google.com/maps/place/?q=place_id:${id}` });

describe("Google Places search contract", () => {
  it("waits 500 ms and requires at least 2 characters", () => {
    expect(PLACES_DEBOUNCE_MS).toBe(500);
    expect(PLACES_MIN_QUERY_LENGTH).toBe(2);
    expect(placesQuerySchema.safeParse({ ...input, query: "S" }).success).toBe(false);
    expect(placesQuerySchema.safeParse({ ...input, query: "西雅" }).success).toBe(true);
  });
  it("rejects unpaired or out-of-range map coordinates", () => {
    expect(placesQuerySchema.safeParse({ query: "Seattle", type: "locality", lang: "en", lat: 47 }).success).toBe(false);
    expect(placesQuerySchema.safeParse({ ...input, lng: 181 }).success).toBe(false);
  });
  it("uses only the required fields and a 20000 m bias", () => {
    expect(PLACES_FIELD_MASK).toBe("places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri,places.types,places.primaryType");
    expect(placesSearchBody(input)).toEqual({ textQuery: "Seattle", languageCode: "en", includedType: "locality", pageSize: 6,
      locationBias: { circle: { center: { latitude: 47.61, longitude: -122.33 }, radius: 20000 } } });
  });
  it("returns no more than 6 places", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ places: Array.from({ length: 9 }, (_, i) => place(`id-${i}`, "Seattle", "USA")) }))));
    const reply = await fetchGooglePlaces(input, "test-only-credential");
    expect(reply.ok && reply.results.length).toBe(6);
  });
  it("retries rejected locality without includedType, never switching to another Google API", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ places: [place("city", "Seattle", "USA")] })));
    vi.stubGlobal("fetch", fetcher);
    expect((await fetchGooglePlaces(input, "test-only-credential")).ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.map((call) => call[0])).toEqual([
      "https://places.googleapis.com/v1/places:searchText", "https://places.googleapis.com/v1/places:searchText",
    ]);
    const secondInit = fetcher.mock.calls[1]?.[1] as RequestInit | undefined;
    expect(JSON.parse(String(secondInit?.body))).not.toHaveProperty("includedType");
  });
  it("never returns a Google error payload", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "provider-private-diagnostics" } }), { status: 403 })));
    expect(await fetchGooglePlaces(input, "test-only-credential")).toEqual({ ok: false, error: "unavailable" });
  });
  it("shares keyword cache across map moves but never across accounts or languages", () => {
    expect(placesCacheKey("me", input)).toEqual(placesCacheKey("me", { ...input, lat: 40, query: " seattle " }));
    expect(placesCacheKey("me", input)).not.toEqual(placesCacheKey("partner", input));
    expect(placesCacheKey("me", input)).not.toEqual(placesCacheKey("me", { ...input, lang: "zh-CN" }));
  });
  it("limits a search inside a selected region to its rectangle", () => {
    const bounds = { south: 37, west: -91.5, north: 42.5, east: -87.5 };
    const body = placesSearchBody({ ...input, bounds });
    expect(body).toMatchObject({ locationRestriction: { rectangle: {
      low: { latitude: 37, longitude: -91.5 }, high: { latitude: 42.5, longitude: -87.5 } } } });
    expect(body).toMatchObject({ includedType: "locality", strictTypeFiltering: true });
    expect(body).not.toHaveProperty("locationBias");
    const second = placesSearchBody({ ...input, bounds }, true, false);
    expect(second).toMatchObject({ locationBias: { circle: { center: { latitude: 39.75, longitude: -89.5 }, radius: 50000 } } });
    expect(second).not.toHaveProperty("locationRestriction");
    expect(placesSearchBody(input)).not.toHaveProperty("strictTypeFiltering");
    expect(placesCacheKey("me", { ...input, bounds })).not.toEqual(placesCacheKey("me", input));
    expect(placesQuerySchema.safeParse({ ...input, bounds: { ...bounds, north: 30 } }).success).toBe(false);
  });
  it("matches a Blue Bottle within 150 meters, not beyond it", () => {
    const coordinates = { lat: 0, lng: 0 };
    const near = { id: "near", lat: 0.00134, lng: 0 };
    const far = { id: "far", lat: 0.00136, lng: 0 };
    expect(nearbyBlueBottle([far, near], coordinates)?.id).toBe("near");
    expect(nearbyBlueBottle([far], coordinates)).toBeUndefined();
    expect(isBlueBottleName("BLUE BOTTLE Coffee")).toBe(true);
  });
  it("extracts country from the last address segment", () => {
    expect(countryFromAddress("Seattle, WA, United States")).toBe("United States");
    expect(countryFromAddress("西雅图，华盛顿州，美国")).toBe("美国");
    expect(countryFromAddress("加拿大安大略省渥太华", "加拿大")).toBe("加拿大");
  });
  it("determines country codes locally and returns null offshore", () => {
    expect(countryCodeAt(47.61, -122.33)).toBe("US");
    expect(countryCodeAt(48.86, 2.35)).toBe("FR");
    expect(countryCodeAt(0, -140)).toBeNull();
  });
  it("fills both languages only for the same Google place ID", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ places: [place("city", "西雅图", "美国")] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ places: [place("city", "Seattle", "United States")] })));
    vi.stubGlobal("fetch", fetcher);
    const reply = await enrichGoogleCity({ name: "Seattle", lat: input.lat, lng: input.lng, google_place_id: "city" }, "test-only-credential");
    expect(reply.ok && reply.fields).toMatchObject({ name_zh: "西雅图", name_en: "Seattle", country_zh: "美国", country_en: "United States", country_code: "US", names_complete: true });
    expect(fetcher.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body))["languageCode"])).toEqual(["zh-CN", "en"]);
  });
  it("does not mark names complete when one language is missing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ places: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ places: [place("city", "Seattle", "USA")] }))));
    expect(await enrichGoogleCity({ name: "Seattle", lat: input.lat, lng: input.lng }, "test-only-credential")).toEqual({ ok: false, error: "unavailable" });
  });
  it("caps a backfill batch at 20 rows", () => { expect(BACKFILL_ROW_LIMIT).toBe(20); });
});

describe("café search location bias", () => {
  it("does not lean towards the United States in the default country-wide view", () => {
    expect(biasCafeSearch("US", 3.5)).toBe(false);
  });
  it("uses the map centre when the view is abroad", () => {
    expect(biasCafeSearch("JP", 4)).toBe(true);
  });
  it("uses the map centre when zoomed in on one area at home", () => {
    expect(biasCafeSearch("US", 11)).toBe(true);
  });
  it("recognises Blue Bottle names in local scripts", () => {
    expect(isBlueBottleName("ブルーボトルコーヒー 銀座カフェ")).toBe(true);
    expect(isBlueBottleName("블루보틀 성수 카페")).toBe(true);
  });
});

describe("search and add type whitelist", () => {
  it("keeps cities and provinces on the travel page and drops schools, sights and districts", () => {
    expect(placeTypeAllowed("locality", { name: "Kyoto", types: ["locality", "political"] })).toBe(true);
    expect(placeTypeAllowed("locality", { name: "Ontario", types: ["administrative_area_level_1", "political"] })).toBe(true);
    expect(placeTypeAllowed("locality", { name: "Cook County", types: ["administrative_area_level_2", "political"] })).toBe(true);
    expect(placeTypeAllowed("locality", { name: "Kyoto University", types: ["university", "point_of_interest"] })).toBe(false);
    expect(placeTypeAllowed("locality", { name: "Shibuya", types: ["sublocality_level_1", "sublocality", "political"] })).toBe(false);
  });
  it("lets city-states through even when their only type is country, but no other country", () => {
    for (const name of ["Singapore", "Hong Kong", "Macau", "Monaco", "Vatican City"]) {
      expect(placeTypeAllowed("locality", { name, types: ["country", "political"] })).toBe(true);
    }
    expect(placeTypeAllowed("locality", { name: "Japan", types: ["country", "political"] })).toBe(false);
  });
  it("keeps coffee places on the coffee page and always lets Blue Bottle through", () => {
    for (const type of ["coffee_shop", "cafe", "coffee_roastery", "tea_house", "juice_shop", "bakery"]) {
      expect(placeTypeAllowed("cafe", { name: "Somewhere", types: [type, "food"] })).toBe(true);
    }
    expect(placeTypeAllowed("cafe", { name: "Central Hospital", types: ["hospital"] })).toBe(false);
    expect(placeTypeAllowed("cafe", { name: "ブルーボトルコーヒー 銀座", types: ["store"] })).toBe(true);
    expect(placeTypeAllowed("cafe", { name: "蓝瓶咖啡", types: [] })).toBe(true);
  });
  it("filters on the server, so a school never comes back from a city search", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ places: [
      place("school", "Seattle High School", "USA", ["school"]), place("city", "Seattle", "USA")] }))));
    const reply = await fetchGooglePlaces(input, "test-only-credential");
    expect(reply.ok && reply.results.map((p) => p.place_id)).toEqual(["city"]);
  });
});
