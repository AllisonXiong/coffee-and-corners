import { describe, expect, it } from "vitest";
import { catalogPlaces, catalogVisits, needsVerification, storePlaceId, validStoreCoordinates, type BrandStore } from "@/lib/brand-stores";
import type { MapData, Place } from "@/lib/map-data";
import { countStatuses, placeStatus } from "@/lib/status";

const store: BrandStore = { id: "sf-ferry-building", brand: "blue_bottle", name: "Ferry Building", addr: "1 Ferry Building, Shop 7, San Francisco, CA", region: "sf", lat: 37.7956, lng: -122.3937, confidence: "C_unverified_may_be_closed", coord_quality: "estimated", country_code: "US", country: "United States" };
const secondStore: BrandStore = { ...store, id: "sf-mint-plaza", name: "Mint Plaza", confidence: "B_official_blog_list" };
function linked(archived = false): Place { return { id: "place-1", map_id: "map-1", brand_store_id: store.id, kind: "cafe", brand: "blue_bottle", name: store.name, address: store.addr, lat: store.lat, lng: store.lng, archived, country: "United States", country_code: "US", country_en: null, country_zh: null, name_en: null, name_zh: null, names_complete: false, external_id: null, google_place_id: null, maps_url: null, confidence: null, created_at: "2026-11-30", created_by: "owner" }; }

describe("shared Blue Bottle catalog", () => {
  it("shows all catalog stores without adding map place rows first", () => {
    const places = catalogPlaces([store, secondStore], { places: [], visits: [] }, "map-1");
    expect(places.map((p) => p.id)).toEqual(["store:sf-ferry-building", "store:sf-mint-plaza"]);
    expect(places[0]?.address).toBe("1 Ferry Building, Shop 7, San Francisco, CA");
    expect(places[0]?.coord_quality).toBe("estimated");
  });
  it("marks every confidence beginning with C as unverified", () => {
    expect(needsVerification("C_unverified_may_be_closed")).toBe(true);
    expect(needsVerification("C_other_source")).toBe(true);
    expect(needsVerification("B_official_blog_list")).toBe(false);
  });
  it("hides a catalog store only on the map with an archived linked row", () => {
    const stores = [store, secondStore];
    expect(catalogPlaces(stores, { places: [linked(true)], visits: [] }, "map-1")).toHaveLength(1);
    expect(catalogPlaces(stores, { places: [], visits: [] }, "map-2")).toHaveLength(2);
  });
  it("counts non-hidden stores as the progress denominator", () => {
    const places = catalogPlaces([store, secondStore], { places: [linked(true)], visits: [] }, "map-1");
    const counts = countStatuses(places.map(() => placeStatus(false, false)));
    expect(counts.none + counts.first + counts.second + counts.both).toBe(1);
  });
  it("does not duplicate a store after its first check-in creates a linked row", () => {
    expect(catalogPlaces([store], { places: [linked()], visits: [] }, "map-1")).toHaveLength(1);
  });
  it("maps stored visits to the same presentation ID as the catalog marker", () => {
    const data: MapData = { places: [linked()], visits: [{ id: "visit-1", place_id: "place-1", map_id: "map-1", user_id: "owner", visited: true, visited_on: null, note: null, updated_at: "2026-11-30" }] };
    expect(catalogVisits(data)[0]?.place_id).toBe(storePlaceId(store.id));
    expect(catalogVisits(data)[0]?.visited).toBe(true);
  });
  it("includes map-owned supplemental Blue Bottle stores in the same denominator", () => {
    const supplement = { ...linked(), id: "supplement-1", brand_store_id: null };
    const places = catalogPlaces([store], { places: [supplement], visits: [] }, "map-1");
    expect(places.filter((p) => p.brand === "blue_bottle")).toHaveLength(2);
    expect(catalogPlaces([store], { places: [{ ...supplement, archived: true }], visits: [] }, "map-1")).toHaveLength(1);
  });
  it("rejects invalid supplemental coordinates", () => {
    expect(validStoreCoordinates(37.7956, -122.3937)).toBe(true);
    expect(validStoreCoordinates(91, 0)).toBe(false);
    expect(validStoreCoordinates(0, -181)).toBe(false);
    expect(validStoreCoordinates(NaN, 0)).toBe(false);
  });
});