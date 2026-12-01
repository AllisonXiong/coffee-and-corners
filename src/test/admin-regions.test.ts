import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { COAST_TOLERANCE_KM, REGION_FILL_OPACITY, REGION_LINE_MIN_SCREEN_PX, REGION_LINE_OPACITY_STOPS, REGION_LIT_STROKE_COLORS, REGION_TIER_MIN_ZOOMS,
  regionLineMinZoom, regionLineTier,
  buildRegionIndex, inRegion, kmOutsideRegion, litRegions, regionAt, regionBounds, regionCities, regionLabels, regionName,
  regionPaint, regionStatuses } from "@/lib/admin-regions";

const topology = JSON.parse(readFileSync(resolve(process.cwd(), "public/admin-regions.topojson"), "utf8")) as Topology;
const index = buildRegionIndex(topology);
const chicago = { lat: 41.8756, lng: -87.6244 };
const springfield = { lat: 39.7817, lng: -89.6501 };
const sanFrancisco = { lat: 37.7749, lng: -122.4194 };
const idOf = (p: { lat: number; lng: number }) => regionAt(index, p.lat, p.lng)?.id ?? -1;
const named = (name: string) => index.features.find((f) => f.properties.e === name)!;

describe("province / state fill", () => {
  it("finds the state a city sits in", () => {
    expect(regionAt(index, chicago.lat, chicago.lng)?.properties.e).toBe("Illinois");
    expect(regionAt(index, sanFrancisco.lat, sanFrancisco.lng)?.properties.e).toBe("California");
  });

  // The user's checklist: every one of these must light the right shape.
  it.each([
    ["Hong Kong Central", 22.2840, 114.1589, "Hong Kong"],
    ["Macau", 22.1987, 113.5439, "Macau"],
    ["Singapore", 1.3521, 103.8198, "Singapore"],
    ["Honolulu", 21.3069, -157.8583, "Hawaii"],
    ["Malé", 4.1755, 73.5093, "Maldives"],
    ["Venice", 45.4408, 12.3155, "Venice"],
    ["São Paulo", -23.5505, -46.6333, "São Paulo"],
  ])("matches %s to its region", (_city, lat, lng, region) => {
    const found = regionAt(index, lat, lng);
    expect(found?.properties.e).toBe(region);
    expect(kmOutsideRegion(found!, lat, lng)).toBeLessThanOrEqual(COAST_TOLERANCE_KM);
  });

  it("keeps Hong Kong Island and the coast fallback at 8 km", () => {
    expect(kmOutsideRegion(named("Hong Kong"), 22.2840, 114.1589)).toBe(0);
    expect(COAST_TOLERANCE_KM).toBe(8);
  });

  it("fills small territories as one whole shape", () => {
    expect(regionAt(index, 1.3521, 103.8198)?.properties).toMatchObject({ e: "Singapore", c: "SG", w: 1 });
    expect(regionAt(index, 43.7384, 7.4246)?.properties.e).toBe("Monaco");
    expect(named("Hong Kong").properties.w).toBe(1);
  });

  it("lights nothing for a city out at sea", () => {
    expect(regionAt(index, 30, -40)).toBeNull();
    expect(regionStatuses(index, [{ lat: 30, lng: -40, status: "first" }]).size).toBe(0);
  });

  it("colors a region by who has been to any city in it", () => {
    expect(regionStatuses(index, [{ ...chicago, status: "first" }]).get(idOf(chicago))).toBe("first");
    expect(regionStatuses(index, [{ ...chicago, status: "second" }]).get(idOf(chicago))).toBe("second");
    const mixed = regionStatuses(index, [{ ...chicago, status: "first" }, { ...springfield, status: "second" },
      { ...sanFrancisco, status: "first" }]);
    expect(mixed.get(idOf(chicago))).toBe("both");
    expect(mixed.get(idOf(sanFrancisco))).toBe("first");
    expect(regionStatuses(index, [{ ...chicago, status: "none" }]).size).toBe(0);
  });

  it("fills with the bubble colors at the chosen opacities and edges", () => {
    expect(regionPaint("first")).toEqual({ fill: "#9FE3C6", fillOpacity: 0.3, stroke: "#3E9C7A" });
    expect(regionPaint("second")).toEqual({ fill: "#4A2C21", fillOpacity: 0.2, stroke: "#4A2C21" });
    expect(regionPaint("both")).toEqual({ fill: "#FFE49A", fillOpacity: 0.55, stroke: "#E0A92E" });
    expect(Object.values(REGION_LIT_STROKE_COLORS)).not.toContain("#FFCB45");
    for (const status of ["first", "second", "both"] as const) {
      expect(regionPaint(status, true).fillOpacity).toBeGreaterThan(REGION_FILL_OPACITY[status]);
    }
    expect(regionPaint("none").fillOpacity).toBe(0);
  });

  it("draws only lit regions, and leaves the selected one to its own layer", () => {
    const statuses = regionStatuses(index, [{ ...chicago, status: "first" }, { ...sanFrancisco, status: "second" }]);
    expect(litRegions(index, statuses).features).toHaveLength(2);
    expect(litRegions(index, statuses, idOf(chicago)).features.map((f) => f.properties.fill)).toEqual(["#4A2C21"]);
  });

  it("starts a region's lines once it is REGION_LINE_MIN_SCREEN_PX wide on screen", () => {
    expect(index.features.every((f) => typeof f.properties.m === "number")).toBe(true);
    // Mid-sized US states are already drawn at the whole-country view (zoom about 4.2).
    for (const name of ["Indiana", "Ohio", "Kentucky", "Tennessee", "Wisconsin"]) {
      expect(REGION_TIER_MIN_ZOOMS[regionLineTier(named(name).properties)]).toBeLessThanOrEqual(4);
    }
    expect(regionLineTier(named("Texas").properties)).toBe(0);
    expect(regionLineTier(named("Rhode Island").properties)).toBeGreaterThan(regionLineTier(named("Texas").properties));
    // minzoom = log2(px * 40075 * cos(lat) / (512 * sqrt(km2))): Indiana is about 94,000 km2 near 40°N.
    expect(regionLineMinZoom(named("Indiana").properties)).toBeCloseTo(Math.log2((REGION_LINE_MIN_SCREEN_PX * 40075 * Math.cos((39.9 * Math.PI) / 180)) / (512 * Math.sqrt(94000))), 1);
    // Finely divided countries only join in when zoomed far in.
    const slovenia = index.features.filter((f) => f.properties.c === "SI").map((f) => REGION_TIER_MIN_ZOOMS[regionLineTier(f.properties)] ?? 0);
    expect(Math.min(...slovenia)).toBeGreaterThanOrEqual(7);
  });

  it("draws each internal border once, in one tier, and no coast or country border", () => {
    const tiers = index.borders.features.map((f) => f.properties.t);
    expect(new Set(tiers).size).toBe(tiers.length);
    expect(tiers.every((t) => t >= 0 && t < REGION_TIER_MIN_ZOOMS.length)).toBe(true);
    expect(REGION_LINE_OPACITY_STOPS).toEqual([[3.4, 0.15], [4.2, 0.75], [6, 0.9]]);
  });

  it("names a region in one language, falling back only when it is missing", () => {
    expect(regionName({ e: "Illinois", z: "伊利诺伊州", c: "US" }, "zh")).toBe("伊利诺伊州");
    expect(regionName({ e: "Illinois", z: "伊利诺伊州", c: "US" }, "en")).toBe("Illinois");
    expect(regionName({ e: "Illinois", z: "", c: "US" }, "zh")).toBe("Illinois");
    expect(regionName({ e: "", z: "伊利诺伊州", c: "US" }, "en")).toBe("伊利诺伊州");
  });

  it("labels only the regions asked for, at a point inside them", () => {
    const labels = regionLabels(index, regionStatuses(index, [{ ...chicago, status: "first" }]).keys(), "en");
    expect(labels.features).toHaveLength(1);
    const [lng = 0, lat = 0] = labels.features[0]?.geometry.coordinates ?? [];
    expect(regionAt(index, lat, lng)?.properties.e).toBe("Illinois");
  });

  it("lists a region's base-map cities by importance, leaving out other regions and unnamed ones", () => {
    const illinois = named("Illinois");
    const label = (name: string, rank: number, p: { lat: number; lng: number }, place = "city") =>
      ({ properties: { class: place, rank, name_en: name }, ...p });
    const cities = regionCities(index, illinois, [label("Springfield", 6, springfield), label("Chicago", 2, chicago),
      label("San Francisco", 1, sanFrancisco), label("Peoria", 3, { lat: 40.6936, lng: -89.589 }, "town"),
      { properties: { class: "city", rank: 1, name: "local only" }, lat: 40, lng: -89 },
      label("Chicago", 2, chicago)]);
    expect(cities.map((c) => c.candidate.name)).toEqual(["Chicago", "Springfield", "Peoria"]);
    expect(cities[0]?.candidate.country_code).toBe("US");
    expect(inRegion(index, illinois, sanFrancisco.lat, sanFrancisco.lng)).toBe(false);
    // Border cities stay with their own side: El Paso is Texas, Matamoros and Nuevo Laredo across the river are not.
    const texas = named("Texas");
    expect(inRegion(index, texas, 31.7619, -106.485, "US")).toBe(true);
    expect(inRegion(index, texas, 25.8690, -97.5027)).toBe(false);
    expect(inRegion(index, texas, 27.4861, -99.5069)).toBe(false);
  });

  it("matches a border city inside its own country first", () => {
    expect(regionAt(index, 31.7619, -106.485, "US")?.properties.e).toBe("Texas");
    expect(regionAt(index, 25.9017, -97.4975, "US")?.properties.e).toBe("Texas");
    expect(regionAt(index, 25.8690, -97.5027, "MX")?.properties.e).toBe("Tamaulipas");
    const lit = regionStatuses(index, [{ lat: 31.7619, lng: -106.485, status: "first", country_code: "US" }]);
    expect([...lit.keys()]).toEqual([named("Texas").id]);
    // An unknown or mismatched country falls back to every region.
    expect(regionAt(index, chicago.lat, chicago.lng, "ZZ")?.properties.e).toBe("Illinois");
  });

  it("gives a search rectangle around the region", () => {
    const [west, south, east, north] = regionBounds(named("Illinois"));
    expect(west).toBeLessThan(chicago.lng); expect(east).toBeGreaterThan(chicago.lng);
    expect(south).toBeLessThan(springfield.lat); expect(north).toBeGreaterThan(chicago.lat);
  });
});
