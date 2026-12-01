// Province / state fill for the travel layer. Tweak the look here.
export const REGION_FILL_OPACITY = 0.4;
/** Lighter relatives of the O / K / OK status colors: the fill is a backdrop, city bubbles keep the full colors. */
export const REGION_FILL_COLORS = { first: "#7DDCB5", second: "#7A4A38", both: "#FFCB45" } as const;
export const REGION_UNVISITED_FILL = "#FFFFFF";
export const REGION_OUTLINE_COLOR = "#9C8B7E";
export const REGION_LABEL_COLOR = "#4A2C21";
/** Below this zoom the outline is a thin solid line: dashes on ~4,300 shapes at world zoom are costly and noisy. */
export const REGION_DASH_MIN_ZOOM = 3;
export const REGION_LABEL_MIN_ZOOM = 4;
/** Simplified coastlines cut into harbour cities; a city this close to a region still lights it. */
export const COAST_TOLERANCE_KM = 5;
export const ADMIN_REGIONS_URL = "/admin-regions.topojson";

import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import type { Feature, FeatureCollection, MultiPolygon, Point, Polygon, Position } from "geojson";
import { feature as topoFeature } from "topojson-client";
import type { Topology } from "topojson-specification";
import { countryStatus, type Status } from "@/lib/status";

/** e = English name, z = Chinese name, c = ISO country code, w = whole small territory (Admin-0 shape). */
export type RegionProps = { e: string; z: string; c: string; w?: number };
export type RegionFeature = Feature<Polygon | MultiPolygon, RegionProps> & { id: number };
type Box = [minLng: number, minLat: number, maxLng: number, maxLat: number];
export type RegionIndex = { collection: FeatureCollection<Polygon | MultiPolygon, RegionProps>; features: RegionFeature[]; boxes: Box[] };
export type VisitedRegionStatus = Exclude<Status, "none">;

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

export function buildRegionIndex(collection: FeatureCollection<Polygon | MultiPolygon, RegionProps>): RegionIndex {
  const features = collection.features.map((f, i) => Object.assign(f, { id: i + 1 }));
  const boxes = features.map((f) => {
    const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const polygon of polygonsOf(f)) {
      const outer = polygon[0];
      if (!outer) continue;
      const b = ringBox(outer);
      box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]);
      box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]);
    }
    return box;
  });
  return { collection, features, boxes };
}

let loading: Promise<RegionIndex> | null = null;
/** Fetched once, from the app's own files, the first time the travel layer needs it. */
export function loadAdminRegions(): Promise<RegionIndex> {
  loading ??= fetch(ADMIN_REGIONS_URL).then(async (response) => {
    if (!response.ok) throw new Error("region data failed to load");
    const topology = (await response.json()) as Topology;
    const object = topology.objects["regions"];
    if (!object) throw new Error("region data is malformed");
    return buildRegionIndex(topoFeature(topology, object) as unknown as FeatureCollection<Polygon | MultiPolygon, RegionProps>);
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

/** The region containing a point: bounding boxes first, exact test second, then the coast tolerance. */
export function regionAt(index: RegionIndex, lat: number, lng: number): RegionFeature | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const padLat = COAST_TOLERANCE_KM / 110.57;
  const padLng = COAST_TOLERANCE_KM / (111.32 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  const near: RegionFeature[] = [];
  for (let i = 0; i < index.features.length; i++) {
    const box = index.boxes[i], f = index.features[i];
    if (!box || !f) continue;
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

/** One status per lit region. Both = each member has a visited city there, not necessarily the same city. */
export function regionStatuses(index: RegionIndex, cities: { lat: number; lng: number; status: Status }[]): Map<number, VisitedRegionStatus> {
  const byRegion = new Map<number, Status[]>();
  for (const city of cities) {
    if (city.status === "none") continue;
    const region = regionAt(index, city.lat, city.lng);
    if (region) byRegion.set(region.id, [...(byRegion.get(region.id) ?? []), city.status]);
  }
  const out = new Map<number, VisitedRegionStatus>();
  for (const [id, statuses] of byRegion) {
    const status = countryStatus(statuses);
    if (status !== "none") out.set(id, status);
  }
  return out;
}

/** Only the interface language; the other one only when that name is missing. */
export function regionName(props: RegionProps, lang: "en" | "zh"): string {
  return lang === "zh" ? props.z || props.e : props.e || props.z;
}

/** A point inside the region's largest piece: the middle of its widest stretch at mid-height. */
export function regionLabelPoint(f: RegionFeature): [number, number] | null {
  let largest: Position[][] | null = null;
  let largestBox: Box | null = null;
  let area = -1;
  for (const polygon of polygonsOf(f)) {
    const outer = polygon[0];
    if (!outer) continue;
    const b = ringBox(outer);
    const a = (b[2] - b[0]) * (b[3] - b[1]);
    if (a > area) { area = a; largest = polygon; largestBox = b; }
  }
  if (!largest || !largestBox) return null;
  const lat = (largestBox[1] + largestBox[3]) / 2;
  const crossings: number[] = [];
  for (const ring of largest) {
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

export function regionLabels(index: RegionIndex, statuses: Map<number, VisitedRegionStatus>, lang: "en" | "zh"): FeatureCollection<Point, { name: string }> {
  const features: Feature<Point, { name: string }>[] = [];
  for (const id of statuses.keys()) {
    const f = index.features[id - 1];
    const point = f ? regionLabelPoint(f) : null;
    const name = f ? regionName(f.properties, lang) : "";
    if (point && name) features.push({ type: "Feature", geometry: { type: "Point", coordinates: point }, properties: { name } });
  }
  return { type: "FeatureCollection", features };
}
