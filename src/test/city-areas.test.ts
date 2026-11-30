import { describe, expect, it } from "vitest";
import { cityVisitAreas } from "@/lib/city-areas";
import { distanceKm } from "@/lib/city-selection";
import { STATUS_COLORS } from "@/lib/status";

describe("city-local visit shading", () => {
  it("fills only visited city vicinities with their shared status colors", () => {
    const city = { id: "Chicago", lat: 41.8755616, lng: -87.6244212, status: "first" as const };
    const result = cityVisitAreas([city, { ...city, id: "unvisited", status: "none" }], null);
    expect(result.features).toHaveLength(1);
    const feature = result.features[0];
    if (!feature) throw new Error("Missing visited city area");
    expect(feature.properties?.["color"]).toBe(STATUS_COLORS.first.fill);
    for (const point of feature.geometry.coordinates[0] ?? []) {
      const [lng, lat] = point;
      if (lng === undefined || lat === undefined) throw new Error("Invalid coordinate");
      expect(distanceKm(city, { lat, lng })).toBeCloseTo(5, 1);
    }
  });
});