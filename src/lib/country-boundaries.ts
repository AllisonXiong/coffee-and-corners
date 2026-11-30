import booleanPointInPolygon from "@turf/boolean-point-in-polygon";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import countriesRaw from "../../public/countries-110m.geojson?raw";

const countries = JSON.parse(countriesRaw) as FeatureCollection<Polygon | MultiPolygon, { code: string }>;

/** The same bundled Natural Earth data as the map; never calls Google Geocoding. */
export function countryCodeAt(lat: number, lng: number): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return countries.features.find((feature) => booleanPointInPolygon([lng, lat], feature))?.properties.code ?? null;
}