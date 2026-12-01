import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { buildRegionIndex, regionAt, regionStatuses } from "@/lib/admin-regions";
import { catalogPlaces, catalogVisits, type BrandStore } from "@/lib/brand-stores";
import { isDemoId, withDemoData } from "@/lib/demo-data";
import type { MapData, Member } from "@/lib/map-data";
import { placeStatus } from "@/lib/status";

const index = buildRegionIndex(JSON.parse(readFileSync(resolve(process.cwd(), "public/admin-regions.topojson"), "utf8")) as Topology);
const me: Member = { id: "m1", map_id: "map", user_id: "o", slot: 1, letter: "O", created_at: "" };
const store = (id: string, lat: number, lng: number): BrandStore =>
  ({ id, name: `Blue Bottle ${id}`, addr: "", lat, lng, brand: "blue_bottle" }) as BrandStore;
const stores = [store("a", 37.77, -122.42), store("b", 37.78, -122.41), store("c", 40.72, -74), store("d", 42.36, -71.06)];
const empty: MapData = { places: [], visits: [] };

function statuses(data: MapData, members: Member[]) {
  const places = catalogPlaces(stores, data, "map");
  const visited = new Set(catalogVisits(data).filter((v) => v.visited).map((v) => `${v.place_id}:${v.user_id}`));
  const [first, second] = [members.find((m) => m.slot === 1), members.find((m) => m.slot === 2)];
  return places.map((p) => ({ ...p, status: placeStatus(visited.has(`${p.id}:${first?.user_id}`), visited.has(`${p.id}:${second?.user_id}`)) }));
}

describe("demo mode sample data", () => {
  const demo = withDemoData(empty, stores, [me], "map");
  const shown = statuses(demo.data, demo.members);

  it("adds a stand-in second member only when the map has none", () => {
    expect(demo.members.map((m) => m.slot)).toEqual([1, 2]);
    const partner: Member = { ...me, id: "m2", user_id: "k", slot: 2, letter: "K" };
    expect(withDemoData(empty, stores, [me, partner], "map").members).toEqual([me, partner]);
  });

  it("lights Texas as partner-only and California and Hong Kong as both", () => {
    const regions = regionStatuses(index, shown.filter((p) => p.kind === "city"));
    const id = (lat: number, lng: number) => regionAt(index, lat, lng)?.id ?? -1;
    expect(regions.get(id(30.2672, -97.7431))).toBe("second");
    expect(regions.get(id(37.7749, -122.4194))).toBe("both");
    expect(regions.get(id(22.284, 114.1589))).toBe("both");
  });

  it("shows a half and a full Blue Bottle, and other cafés as partner-only and both", () => {
    const bottles = shown.filter((p) => p.brand === "blue_bottle").map((p) => p.status).sort();
    expect(bottles).toEqual(["both", "none", "none", "second"]);
    const others = shown.filter((p) => p.kind === "cafe" && p.brand === "other").map((p) => p.status);
    expect(others.filter((s) => s === "second").length).toBeGreaterThanOrEqual(2);
    expect(others.filter((s) => s === "both").length).toBeGreaterThanOrEqual(2);
  });

  it("leaves the saved data untouched and marks everything it adds", () => {
    expect(empty).toEqual({ places: [], visits: [] });
    expect(demo.data.places.every((p) => isDemoId(p.id))).toBe(true);
    expect(demo.data.visits.every((v) => isDemoId(v.id))).toBe(true);
  });
});
