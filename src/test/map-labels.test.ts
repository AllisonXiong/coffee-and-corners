import { describe, expect, it } from "vitest";
import { expression } from "@maplibre/maplibre-gl-style-spec";
import { checkInExclusion, cityEligible, cityFilter, labelExpression, sparseCityNames } from "@/lib/map-labels";

function evaluate(input: unknown, properties: Record<string, unknown>) {
  const parsed = expression.createExpression(input, "filter");
  if (parsed.result === "error") throw new Error(JSON.stringify(parsed.value));
  return parsed.value.evaluate({ zoom: 6 }, { type: "Point", properties, geometry: [] });
}

describe("single-language base map", () => {
  const properties = { "name:zh-Hans": "华盛顿", "name:zh": "华盛顿;華盛頓", name_en: "Washington", name: "Washington" };
  it("prefers the actual Simplified Chinese tile field over mixed-script aliases", () => {
    expect(evaluate(labelExpression("zh"), properties)).toBe("华盛顿");
  });
  it("uses only the English name", () => {
    expect(evaluate(labelExpression("en"), properties)).toBe("Washington");
  });
  it("falls back to English when Chinese is unavailable", () => {
    expect(evaluate(labelExpression("zh"), { name_en: "Chicago", name: "local" })).toBe("Chicago");
  });
  it("falls back to Chinese in English mode, never an unclassified local name", () => {
    expect(evaluate(labelExpression("en"), { "name:zh-Hans": "东京", name: "東京" })).toBe("东京");
    expect(evaluate(labelExpression("en"), { name: "東京", "name:latin": "Tokyo-local" })).toBe("");
  });
});

describe("sparse city zoom tiers", () => {
  const capital = { class: "city", capital: 2, rank: 8 };
  const stateCapital = { class: "city", capital: 4, rank: 8 };
  const major = { class: "city", rank: 3 };
  const minor = { class: "city", rank: 9 };
  it("shows national capitals by default from zoom 3, but no state capitals", () => {
    expect(evaluate(cityFilter(2.99), capital)).toBe(false);
    expect(evaluate(cityFilter(3), capital)).toBe(true);
    expect(evaluate(cityFilter(3.99), stateCapital)).toBe(false);
  });
  it("shows national capitals at zoom 4", () => {
    expect(evaluate(cityFilter(4), capital)).toBe(true);
  });
  it("shows first-level administrative capitals from zoom 4", () => {
    expect(evaluate(cityFilter(4), stateCapital)).toBe(true);
  });
  it("uses rank 1 when capital data is absent", () => {
    expect(evaluate(cityFilter(4), { class: "city", rank: 1 })).toBe(true);
    expect(evaluate(cityFilter(4), { class: "city", rank: 2 })).toBe(false);
  });
  it("adds major cities only at zoom 5.5", () => {
    expect(evaluate(cityFilter(5.49), major)).toBe(false);
    expect(evaluate(cityFilter(5.5), major)).toBe(true);
  });
  it("shows all cities from zoom 8", () => {
    expect(evaluate(cityFilter(7.99), minor)).toBe(false);
    expect(evaluate(cityFilter(8), minor)).toBe(true);
  });
  it("never shows towns, villages, neighborhoods or state names", () => {
    for (const kind of ["town", "village", "suburb", "neighbourhood", "state"]) {
      expect(evaluate(cityFilter(12), { class: kind, capital: 2, rank: 1 })).toBe(false);
    }
  });
  it("caps the middle tier at 12 unique cities and prioritizes capitals", () => {
    const features = Array.from({ length: 30 }, (_, i) => ({ properties: { class: "city", rank: 2, name: `City ${i}` }, lng: i, lat: 0 }));
    features.push({ properties: { ...capital, name: "Capital" }, lng: 0, lat: 0 });
    const names = sparseCityNames([...features, ...features], 6);
    expect(names).toHaveLength(12);
    expect(names[0]).toBe("Capital");
    expect(evaluate(cityFilter(6, names), { ...major, name: "Excluded" })).toBe(false);
  });
  it("keeps candidate selection consistent with the map filter", () => {
    for (const zoom of [3.99, 4, 5.49, 5.5, 7.99, 8]) {
      for (const properties of [capital, stateCapital, major, minor]) {
        expect(cityEligible(properties, zoom)).toBe(evaluate(cityFilter(zoom), properties));
      }
    }
  });
  it("builds closed exclusion rings around check-in positions only", () => {
    const filter = checkInExclusion([{ lng: -87.63, lat: 41.88 }]);
    const parsed = expression.createExpression(filter, "filter");
    expect(parsed.result).toBe("success");
    expect(evaluate(checkInExclusion([]), {})).toBe(true);
  });
});