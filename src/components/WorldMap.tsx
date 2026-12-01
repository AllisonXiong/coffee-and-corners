import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { House, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { CAFE_ZOOM_SCALE, CAFE_MARKER_SIZE, CAFE_PIXEL_RATIO, cafeImageKey, cafeMarkerScale, drawCafeMarker, type Brand } from "@/lib/marker-art";
import { STATUS_COLORS, statusLabel, type Status } from "@/lib/status";
import { useI18n } from "@/lib/i18n";
import { checkInExclusion, cityFilter, labelExpression, sparseCityNames, type LabelFeature } from "@/lib/map-labels";
import { type CityCandidate, type CountrySelection } from "@/lib/city-selection";
import { cityVisitAreas } from "@/lib/city-areas";
import { REGION_DASH_MIN_ZOOM, REGION_FILL_COLORS, REGION_FILL_OPACITY, REGION_LABEL_COLOR, REGION_LABEL_MIN_ZOOM,
  REGION_OUTLINE_COLOR, REGION_UNVISITED_FILL, loadAdminRegions, regionLabels, regionStatuses, type RegionIndex } from "@/lib/admin-regions";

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
  selectedCountryCode: string | null;
  liftCountries: boolean;
  regionFill: boolean;
  focus: MapFocus | null;
  onSelect: (placeId: string | null) => void;
  onCountrySelect: (country: CountrySelection | null) => void;
  onCityPick: (city: CityCandidate) => void;
  onBlankLand: (coordinates: { lat: number; lng: number }) => void;
  onPlace: (coords: { lat: number; lng: number }) => void;
  onCenterChange?: (coords: { lat: number; lng: number }) => void;
};

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const US_BOUNDS: [[number, number], [number, number]] = [
  [-125, 24],
  [-66, 50],
];
const LONG_PRESS_MS = 600;
const CITY_LABEL = "label_city";
const LABEL_COLLISIONS = "check-in-label-collisions";
const COUNTRY_HIT = "country-hit";
const SELECTED_CITY = "selected-city";
const REGIONS = "admin-regions";
const REGION_LABELS = "admin-region-labels";
const REGION_LAYERS = ["region-fill", "region-line-thin", "region-line-dash", REGION_LABELS];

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
        l.minzoom = 3;
        l.filter = cityFilter(3);
        l.layout = { ...l.layout, "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 3, 10, 4, 11, 8, 12, 12, 14],
          "text-letter-spacing": 0, "text-padding": 12,
          "symbol-sort-key": ["coalesce", ["get", "rank"], 999] };
      } else {
        l.layout = { ...l.layout,
          "text-size": ["interpolate", ["linear"], ["zoom"], 0, 14, 4, 18, 8, 20],
          "text-letter-spacing": 0.08, "text-padding": 16, "symbol-sort-key": 100 };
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
          propsRef.current.onCenterChange?.({ lat: center.lat, lng: center.lng });
        };
        m.on("moveend", reportCenter);
        reportCenter();
        // Lets checks wait for the canvas to finish drawing.
        const markIdle = (idle: boolean) => () => { container.dataset["idle"] = String(idle); };
        for (const event of ["dataloading", "data", "movestart"] as const) m.on(event, markIdle(false));
        m.on("idle", markIdle(true));

        m.on("load", () => {
          const firstSymbol = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
          m.addSource("countries", {
            type: "geojson",
            data: "/countries-110m.geojson",
            promoteId: "code",
          });
          m.addLayer({ id: COUNTRY_HIT, type: "fill", source: "countries",
            paint: { "fill-color": "#FFE49A", "fill-opacity": 0 } }, firstSymbol);
          m.addLayer({
            id: "country-fill",
            type: "fill",
            source: "countries",
            paint: {
              "fill-color": "#FFE49A",
              "fill-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 0.42,
                ["boolean", ["feature-state", "dimmed"], false], 0.09, 0],
            },
          }, firstSymbol);
          m.addLayer({ id: "country-outline", type: "line", source: "countries",
            paint: { "line-color": "#8A7A66", "line-width": ["case",
              ["boolean", ["feature-state", "selected"], false], 2, 0] } }, firstSymbol);
          m.addLayer({ id: "country-extrusion", type: "fill-extrusion", source: "countries",
            layout: { visibility: "none" },
            paint: { "fill-extrusion-color": ["case", ["boolean", ["feature-state", "selected"], false], "#FFE49A", "transparent"], "fill-extrusion-base": 0,
              "fill-extrusion-height": ["case", ["boolean", ["feature-state", "selected"], false], 12000, 0],
              "fill-extrusion-opacity": 0.42 } }, firstSymbol);
          m.addSource(SELECTED_CITY, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          m.addSource("city-visit-areas", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          m.addLayer({ id: "city-visit-fill", type: "fill", source: "city-visit-areas",
            paint: { "fill-color": ["get", "color"], "fill-opacity": ["get", "opacity"] } }, firstSymbol);
          m.addLayer({ id: "selected-city-halo", type: "circle", source: SELECTED_CITY,
            paint: { "circle-color": ["get", "color"], "circle-radius": 26, "circle-opacity": 0 } }, firstSymbol);
          m.addLayer({ id: "selected-city-circle", type: "circle", source: SELECTED_CITY,
            paint: { "circle-color": ["get", "color"], "circle-radius": 24,
              "circle-opacity": 0.45, "circle-stroke-color": "#FFF9F0", "circle-stroke-width": 2 } }, firstSymbol);
          m.addSource("cafes", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
            cluster: true,
            clusterRadius: 40, // roughly one bubble wide: group only what would overlap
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
              "circle-radius": ["step", ["get", "point_count"], 18, 10, 20, 50, 23],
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
            layout: { "icon-image": ["get", "icon"], "icon-anchor": "center", 
              "icon-size": ["interpolate", ["linear"], ["zoom"], CAFE_ZOOM_SCALE.fromZoom, CAFE_ZOOM_SCALE.from, CAFE_ZOOM_SCALE.toZoom, CAFE_ZOOM_SCALE.to], "icon-allow-overlap": true },
          });
          m.addSource(LABEL_COLLISIONS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          // DOM pins stay visible above the canvas. This topmost symbol layer
          // reserves collision space for them; sort keys act within a layer.
          m.addLayer({ id: LABEL_COLLISIONS, type: "symbol", source: LABEL_COLLISIONS,
            layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"],
              "text-size": ["get", "size"], "text-padding": 12, "text-allow-overlap": false,
              "text-ignore-placement": false, "symbol-sort-key": ["get", "sort"] },
            paint: { "text-opacity": 0 } });
          let lastFilter = "";
          const refreshLabels = () => {
            const zoom = m.getZoom();
            if (zoom >= 4 && propsRef.current.selectedCountryCode) propsRef.current.onCountrySelect(null);
            const features: LabelFeature[] = m.querySourceFeatures("openmaptiles", { sourceLayer: "place" })
              .flatMap((f) => {
                const coordinates = pointCoordinates(f);
                if (!coordinates) return [];
                const [lng, lat] = coordinates;
                const point = m.project([lng, lat]);
                if (point.x < 0 || point.y < 0 || point.x > m.getCanvas().clientWidth || point.y > m.getCanvas().clientHeight) return [];
                return [{ properties: f.properties, lng, lat }];
              });
            const cities = propsRef.current.layer === "travel"
              ? propsRef.current.places.filter((p) => p.kind === "city") : [];
            const selected = propsRef.current.layer === "travel" ? propsRef.current.selectedCity : null;
            const exclusions = selected && !cities.some((city) => city.id === selected.id) ? [...cities, selected] : cities;
            const capped = zoom < 4 || zoom >= 5.5 && zoom < 8 ? sparseCityNames(features, zoom) : null;
            const filter = ["all", cityFilter(zoom, capped), checkInExclusion(exclusions)];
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

        const clearSelection = () => {
          propsRef.current.onSelect(null);
          propsRef.current.onCountrySelect(null);
        };
        const countryAt = (point: maplibregl.Point): CountrySelection | null => {
          const hit = m.queryRenderedFeatures(point, { layers: [COUNTRY_HIT] })[0];
          const code: unknown = hit?.properties["code"];
          return typeof code === "string" && /^[A-Z]{2}$/.test(code) ? { code } : null;
        };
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
            if (m.getZoom() < 4) {
              const country = countryAt(e.point);
              propsRef.current.onSelect(null);
              propsRef.current.onCountrySelect(country);
              return;
            }
            const label = m.queryRenderedFeatures(e.point, { layers: [CITY_LABEL] })
              .find((feature) => feature.properties["class"] === "city" && pointCoordinates(feature));
            const coordinates = label ? pointCoordinates(label) : null;
            if (label && coordinates) {
              const [lng, lat] = coordinates;
              propsRef.current.onCountrySelect(null);
              propsRef.current.onBlankLand({ lat, lng });
              return;
            }
            const country = countryAt(e.point);
            if (country) {
              propsRef.current.onCountrySelect(null);
              propsRef.current.onBlankLand({ lat: e.lngLat.lat, lng: e.lngLat.lng });
            } else {
              clearSelection();
            }
            return;
          }

          const hits = m.getLayer("cafe-points") ? m.queryRenderedFeatures(e.point, { layers: cafeLayers }) : [];
          const hit = hits[0];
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
        for (const id of [...cafeLayers, CITY_LABEL]) {
          m.on("mouseenter", id, () => (m.getCanvas().style.cursor = "pointer"));
          m.on("mouseleave", id, () => (m.getCanvas().style.cursor = propsRef.current.placing ? "crosshair" : ""));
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

  const { layer, places, firstLetter, secondLetter, placing, selectedId, selectedCity, selectedCountryCode, liftCountries, regionFill, focus } = props;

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
    const keyed = cafes.map((p) => ({ place: p, key: cafeImageKey(p.brand, p.status) }));
    const missing = new Map(keyed.filter((k) => !map.hasImage(k.key)).map((k) => [k.key, k]));
    void Promise.all(
      [...missing.values()].map(async ({ place, key }) => {
        const image = await drawCafeMarker(place.brand, place.status);
        if (!cancelled && !map.hasImage(key)) map.addImage(key, image, { pixelRatio: CAFE_PIXEL_RATIO });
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
    return () => { cancelled = true; };
  }, [ready, places]);

  // The selected café is drawn apart from clusters, centred on its coordinates. Only the
  // inner artwork is scaled or lit; the root keeps MapLibre's positioning untouched.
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
    let stopZoom = () => {};
    void drawCafeMarker(cafe.brand, cafe.status).then((image) => {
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
      artwork.style.width = `${CAFE_MARKER_SIZE}px`;
      artwork.style.height = `${CAFE_MARKER_SIZE}px`;
      artwork.getContext("2d")?.putImageData(image, 0, 0);
      el.append(artwork);
      // The zoom scale reaches the artwork through a CSS variable, not a root transform.
      const applyZoom = () => el.style.setProperty("--cafe-scale", cafeMarkerScale(map.getZoom()).toFixed(3));
      applyZoom();
      map.on("zoom", applyZoom);
      stopZoom = () => map.off("zoom", applyZoom);
      selectedMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([cafe.lng, cafe.lat]).addTo(map);
    }).catch((error: unknown) => console.error(error));
    return () => { cancelled = true; stopZoom(); selectedMarkerRef.current?.remove(); selectedMarkerRef.current = null; };
  }, [ready, layer, places, selectedId]);

  // City pins and selected-city artwork. Country tint is selection-only, never visit-based.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const savedCities = places.filter((p) => p.kind === "city");
    const cities = selectedCity && !savedCities.some((city) => city.id === selectedCity.id)
      ? [...savedCities, selectedCity] : savedCities;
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
    map.getSource<GeoJSONSource>(LABEL_COLLISIONS)?.setData({ type: "FeatureCollection",
      features: layer === "travel" ? cities.map((city) => ({ type: "Feature",
        geometry: { type: "Point", coordinates: [city.lng, city.lat] },
        properties: { label: selectedCity?.id === city.id ? city.name : statusLabel(city.status, firstLetter, secondLetter) || "●",
          size: selectedCity?.id === city.id ? 18 : 30, sort: selectedCity?.id === city.id ? 20000 : 10000 } })) : [] });
    map.getSource<GeoJSONSource>("city-visit-areas")?.setData(cityVisitAreas(savedCities, selectedCity?.id ?? null));
    refreshLabelsRef.current?.();
  }, [ready, places, layer, firstLetter, secondLetter, selectedCity]);

  // Selected city circle plus a two-second fading halo, without recreating layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const city = layer === "travel" ? selectedCity : null;
    map.getSource<GeoJSONSource>(SELECTED_CITY)?.setData({ type: "FeatureCollection", features: city ? [{
      type: "Feature", geometry: { type: "Point", coordinates: [city.lng, city.lat] },
      properties: { color: STATUS_COLORS[city.status].fill },
    }] : [] });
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

  // Low-zoom country selection uses feature-state only.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const apply = () => {
      const seen = new Set<string>();
      for (const feature of map.querySourceFeatures("countries")) {
        const code = String(feature.properties["code"] ?? "");
        const id = feature.id ?? code;
        if (!code || seen.has(`${String(id)}:${code}`)) continue;
        seen.add(`${String(id)}:${code}`);
        map.setFeatureState({ source: "countries", id }, {
          selected: code === selectedCountryCode,
          dimmed: selectedCountryCode !== null && code !== selectedCountryCode,
        });
      }
    };
    apply();
    map.once("idle", apply);
  }, [ready, selectedCountryCode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const active = layer === "travel" && selectedCountryCode !== null;
    map.setFilter("country-extrusion", ["==", ["get", "code"], selectedCountryCode ?? ""]);
    map.setLayoutProperty("country-extrusion", "visibility", active && liftCountries ? "visible" : "none");
    map.easeTo({ pitch: active && liftCountries ? 28 : 0, duration: 500 });
  }, [ready, layer, selectedCountryCode, liftCountries]);

  // Province / state fill: the data is fetched the first time the travel layer shows it.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || regions || layer !== "travel" || !regionFill) return;
    let cancelled = false;
    void loadAdminRegions().then((index) => {
      if (cancelled || mapRef.current !== map || map.getSource(REGIONS)) return;
      const layers = map.getStyle().layers;
      // Under the water so the simplified coastline never spills into the sea; under every label.
      const aboveLand = layers.find((l) => "source-layer" in l && l["source-layer"] === "water" && l.type === "fill")?.id
        ?? layers.find((l) => l.type === "symbol")?.id;
      const firstSymbol = layers.find((l) => l.type === "symbol")?.id;
      map.addSource(REGIONS, { type: "geojson", data: index.collection, tolerance: 0.5 });
      map.addSource(REGION_LABELS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "region-fill", type: "fill", source: REGIONS, paint: {
        "fill-color": ["match", ["coalesce", ["feature-state", "status"], "none"],
          "first", REGION_FILL_COLORS.first, "second", REGION_FILL_COLORS.second, "both", REGION_FILL_COLORS.both,
          REGION_UNVISITED_FILL],
        "fill-opacity": REGION_FILL_OPACITY, "fill-antialias": false } }, aboveLand);
      map.addLayer({ id: "region-line-thin", type: "line", source: REGIONS, maxzoom: REGION_DASH_MIN_ZOOM,
        paint: { "line-color": REGION_OUTLINE_COLOR, "line-width": 0.4, "line-opacity": 0.6 } }, aboveLand);
      map.addLayer({ id: "region-line-dash", type: "line", source: REGIONS, minzoom: REGION_DASH_MIN_ZOOM,
        paint: { "line-color": REGION_OUTLINE_COLOR, "line-width": 0.9, "line-dasharray": [3, 2.5] } }, aboveLand);
      // Added below the base labels, so country and city names win any collision.
      map.addLayer({ id: REGION_LABELS, type: "symbol", source: REGION_LABELS, minzoom: REGION_LABEL_MIN_ZOOM,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], REGION_LABEL_MIN_ZOOM, 11, 8, 14],
          "text-letter-spacing": 0.04, "text-padding": 8, "text-allow-overlap": false },
        paint: { "text-color": REGION_LABEL_COLOR, "text-halo-color": "#FFF9F0", "text-halo-width": 1.5 } }, firstSymbol);
      setRegions(index);
    }).catch((error: unknown) => console.error(error));
    return () => { cancelled = true; };
  }, [ready, regions, layer, regionFill]);

  // Lit regions are feature-state on one source: check-ins never rebuild the shapes.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !regions || !map.getSource(REGIONS)) return;
    const statuses = regionStatuses(regions, places.filter((p) => p.kind === "city"));
    map.removeFeatureState({ source: REGIONS });
    for (const [id, status] of statuses) map.setFeatureState({ source: REGIONS, id }, { status });
    map.getSource<GeoJSONSource>(REGION_LABELS)?.setData(regionLabels(regions, statuses, lang));
  }, [ready, regions, places, lang]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !regions) return;
    for (const id of REGION_LAYERS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", layer === "travel" && regionFill ? "visible" : "none");
    }
  }, [ready, regions, layer, regionFill]);

  // Switch between the two layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const coffee = layer === "coffee" ? "visible" : "none";
    for (const id of ["cafe-clusters", "cafe-cluster-count", "cafe-points"]) {
      map.setLayoutProperty(id, "visibility", coffee);
    }
    for (const id of ["country-fill", "country-outline", "city-visit-fill"]) {
      map.setLayoutProperty(id, "visibility", layer === "travel" ? "visible" : "none");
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
      if (event.key !== "Escape" || !propsRef.current.selectedId && !propsRef.current.selectedCountryCode) return;
      propsRef.current.onSelect(null);
      propsRef.current.onCountrySelect(null);
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);

  const resetUsView = () => {
    const map = mapRef.current;
    if (!map) return;
    props.onSelect(null);
    props.onCountrySelect(null);
    map.easeTo({ pitch: 0, bearing: 0, duration: 0 });
    map.fitBounds(US_BOUNDS, { padding: 40, duration: 800 });
  };

  return (
    <div className="absolute inset-0 bg-background">
      <div ref={containerRef} className="h-full w-full" data-testid="world-map" data-ready={ready} data-regions={regions !== null} />
      <div className="absolute top-36 left-3 flex flex-col overflow-hidden rounded-2xl border-2 border-dashed border-border bg-card/95 shadow-soft lg:top-28 sm:left-4">
        <Button variant="plain" size="plain" type="button" aria-label={t("zoomIn")} title={t("zoomIn")}
          className="rounded-none p-3 hover:bg-secondary" onClick={() => mapRef.current?.zoomIn({ duration: 250 })}>
          <Plus className="h-5 w-5" />
        </Button>
        <Button variant="plain" size="plain" type="button" aria-label={t("zoomOut")} title={t("zoomOut")}
          className="rounded-none border-y p-3 hover:bg-secondary" onClick={() => mapRef.current?.zoomOut({ duration: 250 })}>
          <Minus className="h-5 w-5" />
        </Button>
        <Button variant="plain" size="plain" type="button" aria-label={t("resetUsView")} title={t("resetUsView")}
          data-testid="reset-us-view" className="rounded-none p-3 hover:bg-secondary" onClick={resetUsView}>
          <House className="h-5 w-5" />
        </Button>
      </div>
      {failed && (
        <p className="absolute inset-x-0 top-1/2 text-center text-sm text-muted-foreground">
          {t("loadFailed")}
        </p>
      )}
    </div>
  );
}
