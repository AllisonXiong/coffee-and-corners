// Province / state layer for the travel map. Every look and threshold is a constant here.
import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import type { Feature, FeatureCollection, MultiLineString, MultiPolygon, Point, Polygon, Position } from "geojson";
import { mesh, feature as topoFeature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { cityFromBaseProperties, countryName, type CityCandidate } from "@/lib/city-selection";
import { STATUS_COLORS, countryStatus, type Status } from "@/lib/status";

export type VisitedRegionStatus = Exclude<Status, "none">;

/** Fill: exactly the bubble colors, only more see-through. Yellow needs more opacity on cream land. */
export const REGION_FILL_OPACITY: Record<VisitedRegionStatus, number> = { first: 0.3, second: 0.2, both: 0.55 };
/** Thin edge around a lit region, in the matching bubble's edge color. */
export const REGION_LIT_STROKE_COLORS: Record<VisitedRegionStatus, string> = { first: "#3E9C7A", second: "#4A2C21", both: "#E0A92E" };
export const REGION_LIT_STROKE_OPACITY = 0.5;
export const REGION_LIT_STROKE_WIDTH = 0.8;

/** Selected region: one step deeper fill and a clearer edge. A region nobody visited uses the neutral pair. */
export const REGION_SELECTED_FILL_BOOST = 0.18;
export const REGION_SELECTED_NEUTRAL = { fill: "#8A7A66", opacity: 0.16, stroke: "#8A7A66" };
export const REGION_SELECTED_STROKE_WIDTH = 2;
export const REGION_SELECTED_STROKE_OPACITY = 0.9;
/** The map eases to the selected region and stops zooming in here, so a city-state is not blown up. */
export const REGION_FIT_MAX_ZOOM = 9;

/** 默认省/州虚线颜色：中等浅褐色，比原来更清楚；国境线不受影响。 */
export const REGION_LINE_COLOR = "#BBA68E";
/** [缩放级别, 线宽像素]：国家全景约 1px，zoom 6 起封顶 1.3px；数值越大越粗。 */
export const REGION_LINE_WIDTH_STOPS: [number, number][] = [[3.4, 1], [4.2, 1], [6, 1.3]];
/** [实线长度, 空隙长度]，单位为线宽倍数：3/3 保持清楚、疏密适中的虚线。 */
export const REGION_LINE_DASH = [3, 3];
/** [缩放级别, 不透明度]：大陆视角几乎不可见，国家视角清晰，zoom 6 起封顶；中间线性插值。 */
export const REGION_LINE_OPACITY_STOPS: [number, number][] = [[3.4, 0.15], [4.2, 0.75], [6, 0.9]];
/**
 * 一个区域在屏幕上至少有多宽（像素）才开始画它的边界线。
 * 区域宽度按 sqrt(面积) 计算，并考虑纬度（高纬度地区在屏幕上更大）。
 * 改大：线出现得更晚（要放大更多才看到）；改小：线出现得更早。改完即生效，不需要重建数据。
 */
export const REGION_LINE_MIN_SCREEN_PX = 40;
/**
 * Zoom steps of the seven line layers (region-line-0 ... region-line-6). A region joins the first step at or
 * above its own first zoom (see regionLineMinZoom); regions smaller than the last step join the last one.
 * A line shows once the regions on both of its sides have reached their step.
 */
export const REGION_TIER_MIN_ZOOMS = [3, 4, 5, 6, 7, 8, 9];

export const REGION_LABEL_COLOR = "#4A2C21";
export const REGION_LABEL_MIN_ZOOM = 4;
/** Fallback only: simplified coastlines cut into harbour cities; a city this close to a region still lights it. */
export const COAST_TOLERANCE_KM = 8;
/** How many base-map city names the region panel lists. */
export const REGION_CITY_LIMIT = 30;
export const ADMIN_REGIONS_URL = "/admin-regions.topojson";

/** e = English name, z = Chinese name, c = ISO country code, a = country key, w = whole small territory,
 * m = zoom at which the region is 1 px wide: log2(40075 * cos(lat) / (512 * sqrt(km2))), set by the data build. */
export type RegionProps = { e: string; z: string; c: string; a?: string; w?: number; m?: number };
export type RegionFeature = Feature<Polygon | MultiPolygon, RegionProps> & { id: number };
type Box = [minLng: number, minLat: number, maxLng: number, maxLat: number];
export type RegionBorders = FeatureCollection<MultiLineString, { t: number }>;
export type RegionIndex = { features: RegionFeature[]; boxes: Box[]; borders: RegionBorders };

const polygonsOf = (f: RegionFeature): Position[][][] =>
  f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;

function ringBox(ring: Position[]): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lng, lat] of ring) {
    if (lng === undefined || lat === undefined) continue;
    if (lng < box[0]) box[0] = lng;
    if (lat < box[1]) box[1] = lat;
    if (lng > box[2]) box[2] = lng;
    if (lat > box[3]) box[3] = lat;
  }
  return box;
}

function featureBox(f: RegionFeature): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const polygon of polygonsOf(f)) {
    const outer = polygon[0];
    if (!outer) continue;
    const b = ringBox(outer);
    box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]);
    box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]);
  }
  return box;
}

function largestPart(f: RegionFeature): { polygon: Position[][]; box: Box } | null {
  let best: { polygon: Position[][]; box: Box } | null = null;
  let area = -1;
  for (const polygon of polygonsOf(f)) {
    const outer = polygon[0];
    if (!outer) continue;
    const box = ringBox(outer);
    const a = (box[2] - box[0]) * (box[3] - box[1]);
    if (a > area) { area = a; best = { polygon, box }; }
  }
  return best;
}

/** minzoom = log2(REGION_LINE_MIN_SCREEN_PX * 40075 * cos(lat) / (512 * sqrt(km2))). */
export function regionLineMinZoom(props: RegionProps): number {
  return (props.m ?? 0) + Math.log2(REGION_LINE_MIN_SCREEN_PX);
}

/** Index of the line layer a region belongs to. */
export function regionLineTier(props: RegionProps): number {
  const zoom = regionLineMinZoom(props);
  const tier = REGION_TIER_MIN_ZOOMS.findIndex((step) => zoom <= step);
  return tier < 0 ? REGION_TIER_MIN_ZOOMS.length - 1 : tier;
}

/** Shapes for lookups plus the internal province / state borders, each drawn once and grouped by size tier. */
export function buildRegionIndex(topology: Topology): RegionIndex {
  const object = topology.objects["regions"] as GeometryCollection<RegionProps> | undefined;
  if (!object) throw new Error("region data is malformed");
  const collection = topoFeature(topology, object) as unknown as FeatureCollection<Polygon | MultiPolygon, RegionProps>;
  const features = collection.features.map((f, i) => Object.assign(f, { id: i + 1 }));
  const tierOf = (g: object) => regionLineTier((g as { properties?: RegionProps }).properties ?? { e: "", z: "", c: "" });
  const countryOf = (g: object) => (g as { properties?: RegionProps }).properties?.a;
  const borders: RegionBorders = { type: "FeatureCollection", features: [] };
  REGION_TIER_MIN_ZOOMS.forEach((_, t) => {
    // Coastlines (a === b) and country borders are left to the base map: no doubled lines.
    const geometry = mesh(topology, object, (a, b) => a !== b
      && countryOf(a) === countryOf(b) && Math.max(tierOf(a), tierOf(b)) === t);
    if (geometry.coordinates.length) borders.features.push({ type: "Feature", geometry, properties: { t } });
  });
  return { features, boxes: features.map(featureBox), borders };
}

let loading: Promise<RegionIndex> | null = null;
/** Fetched once, from the app's own files, the first time the travel layer needs it. */
export function loadAdminRegions(): Promise<RegionIndex> {
  loading ??= fetch(ADMIN_REGIONS_URL).then(async (response) => {
    if (!response.ok) throw new Error("region data failed to load");
    return buildRegionIndex((await response.json()) as Topology);
  }).catch((error: unknown) => { loading = null; throw error; });
  return loading;
}

function kmToRegion(f: RegionFeature, lat: number, lng: number): number {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let best = Infinity;
  for (const polygon of polygonsOf(f)) for (const ring of polygon) {
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      if (!a || !b) continue;
      const ax = ((a[0] ?? 0) - lng) * kx, ay = ((a[1] ?? 0) - lat) * ky;
      const dx = ((b[0] ?? 0) - lng) * kx - ax, dy = ((b[1] ?? 0) - lat) * ky - ay;
      const len = dx * dx + dy * dy;
      const u = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
      best = Math.min(best, Math.hypot(ax + u * dx, ay + u * dy));
    }
  }
  return best;
}

/** Bounding boxes first, exact test second, then the nearest shape within the coast tolerance. `only` keeps one country's shapes. */
function findRegion(index: RegionIndex, lat: number, lng: number, only: string | null): RegionFeature | null {
  const padLat = COAST_TOLERANCE_KM / 110.57;
  const padLng = COAST_TOLERANCE_KM / (111.32 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  const near: RegionFeature[] = [];
  for (let i = 0; i < index.features.length; i++) {
    const box = index.boxes[i], f = index.features[i];
    if (!box || !f || (only && f.properties.c !== only)) continue;
    if (lng < box[0] - padLng || lng > box[2] + padLng || lat < box[1] - padLat || lat > box[3] + padLat) continue;
    if (lng >= box[0] && lng <= box[2] && lat >= box[1] && lat <= box[3] && booleanPointInPolygon([lng, lat], f)) return f;
    near.push(f);
  }
  let closest: RegionFeature | null = null;
  let closestKm = COAST_TOLERANCE_KM;
  for (const f of near) {
    const km = kmToRegion(f, lat, lng);
    if (km <= closestKm) { closest = f; closestKm = km; }
  }
  return closest;
}

/**
 * The region containing a point. When the point's country is known, that country's regions are tried first
 * (inside, then nearest within the tolerance), so a border city is never handed to the neighbouring country
 * by the simplified border. Without a country, or when that country has no region there, every region is tried.
 */
export function regionAt(index: RegionIndex, lat: number, lng: number, country?: string | null): RegionFeature | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const code = country?.trim().toUpperCase();
  return (code ? findRegion(index, lat, lng, code) : null) ?? findRegion(index, lat, lng, null);
}

/** 0 inside the region, otherwise the distance to its edge. */
export function kmOutsideRegion(region: RegionFeature, lat: number, lng: number): number {
  return booleanPointInPolygon([lng, lat], region) ? 0 : kmToRegion(region, lat, lng);
}

/** The point belongs to this region and to no neighbour: same answer as the fill, so a city across the border is never listed here. */
export function inRegion(index: RegionIndex, region: RegionFeature, lat: number, lng: number, country?: string | null): boolean {
  return regionAt(index, lat, lng, country)?.id === region.id;
}

/** One status per lit region. Both = each member has a visited city there, not necessarily the same city. */
export function regionStatuses(index: RegionIndex, cities: { lat: number; lng: number; status: Status; country_code?: string | null }[]): Map<number, VisitedRegionStatus> {
  const byRegion = new Map<number, Status[]>();
  for (const city of cities) {
    if (city.status === "none") continue;
    const region = regionAt(index, city.lat, city.lng, city.country_code);
    if (region) byRegion.set(region.id, [...(byRegion.get(region.id) ?? []), city.status]);
  }
  const out = new Map<number, VisitedRegionStatus>();
  for (const [id, statuses] of byRegion) {
    const status = countryStatus(statuses);
    if (status !== "none") out.set(id, status);
  }
  return out;
}

export type RegionPaint = { fill: string; fillOpacity: number; stroke: string };
/** Colors of a lit region; `selected` deepens the fill one step. */
export function regionPaint(status: Status, selected = false): RegionPaint {
  if (status === "none") {
    return { fill: REGION_SELECTED_NEUTRAL.fill, fillOpacity: selected ? REGION_SELECTED_NEUTRAL.opacity : 0, stroke: REGION_SELECTED_NEUTRAL.stroke };
  }
  return { fill: STATUS_COLORS[status].fill, stroke: REGION_LIT_STROKE_COLORS[status],
    fillOpacity: Math.min(0.9, REGION_FILL_OPACITY[status] + (selected ? REGION_SELECTED_FILL_BOOST : 0)) };
}

/** Only the lit shapes, colored: a handful of features instead of feature-state on thousands. */
export function litRegions(index: RegionIndex, statuses: Map<number, VisitedRegionStatus>, skipId: number | null = null): FeatureCollection<Polygon | MultiPolygon, RegionPaint> {
  const features: Feature<Polygon | MultiPolygon, RegionPaint>[] = [];
  for (const [id, status] of statuses) {
    const f = index.features[id - 1];
    if (f && id !== skipId) features.push({ type: "Feature", geometry: f.geometry, properties: regionPaint(status) });
  }
  return { type: "FeatureCollection", features };
}

/** Only the interface language; the other one only when that name is missing. */
export function regionName(props: RegionProps, lang: "en" | "zh"): string {
  return lang === "zh" ? props.z || props.e : props.e || props.z;
}

/** The country a region belongs to; nothing for a whole-territory shape, which is its own country. */
export function regionCountryName(props: RegionProps, lang: "en" | "zh"): string | null {
  if (props.w) return null;
  return countryName(props.c, lang);
}

/** West, south, east, north of the region; of its largest piece when islands stretch it across the date line. */
export function regionBounds(f: RegionFeature): Box {
  const box = featureBox(f);
  return box[2] - box[0] > 180 ? largestPart(f)?.box ?? box : box;
}

/** A point inside the region's largest piece: the middle of its widest stretch at mid-height. */
export function regionLabelPoint(f: RegionFeature): [number, number] | null {
  const part = largestPart(f);
  if (!part) return null;
  const lat = (part.box[1] + part.box[3]) / 2;
  const crossings: number[] = [];
  for (const ring of part.polygon) {
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      if (!a || !b) continue;
      const [ax = 0, ay = 0] = a, [bx = 0, by = 0] = b;
      if ((ay > lat) !== (by > lat)) crossings.push(ax + ((lat - ay) / (by - ay)) * (bx - ax));
    }
  }
  crossings.sort((x, y) => x - y);
  let best: [number, number] | null = null;
  let width = -1;
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const from = crossings[i], to = crossings[i + 1];
    if (from === undefined || to === undefined) continue;
    if (to - from > width) { width = to - from; best = [(from + to) / 2, lat]; }
  }
  return best;
}

export function regionLabels(index: RegionIndex, ids: Iterable<number>, lang: "en" | "zh"): FeatureCollection<Point, { name: string }> {
  const features: Feature<Point, { name: string }>[] = [];
  for (const id of ids) {
    const f = index.features[id - 1];
    const point = f ? regionLabelPoint(f) : null;
    const name = f ? regionName(f.properties, lang) : "";
    if (point && name) features.push({ type: "Feature", geometry: { type: "Point", coordinates: point }, properties: { name } });
  }
  return { type: "FeatureCollection", features };
}

export type RegionCity = { key: string; rank: number; candidate: CityCandidate };
/** Base-map city names inside a region, most important first (the tiles' own rank). No request is made. */
export function regionCities(index: RegionIndex, region: RegionFeature, labels: { properties: Record<string, unknown>; lat: number; lng: number }[]): RegionCity[] {
  const seen = new Set<string>();
  const out: RegionCity[] = [];
  for (const label of labels) {
    const place = label.properties["class"];
    if (place !== "city" && place !== "town") continue;
    if (!inRegion(index, region, label.lat, label.lng)) continue;
    const candidate = cityFromBaseProperties(label.properties, { lat: label.lat, lng: label.lng },
      /^[A-Z]{2}$/.test(region.properties.c) ? region.properties.c : null);
    if (!candidate) continue;
    const key = `${candidate.name}:${label.lat.toFixed(2)}:${label.lng.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const rank = Number(label.properties["rank"] ?? 99);
    out.push({ key, candidate, rank: (Number.isFinite(rank) ? rank : 99) + (place === "town" ? 100 : 0) });
  }
  return out.sort((a, b) => a.rank - b.rank || a.candidate.name.localeCompare(b.candidate.name)).slice(0, REGION_CITY_LIMIT);
}
