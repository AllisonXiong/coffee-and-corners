// Café marker pictures, shared by the map (drawn to canvas) and the cards. Every size comes from marker-config.ts.
// Every picture is centred in its viewBox so the marker's anchor is its geometric centre.
import { BASE_HEIGHT_PX, BOTTLE_OUTLINE_PX, GLOBAL_SIZE_MULTIPLIER, MARKER_SHADOW, MAX_RENDER_PIXEL_RATIO, MIN_STROKE_PX,
  ZOOM_SCALE_STOPS } from "./marker-config";
import type { Status } from "./status";
import bearAsset from "@/assets/bear.png.asset.json";
import cupAsset from "@/assets/cup.png.asset.json";
import bearCupAsset from "@/assets/bear-cup.png.asset.json";

const svg = (viewBox: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;

const MALLOW = "#FFF7F9";
const MALLOW_LINE = "#F2A9BA";
const INK = "#3A2418";
const CHOCOLATE = "#4A2C21";

/** Bear: the first member went. */
export const bearSvg = svg(
  "0 0 48 48",
  `<g stroke="${MALLOW_LINE}" stroke-width="1.6" fill="${MALLOW}"><circle cx="13" cy="13" r="6.5"/><circle cx="35" cy="13" r="6.5"/><rect x="7" y="11" width="34" height="31" rx="13"/></g>` +
    `<circle cx="13" cy="13" r="2.8" fill="#FFD0DC"/><circle cx="35" cy="13" r="2.8" fill="#FFD0DC"/>` +
    `<ellipse cx="18" cy="25" rx="1.7" ry="2.3" fill="${INK}"/><ellipse cx="30" cy="25" rx="1.7" ry="2.3" fill="${INK}"/>` +
    `<ellipse cx="24" cy="30" rx="2.4" ry="1.7" fill="#F58CA5"/>` +
    `<path d="M24 31.7v1.8m-2.6.9q2.6 2 5.2 0" stroke="${INK}" stroke-width="1.1" fill="none" stroke-linecap="round"/>` +
    `<circle cx="13.5" cy="31" r="2.6" fill="#FFB7C8" opacity=".8"/><circle cx="34.5" cy="31" r="2.6" fill="#FFB7C8" opacity=".8"/>`,
);

const cup = (fill: string, line: string, latte: string, edge: string) =>
  svg(
    "0 0 48 48",
    `<path d="M15 5q-3 4 0 8M23 3q-3 4 0 8" stroke="${line}" stroke-width="2.6" fill="none" stroke-linecap="round"/>` +
      `<path d="M34 21h2.5a5.5 5.5 0 0 1 0 11H32" fill="none" stroke="${line}" stroke-width="3.2" stroke-linecap="round"/>` +
      `<path d="M6 18h28v9a13 13 0 0 1-13 13h-2A13 13 0 0 1 6 27z" fill="${fill}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round"/>` +
      `<ellipse cx="20" cy="20.2" rx="11" ry="1.9" fill="${latte}"/>` +
      `<path d="M9 44.5h22" stroke="${line}" stroke-width="3" stroke-linecap="round"/>`,
  );

/** Dark chocolate cup with a thin white edge: the second member went. */
export const cupSvg = cup(CHOCOLATE, CHOCOLATE, "#D9A273", "#FFFFFF");
export const cupHollowSvg = cup("#FFFDF8", "#B5ADA3", "#EDE9E3", "#B5ADA3");

/** Bear hugging a cup: both went. */
export const bearCupSvg = svg(
  "0 0 48 48",
  `<g stroke="${MALLOW_LINE}" stroke-width="1.5" fill="${MALLOW}"><circle cx="14" cy="10" r="5.5"/><circle cx="34" cy="10" r="5.5"/><rect x="8" y="7" width="32" height="30" rx="12.5"/></g>` +
    `<circle cx="14" cy="10" r="2.3" fill="#FFD0DC"/><circle cx="34" cy="10" r="2.3" fill="#FFD0DC"/>` +
    `<ellipse cx="19" cy="18" rx="1.6" ry="2.1" fill="${INK}"/><ellipse cx="29" cy="18" rx="1.6" ry="2.1" fill="${INK}"/>` +
    `<ellipse cx="24" cy="22.3" rx="2.2" ry="1.5" fill="#F58CA5"/>` +
    `<circle cx="14" cy="22.5" r="2.2" fill="#FFB7C8" opacity=".8"/><circle cx="34" cy="22.5" r="2.2" fill="#FFB7C8" opacity=".8"/>` +
    `<path d="M13 27h22v6a10 10 0 0 1-10 10h-2a10 10 0 0 1-10-10z" fill="${CHOCOLATE}" stroke="#FFFFFF" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<ellipse cx="24" cy="28.8" rx="8.6" ry="1.5" fill="#D9A273"/>` +
    `<g stroke="${MALLOW_LINE}" stroke-width="1.4" fill="${MALLOW}"><ellipse cx="12.5" cy="33" rx="4.2" ry="3.5"/><ellipse cx="35.5" cy="33" rx="4.2" ry="3.5"/></g>`,
);

// The bottle mark from the Blue Bottle logo, without the wordmark.
const BOTTLE_PATH =
  "m118.676 9.412c-6.7-.957-8.494-.239-8.494-6.819.12-1.555 1.794-5.024 4.905.12 1.435 1.675 3.23 2.512 4.665 2.99-1.316-.478 8.733 1.795 15.433.48 1.675 1.196 0 3.23-.598 3.828-.12.12-6.58 1.794-12.681 1.316 0-.12-.718-1.795-.599-1.795-.12.12-2.512 0-2.631-.12m46.776 85.538c-.359-2.632-.718-5.145-1.196-7.418-3.23-11.245-7.418-23.089-18.663-28.233-4.785-1.794-13.758-1.435-15.074-12.561v-33.856l-14.356 2.87v2.154l-.239 6.46s0 2.991.12 6.82c.239 17.227 1.196 28.233-17.586 35.291-11.605 4.427-12.323 9.57-13.638 22.97-.12.957-.24 1.914-.24 2.87 0-.358-3.828 37.326 8.853 97.382 0 0 1.914 9.81 2.153 11.126.12.717.838 1.674 2.872 3.11 21.534 5.144 26.2 1.436 37.445 2.871 11.484 1.555 21.653-5.862 21.892-5.981 1.077-.36 4.905-8.016 5.384-17.826 4.666-26.2 3.47-68.07 2.273-88.05";
const BOTTLE_BLUE = "#00A8D9";
/** The bottle's own drawing units: its picture is a square of this many units. */
const BOTTLE_UNITS = 220;
const BOTTLE_STROKE_UNITS = 9;
/** Where the liquid surface sits (y in the bottle's own units) for each visit state. */
const BOTTLE_LIQUID_TOP: Record<Status, number | null> = { none: null, first: 132, second: 132, both: -20 };

export type MarkerIconKind = keyof typeof BASE_HEIGHT_PX;
/** Height (and width: every picture is square) in CSS px at zoom 5, a whole number. */
export const markerHeightPx = (kind: MarkerIconKind) => Math.max(1, Math.round(BASE_HEIGHT_PX[kind] * GLOBAL_SIZE_MULTIPLIER));

/** Zoom multiplier: linear between the stops, held flat outside them. */
export function markerZoomScale(zoom: number): number {
  const stops = ZOOM_SCALE_STOPS;
  const first = stops[0], last = stops[stops.length - 1];
  if (!first || !last) return 1;
  if (zoom <= first[0]) return first[1];
  if (zoom >= last[0]) return last[1];
  for (let i = 1; i < stops.length; i += 1) {
    const a = stops[i - 1], b = stops[i];
    if (a && b && zoom <= b[0]) return a[1] + ((zoom - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  }
  return last[1];
}
/** The same curve for the map's own `icon-size`. */
export const markerZoomExpression = (): unknown[] => ["interpolate", ["linear"], ["zoom"], ...ZOOM_SCALE_STOPS.flat()];
const MAX_ZOOM_SCALE = Math.max(...ZOOM_SCALE_STOPS.map(([, scale]) => scale));
const MIN_ZOOM_SCALE = Math.min(...ZOOM_SCALE_STOPS.map(([, scale]) => scale));

/**
 * The bottle outline never changes; visits only raise the liquid inside it. The liquid is the bottle's own
 * shape painted up to the surface (no clipping), so it meets the inner wall exactly; the white outer edge and
 * the blue line are strokes of that same shape, kept at least MIN_STROKE_PX wide at the smallest size shown.
 */
function bottle(status: Status): string {
  const height = markerHeightPx("bottle");
  const outline = (BOTTLE_OUTLINE_PX * BOTTLE_UNITS) / Math.max(1, height - 2 * BOTTLE_OUTLINE_PX);
  const units = BOTTLE_UNITS + 2 * outline;
  const stroke = Math.max(BOTTLE_STROKE_UNITS, (MIN_STROKE_PX * units) / (height * MIN_ZOOM_SCALE));
  const top = BOTTLE_LIQUID_TOP[status];
  const liquid = top === null ? "" : top < 0
    ? `<path d="${BOTTLE_PATH}" fill="${BOTTLE_BLUE}"/>`
    : `<linearGradient id="l" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${top + 1.5}">` +
      `<stop offset="0" stop-color="${BOTTLE_BLUE}" stop-opacity="0"/><stop offset="1" stop-color="${BOTTLE_BLUE}"/></linearGradient>` +
      `<path d="${BOTTLE_PATH}" fill="url(#l)"/>`;
  return svg(
    `${15 - outline} ${-6 - outline} ${units} ${units}`,
    `<path d="${BOTTLE_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="${stroke + 2 * outline}" stroke-linejoin="round"/>` +
      `${liquid}<path d="${BOTTLE_PATH}" fill="none" stroke="${BOTTLE_BLUE}" stroke-width="${stroke}" stroke-linejoin="round" stroke-linecap="round"/>`,
  );
}

export const svgUrl = (art: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(art)}`;

export type Brand = "blue_bottle" | "other";
export type CafeIcon = { kind: MarkerIconKind; url: string };

/**
 * The one picture a café gets, for the map and the cards alike. Blue Bottle keeps its bottle and fills up:
 * empty, half (one member), full (both). Other cafés: bear for the first member, cup for the second,
 * the bear hugging the cup for both, a hollow cup when unvisited.
 */
export function cafeIcon(brand: Brand, status: Status): CafeIcon {
  if (brand === "blue_bottle") return { kind: "bottle", url: svgUrl(bottle(status)) };
  if (status === "first") return { kind: "bear", url: bearAsset.url };
  if (status === "second") return { kind: "cup", url: cupAsset.url };
  if (status === "both") return { kind: "bearCup", url: bearCupAsset.url };
  return { kind: "cup", url: svgUrl(cupHollowSvg) };
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(url: string): Promise<HTMLImageElement> {
  let cached = imageCache.get(url);
  if (!cached) {
    cached = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("marker art failed to load"));
      img.src = url;
    });
    imageCache.set(url, cached);
  }
  return cached;
}

export const cafeImageKey = (brand: Brand, status: Status) => `cafe-icon-${brand}-${status}`;
/** CSS drop-shadow for pictures shown as page elements; the map canvas draws the same shadow itself. */
export const markerDropShadow = `drop-shadow(0 ${MARKER_SHADOW.offsetYPx}px ${MARKER_SHADOW.blurPx}px ${MARKER_SHADOW.color})`;

export type CafeMarkerImage = { image: ImageData; pixelRatio: number; size: number };
/**
 * Draws the café marker for the map: the picture, untouched, centred in a box with room for its soft shadow.
 * It is drawn once at the largest size the zoom curve reaches, in whole device pixels, so the map only ever
 * scales it down. `size` is the picture's height in CSS px at zoom 5.
 */
export async function drawCafeMarker(brand: Brand, status: Status): Promise<CafeMarkerImage> {
  const icon = cafeIcon(brand, status);
  const img = await loadImage(icon.url);
  const size = markerHeightPx(icon.kind);
  const density = Math.min(MAX_RENDER_PIXEL_RATIO, Math.max(1, window.devicePixelRatio || 1)) * MAX_ZOOM_SCALE;
  const art = Math.round(size * density);
  const margin = Math.ceil((MARKER_SHADOW.blurPx * 2 + MARKER_SHADOW.offsetYPx) * density);
  const px = art + 2 * margin;
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.imageSmoothingQuality = "high";
  ctx.shadowColor = MARKER_SHADOW.color;
  ctx.shadowBlur = MARKER_SHADOW.blurPx * density;
  ctx.shadowOffsetY = MARKER_SHADOW.offsetYPx * density;
  ctx.drawImage(img, margin, margin, art, art);
  return { image: ctx.getImageData(0, 0, px, px), pixelRatio: art / size, size };
}
