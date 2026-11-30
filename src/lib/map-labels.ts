import type { Lang } from "@/lib/i18n";

export const LABEL_FIELDS = {
  zh: ["name:zh-Hans", "name:zh", "name_zh", "name_en", "name:en"],
  en: ["name_en", "name:en", "name:zh-Hans", "name:zh", "name_zh"],
} as const;

export function labelExpression(lang: Lang): unknown[] {
  return ["coalesce", ...LABEL_FIELDS[lang].map((field) => ["get", field]), ""];
}

export type LabelFeature = {
  properties: Record<string, unknown>;
  lng: number;
  lat: number;
};

export function isNationalCapital(properties: Record<string, unknown>): boolean {
  const capital = properties["capital"];
  return capital === 2 || ((capital == null || capital === 0) && Number(properties["rank"] ?? 999) <= 1);
}

export function isCapital(properties: Record<string, unknown>): boolean {
  return isNationalCapital(properties) || properties["capital"] === 4;
}

export function cityEligible(properties: Record<string, unknown>, zoom: number): boolean {
  if (properties["class"] !== "city" || zoom < 3) return false;
  if (zoom < 4) return isNationalCapital(properties);
  if (zoom >= 8) return true;
  if (isCapital(properties)) return true;
  return zoom >= 5.5 && Number(properties["rank"] ?? 999) <= 3;
}

// Source queries include tile duplicates; cap unique visible cities, not tiles.
export function sparseCityNames(features: LabelFeature[], zoom: number): string[] {
  const sorted = features.filter((f) => cityEligible(f.properties, zoom)).sort((a, b) =>
    Number(isCapital(b.properties)) - Number(isCapital(a.properties)) ||
    Number(a.properties["rank"] ?? 999) - Number(b.properties["rank"] ?? 999) ||
    String(a.properties["name"]).localeCompare(String(b.properties["name"])));
  return [...new Set(sorted.map((f) => String(f.properties["name"] ?? "")))].filter(Boolean).slice(0, 12);
}

export function cityFilter(zoom: number, names: string[] | null = null): unknown[] {
  const nationalCapital = ["any", ["==", ["get", "capital"], 2],
    ["all", ["==", ["coalesce", ["get", "capital"], 0], 0],
      ["<=", ["coalesce", ["get", "rank"], 999], 1]]];
  const capital = ["any", nationalCapital, ["==", ["get", "capital"], 4]];
  const tier = zoom < 3 ? ["==", 1, 0] : zoom < 4 ? nationalCapital : zoom < 5.5 ? capital : zoom < 8
    ? ["any", capital, ["<=", ["coalesce", ["get", "rank"], 999], 3]] : ["==", 1, 1];
  const capped = (zoom < 4 || zoom >= 5.5 && zoom < 8) && names !== null;
  return ["all", ["==", ["get", "class"], "city"], tier,
    ...(capped ? [["in", ["get", "name"], ["literal", names]]] : [])];
}

// Reserve the area occupied by a DOM check-in pin; translated aliases of that
// same base city are suppressed spatially, without hiding namesakes elsewhere.
export function checkInExclusion(cities: { lng: number; lat: number }[]): unknown[] {
  if (!cities.length) return ["==", 1, 1];
  const coordinates = cities.map(({ lng, lat }) => {
    const ring = Array.from({ length: 32 }, (_, i) => {
      const angle = i / 32 * Math.PI * 2;
      return [lng + Math.cos(angle) * 0.045 / Math.max(0.1, Math.cos(lat * Math.PI / 180)),
        lat + Math.sin(angle) * 0.045];
    });
    const first = ring[0];
    if (first) ring.push(first);
    return [ring];
  });
  return ["!", ["within", { type: "MultiPolygon", coordinates }]];
}