import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { buildRegionIndex, regionAt, regionLabels, regionName, regionStatuses, type RegionProps } from "@/lib/admin-regions";

const topology = JSON.parse(readFileSync(resolve(process.cwd(), "public/admin-regions.topojson"), "utf8")) as Topology;
const index = buildRegionIndex(feature(topology, topology.objects["regions"]!) as unknown as FeatureCollection<Polygon | MultiPolygon, RegionProps>);
const chicago = { lat: 41.8756, lng: -87.6244 };
const springfield = { lat: 39.7817, lng: -89.6501 };
const sanFrancisco = { lat: 37.7749, lng: -122.4194 };
const idOf = (p: { lat: number; lng: number }) => regionAt(index, p.lat, p.lng)?.id ?? -1;

describe("province / state fill", () => {
  it("finds the state a city sits in", () => {
    expect(regionAt(index, chicago.lat, chicago.lng)?.properties.e).toBe("Illinois");
    expect(regionAt(index, sanFrancisco.lat, sanFrancisco.lng)?.properties.e).toBe("California");
  });

  it("fills small city-states as one whole country", () => {
    const singapore = regionAt(index, 1.3521, 103.8198);
    expect(singapore?.properties).toMatchObject({ e: "Singapore", c: "SG", w: 1 });
    expect(regionAt(index, 43.7384, 7.4246)?.properties.e).toBe("Monaco");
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

  it("names a region in one language, falling back only when it is missing", () => {
    expect(regionName({ e: "Illinois", z: "伊利诺伊州", c: "US" }, "zh")).toBe("伊利诺伊州");
    expect(regionName({ e: "Illinois", z: "伊利诺伊州", c: "US" }, "en")).toBe("Illinois");
    expect(regionName({ e: "Illinois", z: "", c: "US" }, "zh")).toBe("Illinois");
    expect(regionName({ e: "", z: "伊利诺伊州", c: "US" }, "en")).toBe("伊利诺伊州");
  });

  it("labels only lit regions, at a point inside them", () => {
    const labels = regionLabels(index, regionStatuses(index, [{ ...chicago, status: "first" }]), "en");
    expect(labels.features).toHaveLength(1);
    const [lng = 0, lat = 0] = labels.features[0]?.geometry.coordinates ?? [];
    expect(regionAt(index, lat, lng)?.properties.e).toBe("Illinois");
  });
});
