import circle from "@turf/circle";
import { STATUS_COLORS, type Status } from "@/lib/status";

// This is a city-centre vicinity, not an administrative boundary.
export function cityVisitAreas(cities: { id: string; lat: number; lng: number; status: Status }[], selectedId: string | null) {
  return {
    type: "FeatureCollection" as const,
    features: cities.filter((city) => city.status !== "none").map((city) =>
      circle([city.lng, city.lat], 5, { steps: 64, units: "kilometers", properties: {
        id: city.id, color: STATUS_COLORS[city.status].fill,
        opacity: selectedId && selectedId !== city.id ? 0.063 : 0.18,
      } })),
  };
}