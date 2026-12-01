import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { House, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  cafeIcon,
  cafeImageKey,
  drawCafeMarker,
  markerDropShadow,
  markerHeightPx,
  markerZoomExpression,
  markerZoomScale,
  type Brand,
} from "@/lib/marker-art";
import { CLUSTER_CIRCLE, CLUSTER_GROUP_RADIUS_PX, HIT_AREA_PADDING_PX, SELECTED_SCALE } from "@/lib/marker-config";
import { STATUS_COLORS, statusLabel, type Status } from "@/lib/status";
import { useI18n } from "@/lib/i18n";
import { checkInExclusion, cityFilter, labelExpression, sparseCityNames, type LabelFeature } from "@/lib/map-labels";
import { cityFromBaseProperties, type CityCandidate } from "@/lib/city-selection";
import {
  REGION_FIT_MAX_ZOOM,
  REGION_LABEL_COLOR,
  REGION_LABEL_MIN_ZOOM,
  REGION_LINE_COLOR,
  REGION_LINE_DASH,
  REGION_LINE_OPACITY_STOPS,
  REGION_LINE_WIDTH_STOPS,
  REGION_LIT_STROKE_OPACITY,
  REGION_LIT_STROKE_WIDTH,
  REGION_SELECTED_STROKE_OPACITY,
  REGION_SELECTED_STROKE_WIDTH,
  REGION_TIER_MIN_ZOOMS,
  litRegions,
  loadAdminRegions,
  regionAt,
  regionBounds,
  regionCities,
  regionLabels,
  regionPaint,
  regionStatuses,
  type RegionCity,
  type RegionFeature,
  type RegionIndex,
} from "@/lib/admin-regions";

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
export type MapFocus = { lat: number; lng: number; key: number };

type Props = {
  layer: MapLayerName;
  places: MapPlace[];
  firstLetter: string;
  secondLetter: string;
  placing: boolean;
  selectedId: string | null;
  selectedCity: MapPlace | null;
  selectedRegionId: number | null;
  liftCountries: boolean;
  focus: MapFocus | null;
  onSelect: (placeId: string | null) => void;
  onRegionSelect: (region: RegionFeature | null) => void;
  /** Base-map city names inside the selected region, once the map has settled on it. */
  onRegionCities: (regionId: number, cities: RegionCity[]) => void;
  onBlankLand: (coordinates: { lat: number; lng: number }) => void;
  /** A tap on a base-map city name: that label's own name and coordinates. */
  onCityLabel: (city: CityCandidate) => void;
  onPlace: (coords: { lat: number; lng: number }) => void;
  onCenterChange?: (coords: { lat: number; lng: number; zoom: number }) => void;
};

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const US_BOUNDS: [[number, number], [number, number]] = [
  [-125, 24],
  [-66, 50],
];
const LONG_PRESS_MS = 600;
/** A tap this close to a city name counts as a tap on the name. */
const LABEL_TAP_PX = 8;
const CITY_LABEL = "label_city";
const LABEL_COLLISIONS = "check-in-label-collisions";
const COUNTRY_HIT = "country-hit";
const SELECTED_CITY = "selected-city";
const REGION_BORDERS = "region-borders";
const REGION_LIT = "region-lit";
const REGION_SELECTED = "region-selected";
const REGION_LABELS = "admin-region-labels";
const REGION_SELECTED_LABEL = "region-selected-label";
const REGION_EXTRUSION = "region-selected-extrusion";
const REGION_LINE_LAYERS = REGION_TIER_MIN_ZOOMS.map((_, t) => `region-line-${t}`);
const REGION_LAYERS = [
  "region-lit-fill",
  "region-lit-outline",
  "region-selected-fill",
  "region-selected-outline",
  ...REGION_LINE_LAYERS,
  REGION_LABELS,
  REGION_SELECTED_LABEL,
];
/** The base map's own province / state lines: hidden on the travel layer, where ours replace them. */
const BASE_REGION_LINES = "boundary_3";
/** City names follow these zoom bands (see map-labels). */
const labelBand = (zoom: number) => (zoom < 4 ? 0 : zoom < 5.5 ? 1 : zoom < 8 ? 2 : 3);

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
    } else if (l.type === "fill" && (source === "landcover" || source === "landuse" || source === "park")) {
      l.paint = { ...l.paint, "fill-color": "#EEF1D6", "fill-opacity": 0.45 };
    } else if (source === "transportation" && l.type === "line") {
      l.paint = { ...l.paint, "line-color": "#E9D8BD", "line-opacity": 0.4 };
    } else if (source === "boundary" && l.type === "line") {
      l.paint = { ...l.paint, "line-color": "#D8BF9C", "line-dasharray": [2, 2] };
    } else if (l.type === "symbol") {
      if (!l.layout || !("text-field" in l.layout)) {
        hide(l);
        continue;
      }
      l.layout = {
        ...l.layout,
        "text-field": labelExpression("en"),
        "text-allow-overlap": false,
        "icon-allow-overlap": false,
        "text-ignore-placement": false,
        "text-transform": "none",
      };
      const country = source === "place" && l.id.startsWith("label_country_");
      const city = source === "place" && l.id === CITY_LABEL;
      if (!country && !city) {
        hide(l);
        continue;
      }
      if (city) {
        l.minzoom = 3;
        l.filter = cityFilter(3);
        l.layout = {
          ...l.layout,
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 3, 10, 4, 11, 8, 12, 12, 14],
          "text-letter-spacing": 0,
          "text-padding": 12,
          "symbol-sort-key": ["coalesce", ["get", "rank"], 999],
        };
      } else {
        l.layout = {
          ...l.layout,
          "text-size": ["interpolate", ["linear"], ["zoom"], 0, 14, 4, 18, 8, 20],
          "text-letter-spacing": 0.08,
          "text-padding": 16,
          "symbol-sort-key": 100,
        };
      }
      const tokens = getComputedStyle(document.documentElement);
      l.paint = {
        ...l.paint,
        "text-color": tokens.getPropertyValue(country ? "--map-country-label" : "--map-city-label").trim(),
        "text-halo-color": tokens.getPropertyValue("--map-label-halo").trim(),
        "text-halo-width": 1.5,
        "text-halo-blur": 0,
      };
    }
  }
  return style;
}

function pointCoordinates(feature: { geometry: { type: string; coordinates?: unknown } }): [number, number] | null {
  if (feature.geometry.type !== "Point" || !Array.isArray(feature.geometry.coordinates)) return null;
  const [lng, lat] = feature.geometry.coordinates as unknown[];
  return typeof lng === "number" && typeof lat === "number" ? [lng, lat] : null;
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
  const [regions, setRegions] = useState<RegionIndex | null>(null);
  const regionsRef = useRef<RegionIndex | null>(null);
  regionsRef.current = regions;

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
        const reportCenter = () => {
          const center = m.getCenter();
          propsRef.current.onCenterChange?.({ lat: center.lat, lng: center.lng, zoom: m.getZoom() });
        };
        m.on("moveend", reportCenter);
        reportCenter();
        // Lets checks wait for the canvas to finish drawing.
        const markIdle = (idle: boolean) => () => {
          container.dataset["idle"] = String(idle);
        };
        for (const event of ["dataloading", "data", "movestart"] as const) m.on(event, markIdle(false));
        m.on("idle", () => {
          container.dataset["zoom"] = m.getZoom().toFixed(2);
          markIdle(true)();
        });

        m.on("load", () => {
          const firstSymbol = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
          m.addSource("countries", {
            type: "geojson",
            data: "/countries-110m.geojson",
            promoteId: "code",
          });
          m.addLayer(
            {
              id: COUNTRY_HIT,
              type: "fill",
              source: "countries",
              paint: { "fill-color": "#FFE49A", "fill-opacity": 0 },
            },
            firstSymbol,
          );
          m.addSource(SELECTED_CITY, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          m.addLayer(
            {
              id: "selected-city-halo",
              type: "circle",
              source: SELECTED_CITY,
              paint: { "circle-color": ["get", "color"], "circle-radius": 26, "circle-opacity": 0 },
            },
            firstSymbol,
          );
          m.addLayer(
            {
              id: "selected-city-circle",
              type: "circle",
              source: SELECTED_CITY,
              paint: {
                "circle-color": ["get", "color"],
                "circle-radius": 24,
                "circle-opacity": 0.45,
                "circle-stroke-color": "#FFF9F0",
                "circle-stroke-width": 2,
              },
            },
            firstSymbol,
          );
          m.addSource("cafes", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
            cluster: true,
            clusterRadius: CLUSTER_GROUP_RADIUS_PX,
            clusterMaxZoom: 9,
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
              "circle-radius": [
                "step",
                ["get", "point_count"],
                CLUSTER_CIRCLE.small,
                CLUSTER_CIRCLE.mediumFrom,
                CLUSTER_CIRCLE.medium,
                CLUSTER_CIRCLE.largeFrom,
                CLUSTER_CIRCLE.large,
              ],
            },
          });
          m.addLayer({
            id: "cafe-cluster-count",
            type: "symbol",
            source: "cafes",
            filter: ["has", "point_count"],
            layout: {
              "text-field": ["concat", ["to-string", ["get", "visited"]], " / ", ["to-string", ["get", "point_count"]]],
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
            // Anchored at the picture's centre; only icon-size changes with zoom.
            layout: {
              "icon-image": ["get", "icon"],
              "icon-anchor": "center",
              "icon-size": markerZoomExpression() as maplibregl.ExpressionSpecification,
              "icon-allow-overlap": true,
            },
          });
          m.addSource(LABEL_COLLISIONS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          // DOM pins stay visible above the canvas. This topmost symbol layer
          // reserves collision space for them; sort keys act within a layer.
          m.addLayer({
            id: LABEL_COLLISIONS,
            type: "symbol",
            source: LABEL_COLLISIONS,
            layout: {
              "text-field": ["get", "label"],
              "text-font": ["Noto Sans Bold"],
              "text-size": ["get", "size"],
              "text-padding": 12,
              "text-allow-overlap": false,
              "text-ignore-placement": false,
              "symbol-sort-key": ["get", "sort"],
            },
            paint: { "text-opacity": 0 },
          });
          const view = { width: container.clientWidth, height: container.clientHeight };
          m.on("resize", () => {
            view.width = container.clientWidth;
            view.height = container.clientHeight;
          });
          let lastFilter = "";
          let lastBand = -1;
          const refreshLabels = () => {
            const zoom = m.getZoom();
            lastBand = labelBand(zoom);
            // Only the capped zoom bands need the names in view. The view size is remembered:
            // reading the canvas size per label forced a page layout each time and made zooming stutter.
            const needsNames = zoom < 4 || (zoom >= 5.5 && zoom < 8);
            const features: LabelFeature[] = !needsNames
              ? []
              : m
                  .querySourceFeatures("openmaptiles", {
                    sourceLayer: "place",
                    filter: ["==", ["get", "class"], "city"],
                  })
                  .flatMap((f) => {
                    const coordinates = pointCoordinates(f);
                    if (!coordinates) return [];
                    const [lng, lat] = coordinates;
                    const point = m.project([lng, lat]);
                    if (point.x < 0 || point.y < 0 || point.x > view.width || point.y > view.height) return [];
                    return [{ properties: f.properties, lng, lat }];
                  });
            const cities =
              propsRef.current.layer === "travel" ? propsRef.current.places.filter((p) => p.kind === "city") : [];
            const selected = propsRef.current.layer === "travel" ? propsRef.current.selectedCity : null;
            const exclusions =
              selected && !cities.some((city) => city.id === selected.id) ? [...cities, selected] : cities;
            const capped = needsNames ? sparseCityNames(features, zoom) : null;
            const filter = ["all", cityFilter(zoom, capped), checkInExclusion(exclusions)];
            const key = JSON.stringify(filter);
            if (key !== lastFilter) {
              lastFilter = key;
              m.setFilter(CITY_LABEL, filter as maplibregl.FilterSpecification);
            }
          };
          refreshLabelsRef.current = refreshLabels;
          // While zooming, names are re-picked only when a zoom band is crossed; the rest waits for the map to settle.
          m.on("zoom", () => {
            if (labelBand(m.getZoom()) !== lastBand) refreshLabels();
          });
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

        const clearSelection = () => {
          propsRef.current.onSelect(null);
          propsRef.current.onRegionSelect(null);
        };
        const onLand = (point: maplibregl.Point) =>
          m.queryRenderedFeatures(point, { layers: [COUNTRY_HIT] }).length > 0;
        const cafeLayers = ["cafe-points", "cafe-clusters"];
        m.on("click", (e) => {
          // MapLibre dispatches its map click before the DOM marker listener.
          // Do not clear selection when the click originated from a custom pin.
          const target = e.originalEvent.target;
          if (target instanceof Element && target.closest(".cafe-selection")) return;
          if (Date.now() < suppressClickUntil) return;
          const cityPin = target instanceof Element ? target.closest<HTMLElement>(".city-pin") : null;
          if (cityPin && propsRef.current.layer === "travel") {
            const id = cityPin.dataset["placeId"];
            if (id) propsRef.current.onSelect(id);
            return;
          }

          if (propsRef.current.layer === "travel") {
            // A tap on a city name adds that very city; a tap anywhere else selects the region. Never both.
            const { x, y } = e.point;
            const index = regionsRef.current;
            const label = m.getLayer(CITY_LABEL)
              ? m
                  .queryRenderedFeatures(
                    [
                      [x - LABEL_TAP_PX, y - LABEL_TAP_PX],
                      [x + LABEL_TAP_PX, y + LABEL_TAP_PX],
                    ],
                    { layers: [CITY_LABEL] },
                  )
                  .find((feature) => pointCoordinates(feature))
              : undefined;
            const coordinates = label ? pointCoordinates(label) : null;
            if (label && coordinates) {
              const [lng, lat] = coordinates;
              const code = index ? (regionAt(index, lat, lng)?.properties.c ?? "") : "";
              const city = cityFromBaseProperties(
                label.properties as Record<string, unknown>,
                { lat, lng },
                /^[A-Z]{2}$/.test(code) ? code : null,
              );
              // A name with no English or Chinese form cannot be shown; only then is the nearest city looked up.
              if (city) propsRef.current.onCityLabel(city);
              else {
                propsRef.current.onRegionSelect(null);
                propsRef.current.onBlankLand({ lat, lng });
              }
              return;
            }
            if (!index) {
              // Region shapes still loading: fall back to the nearest city.
              if (m.getZoom() >= 4 && onLand(e.point))
                propsRef.current.onBlankLand({ lat: e.lngLat.lat, lng: e.lngLat.lng });
              else clearSelection();
              return;
            }
            const region = regionAt(index, e.lngLat.lat, e.lngLat.lng);
            if (!region) {
              clearSelection();
              return;
            }
            propsRef.current.onSelect(null);
            propsRef.current.onRegionSelect(region);
            return;
          }

          const hits = m.getLayer("cafe-points") ? m.queryRenderedFeatures(e.point, { layers: cafeLayers }) : [];
          // The tap area is the picture at its current size plus a ring of HIT_AREA_PADDING_PX.
          const nearMarker = () => {
            const scale = markerZoomScale(m.getZoom());
            const reach =
              (Math.max(...(["bear", "cup", "bearCup", "bottle"] as const).map(markerHeightPx)) * scale) / 2 +
              HIT_AREA_PADDING_PX;
            let best: maplibregl.MapGeoJSONFeature | undefined;
            let bestDistance = Infinity;
            for (const feature of m.queryRenderedFeatures(
              [
                [e.point.x - reach, e.point.y - reach],
                [e.point.x + reach, e.point.y + reach],
              ],
              { layers: ["cafe-points"] },
            )) {
              const at = pointCoordinates(feature);
              const size = Number(feature.properties["size"]);
              if (!at || !Number.isFinite(size)) continue;
              const centre = m.project(at);
              const dx = Math.abs(centre.x - e.point.x),
                dy = Math.abs(centre.y - e.point.y);
              const half = (size * scale) / 2 + HIT_AREA_PADDING_PX;
              if (dx <= half && dy <= half && Math.hypot(dx, dy) < bestDistance) {
                best = feature;
                bestDistance = Math.hypot(dx, dy);
              }
            }
            return best;
          };
          const hit = hits[0] ?? (m.getLayer("cafe-points") ? nearMarker() : undefined);
          if (hit) {
            const clusterId: unknown = hit.properties["cluster_id"];
            if (typeof clusterId === "number") {
              const source = m.getSource<GeoJSONSource>("cafes");
              const center = (hit.geometry as unknown as { coordinates: [number, number] }).coordinates;
              void source?.getClusterExpansionZoom(clusterId).then((zoom) => m.easeTo({ center, zoom }));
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
          clearSelection();
        });
        for (const id of cafeLayers) {
          m.on("mouseenter", id, () => (m.getCanvas().style.cursor = "pointer"));
          m.on("mouseleave", id, () => (m.getCanvas().style.cursor = propsRef.current.placing ? "crosshair" : ""));
        }
        // Travel layer: a hand over any region that can be selected, checked once per frame.
        let hoverFrame = 0;
        let hoverAt: maplibregl.LngLat | null = null;
        m.on("mousemove", (e) => {
          if (propsRef.current.layer !== "travel") return;
          hoverAt = e.lngLat;
          if (hoverFrame) return;
          hoverFrame = requestAnimationFrame(() => {
            hoverFrame = 0;
            const index = regionsRef.current;
            if (!hoverAt || !index || m.isMoving()) return;
            m.getCanvas().style.cursor = regionAt(index, hoverAt.lat, hoverAt.lng) ? "pointer" : "";
          });
        });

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

  const {
    layer,
    places,
    firstLetter,
    secondLetter,
    placing,
    selectedId,
    selectedCity,
    selectedRegionId,
    liftCountries,
    focus,
  } = props;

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
    const keyed = cafes.map((p) => ({
      place: p,
      key: cafeImageKey(p.brand, p.status),
      size: markerHeightPx(cafeIcon(p.brand, p.status).kind),
    }));
    const missing = new Map(keyed.filter((k) => !map.hasImage(k.key)).map((k) => [k.key, k]));
    void Promise.all(
      [...missing.values()].map(async ({ place, key }) => {
        const drawn = await drawCafeMarker(place.brand, place.status);
        if (!cancelled && !map.hasImage(key)) map.addImage(key, drawn.image, { pixelRatio: drawn.pixelRatio });
      }),
    ).then(() => {
      if (cancelled) return;
      map.getSource<GeoJSONSource>("cafes")?.setData({
        type: "FeatureCollection",
        features: keyed.map(({ place, key, size }) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [place.lng, place.lat] },
          properties: { id: place.id, icon: key, size, visited: place.status !== "none" },
        })),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [ready, places]);

  // The selected café is drawn apart from clusters, centred on its coordinates. Only the
  // inner artwork is scaled or lit; the root keeps MapLibre's positioning untouched.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    selectedMarkerRef.current?.remove();
    selectedMarkerRef.current = null;
    const cafe = layer === "coffee" ? places.find((p) => p.id === selectedId && p.kind === "cafe") : undefined;
    const opacity = cafe ? 0.4 : 1;
    map.setPaintProperty("cafe-points", "icon-opacity", opacity);
    map.setPaintProperty("cafe-clusters", "circle-opacity", opacity);
    map.setPaintProperty("cafe-clusters", "circle-stroke-opacity", opacity);
    map.setPaintProperty("cafe-cluster-count", "text-opacity", opacity);
    map.setFilter("cafe-points", ["all", ["!", ["has", "point_count"]], ["!=", ["get", "id"], cafe?.id ?? ""]]);
    if (!cafe) {
      lastSelectedStatusRef.current = null;
      return;
    }
    const previous = lastSelectedStatusRef.current;
    const bounce = previous?.id === cafe.id && previous.status !== cafe.status;
    lastSelectedStatusRef.current = { id: cafe.id, status: cafe.status };
    const icon = cafeIcon(cafe.brand, cafe.status);
    const el = document.createElement("button");
    el.type = "button";
    el.className = "cafe-selection";
    el.setAttribute("aria-label", cafe.name);
    el.setAttribute("aria-pressed", "true");
    el.dataset["status"] = cafe.status;
    const artwork = document.createElement("img");
    artwork.src = icon.url;
    artwork.alt = "";
    artwork.draggable = false;
    artwork.className = `cafe-selection-art${bounce ? " cafe-bounce" : ""}`;
    artwork.style.filter = `${markerDropShadow} var(--glow-selected-marker)`;
    el.append(artwork);
    // Size follows the zoom through the picture's own width and height, in whole pixels; the button around it
    // is the tap area, one ring larger. Nothing here transforms the root, which MapLibre positions.
    const applyZoom = () => {
      const side = Math.round(markerHeightPx(icon.kind) * markerZoomScale(map.getZoom()) * SELECTED_SCALE);
      artwork.style.width = artwork.style.height = `${side}px`;
      el.style.width = el.style.height = `${side + 2 * HIT_AREA_PADDING_PX}px`;
    };
    applyZoom();
    map.on("zoom", applyZoom);
    const stopZoom = () => map.off("zoom", applyZoom);
    selectedMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat([cafe.lng, cafe.lat])
      .addTo(map);
    return () => {
      stopZoom();
      selectedMarkerRef.current?.remove();
      selectedMarkerRef.current = null;
    };
  }, [ready, layer, places, selectedId]);

  // City pins and selected-city artwork.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const savedCities = places.filter((p) => p.kind === "city");
    const cities =
      selectedCity && !savedCities.some((city) => city.id === selectedCity.id)
        ? [...savedCities, selectedCity]
        : savedCities;
    const markers = markersRef.current;
    const seen = new Set<string>();
    for (const city of cities) {
      seen.add(city.id);
      let marker = markers.get(city.id);
      if (!marker) {
        const el = document.createElement("button");
        el.type = "button";
        const artwork = document.createElement("span");
        artwork.className = "city-pin-art";
        el.append(artwork);
        el.dataset["placeId"] = city.id;
        marker = new maplibregl.Marker({ element: el }).setLngLat([city.lng, city.lat]);
        markers.set(city.id, marker);
      }
      const el = marker.getElement();
      const artwork = el.firstElementChild as HTMLElement;
      const selected = selectedCity?.id === city.id;
      const colors = STATUS_COLORS[city.status];
      // Keep MapLibre's positioning classes; replacing them offsets saved pins.
      el.classList.add("city-pin");
      el.classList.toggle("is-selected", selected);
      el.classList.toggle("city-pin-dimmed", Boolean(selectedCity && !selected));
      artwork.style.backgroundColor = colors.fill;
      el.style.color = colors.text;
      artwork.style.borderColor = city.status === "none" ? colors.stroke : "#FFFFFF";
      const label = statusLabel(city.status, firstLetter, secondLetter);
      artwork.replaceChildren();
      if (selected) {
        const name = document.createElement("span");
        name.textContent = city.name;
        artwork.append(name);
        if (label) {
          const badge = document.createElement("span");
          badge.className = "city-pin-status";
          badge.textContent = label;
          artwork.append(badge);
        }
      } else {
        artwork.textContent = label || "•";
      }
      el.setAttribute("aria-label", city.name);
      el.setAttribute("aria-pressed", String(selected));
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
    map.getSource<GeoJSONSource>(LABEL_COLLISIONS)?.setData({
      type: "FeatureCollection",
      features:
        layer === "travel"
          ? cities.map((city) => ({
              type: "Feature",
              geometry: { type: "Point", coordinates: [city.lng, city.lat] },
              properties: {
                label:
                  selectedCity?.id === city.id ? city.name : statusLabel(city.status, firstLetter, secondLetter) || "●",
                size: selectedCity?.id === city.id ? 18 : 30,
                sort: selectedCity?.id === city.id ? 20000 : 10000,
              },
            }))
          : [],
    });
    refreshLabelsRef.current?.();
  }, [ready, places, layer, firstLetter, secondLetter, selectedCity]);

  // Selected city circle plus a two-second fading halo, without recreating layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const city = layer === "travel" ? selectedCity : null;
    map.getSource<GeoJSONSource>(SELECTED_CITY)?.setData({
      type: "FeatureCollection",
      features: city
        ? [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [city.lng, city.lat] },
              properties: { color: STATUS_COLORS[city.status].fill },
            },
          ]
        : [],
    });
    for (const id of ["selected-city-halo", "selected-city-circle"]) {
      map.setLayoutProperty(id, "visibility", city ? "visible" : "none");
    }
    let frame = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animate = (now: number) => {
      const phase = (now % 2000) / 2000;
      map.setPaintProperty("selected-city-halo", "circle-radius", 26 + phase * 18);
      map.setPaintProperty("selected-city-halo", "circle-opacity", reduced ? 0.12 : 0.25 * (1 - phase));
      if (city && !reduced) frame = requestAnimationFrame(animate);
    };
    if (city) frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [ready, layer, selectedCity]);

  // Province / state shapes are fetched the first time the travel layer shows.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || regions || layer !== "travel") return;
    let cancelled = false;
    void loadAdminRegions()
      .then((index) => {
        if (cancelled || mapRef.current !== map || map.getSource(REGION_BORDERS)) return;
        const layers = map.getStyle().layers;
        // Under the water so the simplified coastline never spills into the sea; under every label.
        const aboveLand =
          layers.find((l) => "source-layer" in l && l["source-layer"] === "water" && l.type === "fill")?.id ??
          layers.find((l) => l.type === "symbol")?.id;
        const firstSymbol = layers.find((l) => l.type === "symbol")?.id;
        const empty = { type: "FeatureCollection" as const, features: [] };
        map.addSource(REGION_LIT, { type: "geojson", data: empty, tolerance: 0.5 });
        map.addSource(REGION_SELECTED, { type: "geojson", data: empty, tolerance: 0.5 });
        map.addSource(REGION_BORDERS, { type: "geojson", data: index.borders, tolerance: 0.6 });
        map.addSource(REGION_LABELS, { type: "geojson", data: empty });
        map.addSource(REGION_SELECTED_LABEL, { type: "geojson", data: empty });
        // Lit and selected regions are tiny sources of their own: check-ins never rebuild thousands of shapes.
        for (const [name, source, width, opacity] of [
          ["lit", REGION_LIT, REGION_LIT_STROKE_WIDTH, REGION_LIT_STROKE_OPACITY],
          ["selected", REGION_SELECTED, REGION_SELECTED_STROKE_WIDTH, REGION_SELECTED_STROKE_OPACITY],
        ] as const) {
          map.addLayer(
            {
              id: `region-${name}-fill`,
              type: "fill",
              source,
              paint: {
                "fill-color": ["get", "fill"],
                "fill-opacity": ["get", "fillOpacity"],
                "fill-antialias": false,
              },
            },
            aboveLand,
          );
          map.addLayer(
            {
              id: `region-${name}-outline`,
              type: "line",
              source,
              layout: { "line-join": "round" },
              paint: { "line-color": ["get", "stroke"], "line-width": width, "line-opacity": opacity },
            },
            aboveLand,
          );
        }
        // One thin dashed line layer per size tier: small regions' borders join in only when zoomed in.
        REGION_TIER_MIN_ZOOMS.forEach((minzoom, t) => {
          map.addLayer(
            {
              id: `region-line-${t}`,
              type: "line",
              source: REGION_BORDERS,
              minzoom,
              filter: ["==", ["get", "t"], t],
              paint: {
                "line-color": REGION_LINE_COLOR,
                "line-width": ["interpolate", ["linear"], ["zoom"], ...REGION_LINE_WIDTH_STOPS.flat()],
                "line-dasharray": REGION_LINE_DASH,
                "line-opacity": ["interpolate", ["linear"], ["zoom"], ...REGION_LINE_OPACITY_STOPS.flat()],
              },
            },
            aboveLand,
          );
        });
        map.addLayer(
          {
            id: REGION_EXTRUSION,
            type: "fill-extrusion",
            source: REGION_SELECTED,
            layout: { visibility: "none" },
            paint: {
              "fill-extrusion-color": ["get", "fill"],
              "fill-extrusion-base": 0,
              "fill-extrusion-height": 12000,
              "fill-extrusion-opacity": 0.42,
            },
          },
          firstSymbol,
        );
        const labelLayout: NonNullable<maplibregl.SymbolLayerSpecification["layout"]> = {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-letter-spacing": 0.04,
        };
        const labelPaint = { "text-color": REGION_LABEL_COLOR, "text-halo-color": "#FFF9F0", "text-halo-width": 1.5 };
        // Added below the base labels, so country and city names win any collision.
        map.addLayer(
          {
            id: REGION_LABELS,
            type: "symbol",
            source: REGION_LABELS,
            minzoom: REGION_LABEL_MIN_ZOOM,
            layout: {
              ...labelLayout,
              "text-size": ["interpolate", ["linear"], ["zoom"], REGION_LABEL_MIN_ZOOM, 11, 8, 14],
              "text-padding": 8,
              "text-allow-overlap": false,
            },
            paint: labelPaint,
          },
          firstSymbol,
        );
        // The selected region's name shows at every zoom.
        map.addLayer({
          id: REGION_SELECTED_LABEL,
          type: "symbol",
          source: REGION_SELECTED_LABEL,
          layout: {
            ...labelLayout,
            "text-font": ["Noto Sans Bold"],
            "text-size": 15,
            "text-allow-overlap": true,
            "text-ignore-placement": true,
          },
          paint: { ...labelPaint, "text-halo-width": 2 },
        });
        setRegions(index);
      })
      .catch((error: unknown) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, [ready, regions, layer]);

  // Lit regions, their names, and the selected region on top of them.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !regions || !map.getSource(REGION_LIT)) return;
    const statuses = regionStatuses(
      regions,
      places.filter((p) => p.kind === "city").map((p) => ({ ...p, country_code: p.countryCode })),
    );
    const selected = selectedRegionId === null ? undefined : regions.features[selectedRegionId - 1];
    map.getSource<GeoJSONSource>(REGION_LIT)?.setData(litRegions(regions, statuses, selected?.id ?? null));
    map.getSource<GeoJSONSource>(REGION_LABELS)?.setData(
      regionLabels(
        regions,
        [...statuses.keys()].filter((id) => id !== selected?.id),
        lang,
      ),
    );
    map.getSource<GeoJSONSource>(REGION_SELECTED)?.setData({
      type: "FeatureCollection",
      features: selected
        ? [
            {
              type: "Feature",
              geometry: selected.geometry,
              properties: regionPaint(statuses.get(selected.id) ?? "none", true),
            },
          ]
        : [],
    });
    map
      .getSource<GeoJSONSource>(REGION_SELECTED_LABEL)
      ?.setData(regionLabels(regions, selected ? [selected.id] : [], lang));
  }, [ready, regions, places, lang, selectedRegionId]);

  // Selecting a region eases the map to it, leaving room for the panel at the bottom.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !regions) return;
    const region = selectedRegionId === null ? undefined : regions.features[selectedRegionId - 1];
    const lifted = Boolean(region) && liftCountries && layer === "travel";
    if (map.getLayer(REGION_EXTRUSION))
      map.setLayoutProperty(REGION_EXTRUSION, "visibility", lifted ? "visible" : "none");
    if (!region) {
      if (map.getPitch() !== 0) map.easeTo({ pitch: 0, duration: 500 });
      return;
    }
    const [west, south, east, north] = regionBounds(region);
    const height = map.getContainer().clientHeight;
    const bottom = Math.round(Math.min(height * 0.5, 470));
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      {
        maxZoom: REGION_FIT_MAX_ZOOM,
        duration: 700,
        pitch: lifted ? 28 : 0,
        padding: { top: Math.min(150, Math.round(height * 0.18)), bottom, left: 40, right: 40 },
      },
    );
    // City names come from the tiles the map has loaded for this view: free and instant.
    let lastKey = "";
    const collect = () => {
      const labels = map.querySourceFeatures("openmaptiles", { sourceLayer: "place" }).flatMap((f) => {
        const coordinates = pointCoordinates(f);
        return coordinates
          ? [{ properties: f.properties as Record<string, unknown>, lng: coordinates[0], lat: coordinates[1] }]
          : [];
      });
      const cities = regionCities(regions, region, labels);
      const key = cities.map((city) => city.key).join("|");
      if (key === lastKey && lastKey !== "") return;
      lastKey = key;
      propsRef.current.onRegionCities(region.id, cities);
    };
    map.on("idle", collect);
    return () => {
      map.off("idle", collect);
    };
  }, [ready, regions, selectedRegionId, liftCountries, layer]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const travel = layer === "travel";
    if (map.getLayer(BASE_REGION_LINES))
      map.setLayoutProperty(BASE_REGION_LINES, "visibility", travel ? "none" : "visible");
    if (!regions) return;
    for (const id of REGION_LAYERS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", travel ? "visible" : "none");
    }
  }, [ready, regions, layer]);

  // Switch between the two layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const coffee = layer === "coffee" ? "visible" : "none";
    map.getCanvas().style.cursor = "";
    for (const id of ["cafe-clusters", "cafe-cluster-count", "cafe-points"]) {
      map.setLayoutProperty(id, "visibility", coffee);
    }
  }, [ready, layer]);

  useEffect(() => {
    const map = mapRef.current;
    if (ready && map) map.getCanvas().style.cursor = placing ? "crosshair" : "";
  }, [ready, placing]);

  useEffect(() => {
    const map = mapRef.current;
    if (ready && map && focus) map.easeTo({ center: [focus.lng, focus.lat], duration: 650 });
  }, [ready, focus]);

  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      // An open dialog has already used this Escape.
      if (event.defaultPrevented || event.key !== "Escape" || (!propsRef.current.selectedId && propsRef.current.selectedRegionId === null))
        return;
      propsRef.current.onSelect(null);
      propsRef.current.onRegionSelect(null);
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);

  const resetUsView = () => {
    const map = mapRef.current;
    if (!map) return;
    props.onSelect(null);
    props.onRegionSelect(null);
    map.easeTo({ pitch: 0, bearing: 0, duration: 0 });
    map.fitBounds(US_BOUNDS, { padding: 40, duration: 800 });
  };

  return (
    <div className="absolute inset-0 bg-background">
      <div
        ref={containerRef}
        className="h-full w-full"
        data-testid="world-map"
        data-ready={ready}
        data-regions={regions !== null}
      />
      <div className="absolute top-36 left-3 flex flex-col overflow-hidden rounded-2xl border-2 border-dashed border-border bg-card/95 shadow-soft lg:top-28 sm:left-4">
        <Button
          variant="plain"
          size="plain"
          type="button"
          aria-label={t("zoomIn")}
          title={t("zoomIn")}
          className="rounded-none p-3 hover:bg-secondary"
          onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
        >
          <Plus className="h-5 w-5" />
        </Button>
        <Button
          variant="plain"
          size="plain"
          type="button"
          aria-label={t("zoomOut")}
          title={t("zoomOut")}
          className="rounded-none border-y p-3 hover:bg-secondary"
          onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
        >
          <Minus className="h-5 w-5" />
        </Button>
        <Button
          variant="plain"
          size="plain"
          type="button"
          aria-label={t("resetUsView")}
          title={t("resetUsView")}
          data-testid="reset-us-view"
          className="rounded-none p-3 hover:bg-secondary"
          onClick={resetUsView}
        >
          <House className="h-5 w-5" />
        </Button>
      </div>
      {failed && (
        <p className="absolute inset-x-0 top-1/2 text-center text-sm text-muted-foreground">{t("loadFailed")}</p>
      )}
    </div>
  );
}
