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
import { checkInExclusion, cityFilter, labelExpression, sparseCityNames, type LabelFeature } from "@/lib/map-labels";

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
  selectedId: string | null;
  onSelect: (placeId: string | null) => void;
  onPlace: (coords: { lat: number; lng: number }) => void;
};

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const US_BOUNDS: [[number, number], [number, number]] = [
  [-125, 24],
  [-66, 50],
];
const LONG_PRESS_MS = 600;
const CITY_LABEL = "label_city";
const LABEL_COLLISIONS = "check-in-label-collisions";

type LooseLayer = {
  id: string;
  type: string;
  "source-layer"?: string;
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
  filter?: unknown[];
  minzoom?: number;
  maxzoom?: number;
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
      if (!l.layout || !("text-field" in l.layout)) { hide(l); continue; }
      l.layout = { ...l.layout, "text-field": labelExpression("en"),
        "text-allow-overlap": false, "icon-allow-overlap": false,
        "text-ignore-placement": false, "text-transform": "none" };
      const country = source === "place" && l.id.startsWith("label_country_");
      const city = source === "place" && l.id === CITY_LABEL;
      if (!country && !city) { hide(l); continue; }
      if (city) {
        l.minzoom = 4;
        l.filter = cityFilter(4);
        l.layout = { ...l.layout, "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 4, 11, 8, 12, 12, 14],
          "text-letter-spacing": 0, "text-padding": 12,
          "symbol-sort-key": ["coalesce", ["get", "rank"], 999] };
      } else {
        l.layout = { ...l.layout,
          "text-size": ["interpolate", ["linear"], ["zoom"], 0, 14, 4, 18, 8, 20],
          "text-letter-spacing": 0.08, "text-padding": 16 };
      }
      const tokens = getComputedStyle(document.documentElement);
      l.paint = { ...l.paint,
        "text-color": tokens.getPropertyValue(country ? "--map-country-label" : "--map-city-label").trim(),
        "text-halo-color": tokens.getPropertyValue("--map-label-halo").trim(),
        "text-halo-width": 1.5, "text-halo-blur": 0 };
    }
  }
  return style;
}

export default function WorldMap(props: Props) {
  const { t, lang } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef(new Map<string, maplibregl.Marker>());
  const selectedMarkerRef = useRef<maplibregl.Marker | null>(null);
  const lastSelectedStatusRef = useRef<{ id: string; status: Status } | null>(null);
  const propsRef = useRef(props);
  const refreshLabelsRef = useRef<(() => void) | null>(null);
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
          m.addSource(LABEL_COLLISIONS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          // DOM pins stay visible above the canvas. This topmost symbol layer
          // reserves collision space for them; sort keys act within a layer.
          m.addLayer({ id: LABEL_COLLISIONS, type: "symbol", source: LABEL_COLLISIONS,
            layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"],
              "text-size": 30, "text-padding": 12, "text-allow-overlap": false,
              "text-ignore-placement": false, "symbol-sort-key": 10000 },
            paint: { "text-opacity": 0 } });
          let lastFilter = "";
          const refreshLabels = () => {
            const zoom = m.getZoom();
            const features: LabelFeature[] = m.querySourceFeatures("openmaptiles", { sourceLayer: "place" })
              .flatMap((f) => {
                if (f.geometry.type !== "Point") return [];
                const [lng, lat] = f.geometry.coordinates;
                if (typeof lng !== "number" || typeof lat !== "number") return [];
                const point = m.project([lng, lat]);
                if (point.x < 0 || point.y < 0 || point.x > m.getCanvas().clientWidth || point.y > m.getCanvas().clientHeight) return [];
                return [{ properties: f.properties, lng, lat }];
              });
            const cities = propsRef.current.layer === "travel"
              ? propsRef.current.places.filter((p) => p.kind === "city") : [];
            const filter = ["all", cityFilter(zoom, zoom >= 5.5 && zoom < 8 ? sparseCityNames(features, zoom) : null), checkInExclusion(cities)];
            const key = JSON.stringify(filter);
            if (key !== lastFilter) {
              lastFilter = key;
              m.setFilter(CITY_LABEL, filter as maplibregl.FilterSpecification);
            }
          };
          refreshLabelsRef.current = refreshLabels;
          m.on("zoom", refreshLabels);
          m.on("moveend", refreshLabels);
          m.on("idle", refreshLabels);
          refreshLabels();
          // One diagnostic per map; log only public base-map geography.
          m.once("idle", () => {
            const features = m.queryRenderedFeatures().filter((f) => f.sourceLayer === "place");
            console.info("Base map language fields — country/city properties", {
              country: features.find((f) => f.properties["class"] === "country")?.properties,
              city: features.find((f) => f.properties["class"] === "city")?.properties,
            });
          });
          if (!cancelled) setReady(true);
        });

        const cafeLayers = ["cafe-points", "cafe-clusters"];
        m.on("click", (e) => {
          // MapLibre dispatches its map click before the DOM marker listener.
          // Do not clear selection when the click originated from a city pin.
          const target = e.originalEvent.target;
          if (target instanceof Element && target.closest(".city-pin, .cafe-selection")) return;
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
      selectedMarkerRef.current?.remove();
      selectedMarkerRef.current = null;
      map?.remove();
      mapRef.current = null;
      refreshLabelsRef.current = null;
    };
  }, []);

  const { layer, places, firstLetter, secondLetter, placing, selectedId } = props;

  // Language changes affect labels only: preserve center, zoom and sources.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const l of map.getStyle().layers) {
      if (l.type === "symbol" && "source-layer" in l && l.layout?.["text-field"] !== undefined) {
        map.setLayoutProperty(l.id, "text-field", labelExpression(lang) as maplibregl.ExpressionSpecification);
      }
    }
  }, [ready, lang]);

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

  // The selected café floats independently of clusters; only its inner artwork
  // is transformed, leaving MapLibre's positioning transform untouched.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    let cancelled = false;
    selectedMarkerRef.current?.remove();
    selectedMarkerRef.current = null;
    const cafe = layer === "coffee" ? places.find((p) => p.id === selectedId && p.kind === "cafe") : undefined;
    const opacity = cafe ? 0.4 : 1;
    map.setPaintProperty("cafe-points", "icon-opacity", opacity);
    map.setPaintProperty("cafe-clusters", "circle-opacity", opacity);
    map.setPaintProperty("cafe-clusters", "circle-stroke-opacity", opacity);
    map.setPaintProperty("cafe-cluster-count", "text-opacity", opacity);
    map.setFilter("cafe-points", ["all", ["!", ["has", "point_count"]], ["!=", ["get", "id"], cafe?.id ?? ""]]);
    if (!cafe) { lastSelectedStatusRef.current = null; return; }
    const previous = lastSelectedStatusRef.current;
    const bounce = previous?.id === cafe.id && previous.status !== cafe.status;
    lastSelectedStatusRef.current = { id: cafe.id, status: cafe.status };
    void drawCafeMarker(cafe.brand, cafe.status, statusLabel(cafe.status, firstLetter, secondLetter)).then((image) => {
      if (cancelled) return;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "cafe-selection";
      el.setAttribute("aria-label", cafe.name);
      el.setAttribute("aria-pressed", "true");
      el.dataset["status"] = cafe.status;
      const artwork = document.createElement("canvas");
      artwork.width = image.width;
      artwork.height = image.height;
      artwork.className = `cafe-selection-art${bounce ? " cafe-bounce" : ""}`;
      artwork.getContext("2d")?.putImageData(image, 0, 0);
      el.append(artwork);
      selectedMarkerRef.current = new maplibregl.Marker({ element: el, offset: CAFE_ICON_OFFSET })
        .setLngLat([cafe.lng, cafe.lat]).addTo(map);
    }).catch((error: unknown) => console.error(error));
    return () => { cancelled = true; selectedMarkerRef.current?.remove(); selectedMarkerRef.current = null; };
  }, [ready, layer, places, selectedId, firstLetter, secondLetter]);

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
    map.getSource<GeoJSONSource>(LABEL_COLLISIONS)?.setData({ type: "FeatureCollection",
      features: layer === "travel" ? cities.map((city) => ({ type: "Feature",
        geometry: { type: "Point", coordinates: [city.lng, city.lat] },
        properties: { label: statusLabel(city.status, firstLetter, secondLetter) || "●" } })) : [] });
    refreshLabelsRef.current?.();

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
