import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";

import {
  CAFE_ICON_OFFSET,
  cafeImageKey,
  drawCafeMarker,
  type Brand,
} from "@/lib/marker-art";
import { STATUS_COLORS, countryStatus, statusLabel, type Status } from "@/lib/status";
import { useI18n } from "@/lib/i18n";

maplibregl.setWorkerUrl(workerUrl);

export type MapPlace = {
  id: string;
  kind: "city" | "cafe";
  name: string;
  lat: number;
  lng: number;
  countryCode: string | null;
  brand: Brand;
  status: Status;
};

export type MapLayerName = "coffee" | "travel";

type Props = {
  layer: MapLayerName;
  places: MapPlace[];
  firstLetter: string;
  secondLetter: string;
  placing: boolean;
  onSelect: (placeId: string | null) => void;
  onPlace: (coords: { lat: number; lng: number }) => void;
};

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const US_BOUNDS: [[number, number], [number, number]] = [
  [-125, 24],
  [-66, 50],
];
const LONG_PRESS_MS = 600;

type LooseLayer = {
  id: string;
  type: string;
  "source-layer"?: string;
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
};

/** Recolors the base map into cream land, pale blue water and faint roads. */
async function loadPaperStyle(): Promise<StyleSpecification> {
  const response = await fetch(STYLE_URL);
  if (!response.ok) throw new Error("map style failed to load");
  const style = (await response.json()) as StyleSpecification;
  const layers = style.layers as unknown as LooseLayer[];
  const hide = (l: LooseLayer) => {
    l.layout = { ...l.layout, visibility: "none" };
  };
  for (const l of layers) {
    const source = l["source-layer"];
    if (l.type === "background") {
      l.paint = { "background-color": "#FBF2E1" };
    } else if (source === "water" && l.type === "fill") {
      l.paint = { ...l.paint, "fill-color": "#CFE8F5", "fill-antialias": true };
    } else if (source === "waterway" && l.type === "line") {
      l.paint = { ...l.paint, "line-color": "#C4E0F0" };
    } else if (source === "building" || source === "aeroway") {
      hide(l);
    } else if (
      l.type === "fill" &&
      (source === "landcover" || source === "landuse" || source === "park")
    ) {
      l.paint = { ...l.paint, "fill-color": "#EEF1D6", "fill-opacity": 0.45 };
    } else if (source === "transportation" && l.type === "line") {
      l.paint = { ...l.paint, "line-color": "#E9D8BD", "line-opacity": 0.4 };
    } else if (source === "boundary" && l.type === "line") {
      l.paint = { ...l.paint, "line-color": "#D8BF9C", "line-dasharray": [2, 2] };
    } else if (l.type === "symbol") {
      if (source === "transportation_name") hide(l);
      else
        l.paint = {
          ...l.paint,
          "text-color": "#8C7460",
          "text-halo-color": "#FFF9F0",
          "text-halo-width": 1.2,
        };
    }
  }
  return style;
}

export default function WorldMap(props: Props) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef(new Map<string, maplibregl.Marker>());
  const propsRef = useRef(props);
  propsRef.current = props;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let map: maplibregl.Map | null = null;
    let pressTimer: ReturnType<typeof setTimeout> | undefined;
    let suppressClickUntil = 0;

    void loadPaperStyle()
      .then((style) => {
        if (cancelled) return;
        map = new maplibregl.Map({
          container,
          style,
          bounds: US_BOUNDS,
          fitBoundsOptions: { padding: 40 },
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
        });
        mapRef.current = map;
        const m = map;
        m.touchZoomRotate.disableRotation();
        m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-left");

        m.on("load", () => {
          const firstSymbol = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
          m.addSource("countries", { type: "geojson", data: "/countries-110m.geojson" });
          m.addLayer(
            {
              id: "country-fill",
              type: "fill",
              source: "countries",
              filter: ["in", ["get", "code"], ["literal", []]],
              paint: { "fill-color": "#FFE49A", "fill-opacity": 0.18 },
            },
            firstSymbol,
          );
          m.addSource("cafes", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
            cluster: true,
            clusterRadius: 48,
            clusterMaxZoom: 12,
            clusterProperties: { visited: ["+", ["case", ["get", "visited"], 1, 0]] },
          });
          m.addLayer({
            id: "cafe-clusters",
            type: "circle",
            source: "cafes",
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "#FFF4E6",
              "circle-stroke-color": "#4A2C21",
              "circle-stroke-width": 2.5,
              "circle-radius": ["step", ["get", "point_count"], 22, 10, 27, 50, 33],
            },
          });
          m.addLayer({
            id: "cafe-cluster-count",
            type: "symbol",
            source: "cafes",
            filter: ["has", "point_count"],
            layout: {
              "text-field": [
                "concat",
                ["to-string", ["get", "visited"]],
                " / ",
                ["to-string", ["get", "point_count"]],
              ],
              "text-font": ["Noto Sans Bold"],
              "text-size": 12,
              "text-allow-overlap": true,
            },
            paint: { "text-color": "#4A2C21" },
          });
          m.addLayer({
            id: "cafe-points",
            type: "symbol",
            source: "cafes",
            filter: ["!", ["has", "point_count"]],
            layout: {
              "icon-image": ["get", "icon"],
              "icon-offset": CAFE_ICON_OFFSET,
              "icon-allow-overlap": true,
            },
          });
          if (!cancelled) setReady(true);
        });

        const cafeLayers = ["cafe-points", "cafe-clusters"];
        m.on("click", (e) => {
          // MapLibre dispatches its map click before the DOM marker listener.
          // Do not clear selection when the click originated from a city pin.
          const target = e.originalEvent.target;
          if (target instanceof Element && target.closest(".city-pin")) return;
          if (Date.now() < suppressClickUntil) return;
          const hits = m.getLayer("cafe-points")
            ? m.queryRenderedFeatures(e.point, { layers: cafeLayers })
            : [];
          const hit = hits[0];
          if (hit) {
            const clusterId: unknown = hit.properties["cluster_id"];
            if (typeof clusterId === "number") {
              const source = m.getSource<GeoJSONSource>("cafes");
              const center = (hit.geometry as unknown as { coordinates: [number, number] }).coordinates;
              void source?.getClusterExpansionZoom(clusterId).then((zoom) => {
                m.easeTo({ center, zoom });
              });
              return;
            }
            const id: unknown = hit.properties["id"];
            if (typeof id === "string") propsRef.current.onSelect(id);
            return;
          }
          if (propsRef.current.placing) {
            propsRef.current.onPlace({ lat: e.lngLat.lat, lng: e.lngLat.lng });
            return;
          }
          propsRef.current.onSelect(null);
        });
        for (const id of cafeLayers) {
          m.on("mouseenter", id, () => (m.getCanvas().style.cursor = "pointer"));
          m.on("mouseleave", id, () => (m.getCanvas().style.cursor = ""));
        }

        // Long-press on the coffee layer drops a new café.
        const cancelPress = () => clearTimeout(pressTimer);
        const startPress = (lngLat: maplibregl.LngLat) => {
          cancelPress();
          if (propsRef.current.layer !== "coffee") return;
          pressTimer = setTimeout(() => {
            suppressClickUntil = Date.now() + 700;
            propsRef.current.onPlace({ lat: lngLat.lat, lng: lngLat.lng });
          }, LONG_PRESS_MS);
        };
        m.on("mousedown", (e) => {
          if (e.originalEvent.button === 0) startPress(e.lngLat);
        });
        m.on("touchstart", (e) => {
          if (e.originalEvent.touches.length === 1) startPress(e.lngLat);
          else cancelPress();
        });
        for (const event of ["mouseup", "touchend", "touchcancel", "movestart", "zoomstart"] as const) {
          m.on(event, cancelPress);
        }
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) setFailed(true);
      });

    const markers = markersRef.current;
    return () => {
      cancelled = true;
      clearTimeout(pressTimer);
      for (const marker of markers.values()) marker.remove();
      markers.clear();
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  const { layer, places, firstLetter, secondLetter, placing } = props;

  // Café markers (clustered).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    let cancelled = false;
    const cafes = places.filter((p) => p.kind === "cafe");
    const keyed = cafes.map((p) => {
      const label = statusLabel(p.status, firstLetter, secondLetter);
      return { place: p, label, key: cafeImageKey(p.brand, p.status, label) };
    });
    const missing = new Map(keyed.filter((k) => !map.hasImage(k.key)).map((k) => [k.key, k]));
    void Promise.all(
      [...missing.values()].map(async ({ place, label, key }) => {
        const image = await drawCafeMarker(place.brand, place.status, label);
        if (!cancelled && !map.hasImage(key)) map.addImage(key, image, { pixelRatio: 2 });
      }),
    ).then(() => {
      if (cancelled) return;
      map.getSource<GeoJSONSource>("cafes")?.setData({
        type: "FeatureCollection",
        features: keyed.map(({ place, key }) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [place.lng, place.lat] },
          properties: { id: place.id, icon: key, visited: place.status !== "none" },
        })),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [ready, places, firstLetter, secondLetter]);

  // City pins and the country tint.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const cities = places.filter((p) => p.kind === "city");
    const markers = markersRef.current;
    const seen = new Set<string>();
    for (const city of cities) {
      seen.add(city.id);
      let marker = markers.get(city.id);
      if (!marker) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "city-pin";
        el.addEventListener("click", (event) => {
          event.stopPropagation();
          propsRef.current.onSelect(city.id);
        });
        marker = new maplibregl.Marker({ element: el }).setLngLat([city.lng, city.lat]);
        markers.set(city.id, marker);
      }
      const el = marker.getElement();
      const colors = STATUS_COLORS[city.status];
      el.style.backgroundColor = colors.fill;
      el.style.color = colors.text;
      el.style.borderColor = city.status === "none" ? colors.stroke : "#FFFDF8";
      el.textContent = statusLabel(city.status, firstLetter, secondLetter);
      el.setAttribute("aria-label", city.name);
      el.title = city.name;
      marker.setLngLat([city.lng, city.lat]);
      if (layer === "travel") marker.addTo(map);
      else marker.remove();
    }
    for (const [id, marker] of markers) {
      if (!seen.has(id)) {
        marker.remove();
        markers.delete(id);
      }
    }

    const byCountry = new Map<string, Status[]>();
    for (const city of cities) {
      if (!city.countryCode) continue;
      const code = city.countryCode.toUpperCase();
      byCountry.set(code, [...(byCountry.get(code) ?? []), city.status]);
    }
    const pairs: string[] = [];
    const codes: string[] = [];
    for (const [code, statuses] of byCountry) {
      const status = countryStatus(statuses);
      if (status === "none") continue;
      codes.push(code);
      pairs.push(code, STATUS_COLORS[status].fill);
    }
    map.setFilter("country-fill", ["in", ["get", "code"], ["literal", codes]]);
    if (codes.length > 0) {
      map.setPaintProperty("country-fill", "fill-color", [
        "match",
        ["get", "code"],
        ...pairs,
        "#FFE49A",
      ] as unknown as maplibregl.ExpressionSpecification);
    }
  }, [ready, places, layer, firstLetter, secondLetter]);

  // Switch between the two layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const coffee = layer === "coffee" ? "visible" : "none";
    for (const id of ["cafe-clusters", "cafe-cluster-count", "cafe-points"]) {
      map.setLayoutProperty(id, "visibility", coffee);
    }
    map.setLayoutProperty("country-fill", "visibility", layer === "travel" ? "visible" : "none");
  }, [ready, layer]);

  useEffect(() => {
    const map = mapRef.current;
    if (ready && map) map.getCanvas().style.cursor = placing ? "crosshair" : "";
  }, [ready, placing]);

  return (
    <div className="absolute inset-0 bg-background">
      <div ref={containerRef} className="h-full w-full" data-testid="world-map" data-ready={ready} />
      {failed && (
        <p className="absolute inset-x-0 top-1/2 text-center text-sm text-muted-foreground">
          {t("loadFailed")}
        </p>
      )}
    </div>
  );
}
