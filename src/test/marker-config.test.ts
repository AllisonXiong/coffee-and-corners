import { describe, expect, it } from "vitest";
import { cafeIcon, markerHeightPx, markerZoomScale } from "@/lib/marker-art";
import { GLOBAL_SIZE_MULTIPLIER, HIT_AREA_PADDING_PX } from "@/lib/marker-config";

describe("café marker sizes", () => {
  it("uses the chosen base heights at zoom 5", () => {
    expect(GLOBAL_SIZE_MULTIPLIER).toBe(1);
    expect(markerHeightPx("bear")).toBe(40);
    expect(markerHeightPx("cup")).toBe(40);
    expect(markerHeightPx("bearCup")).toBe(46);
    expect(markerHeightPx("bottle")).toBe(46);
    expect(HIT_AREA_PADDING_PX).toBe(10);
  });

  it("grows with zoom: linear between the stops, capped above zoom 11", () => {
    expect(markerZoomScale(2)).toBeCloseTo(0.8);
    expect(markerZoomScale(3)).toBeCloseTo(0.8);
    expect(markerZoomScale(4)).toBeCloseTo(0.9);
    expect(markerZoomScale(5)).toBeCloseTo(1);
    expect(markerZoomScale(6.5)).toBeCloseTo(1.15);
    expect(markerZoomScale(8)).toBeCloseTo(1.3);
    expect(markerZoomScale(11)).toBeCloseTo(1.6);
    expect(markerZoomScale(15)).toBeCloseTo(1.6);
  });

  it("gives each visit state its picture", () => {
    expect(cafeIcon("other", "first").kind).toBe("bear");
    expect(cafeIcon("other", "second").kind).toBe("cup");
    expect(cafeIcon("other", "both").kind).toBe("bearCup");
    for (const status of ["none", "first", "second", "both"] as const) expect(cafeIcon("blue_bottle", status).kind).toBe("bottle");
    expect(cafeIcon("blue_bottle", "first").url).toBe(cafeIcon("blue_bottle", "second").url);
    expect(cafeIcon("blue_bottle", "none").url).not.toBe(cafeIcon("blue_bottle", "both").url);
  });
});
