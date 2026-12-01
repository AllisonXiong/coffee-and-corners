// SVG art for café markers, shared by the map (drawn to canvas) and the cards.
// Every picture is centred in its viewBox so the marker's anchor is its geometric centre.
import type { Status } from "./status";

const svg = (viewBox: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;

const MALLOW = "#FFF7F9";
const MALLOW_LINE = "#F2A9BA";
const INK = "#3A2418";
const CHOCOLATE = "#4A2C21";

/** Marshmallow bear: the first member went. */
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

/** Marshmallow bear hugging a cup: both went. */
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
/** Where the liquid surface sits (y in the bottle's own units) for each visit state. */
const BOTTLE_LIQUID_TOP: Record<Status, number | null> = { none: null, first: 132, second: 132, both: -20 };

/** The bottle outline never changes; visits only raise the liquid inside it. */
function bottle(status: Status): string {
  const top = BOTTLE_LIQUID_TOP[status];
  const liquid =
    top === null
      ? ""
      : `<clipPath id="b"><path d="${BOTTLE_PATH}"/></clipPath><rect clip-path="url(#b)" x="0" y="${top}" width="240" height="${240 - top}" fill="${BOTTLE_BLUE}"/>`;
  return svg(
    "15 -6 220 220",
    `<path d="${BOTTLE_PATH}" fill="#FFFFFF"/>${liquid}<path d="${BOTTLE_PATH}" fill="none" stroke="${BOTTLE_BLUE}" stroke-width="9" stroke-linejoin="round"/>`,
  );
}

export const svgUrl = (art: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(art)}`;

export type Brand = "blue_bottle" | "other";

/**
 * Which picture a café gets. Blue Bottle keeps its bottle and fills up: empty, half
 * (one member), full (both). Other cafés: marshmallow bear for the first member, cup
 * for the second, the bear hugging the cup for both, a hollow cup when unvisited.
 */
export function cafeIconSvg(brand: Brand, status: Status): string {
  if (brand === "blue_bottle") return bottle(status);
  if (status === "first") return bearSvg;
  if (status === "second") return cupSvg;
  if (status === "both") return bearCupSvg;
  return cupHollowSvg;
}

/** Marker box in CSS px; the picture sits in its centre with room for outline and shadow. */
export const CAFE_MARKER_SIZE = 36;
const ICON = 26;
const SCALE = 3;
export const CAFE_PIXEL_RATIO = SCALE;
const OUTLINE = 1.5;

/** Markers shrink slightly when zoomed out. Applied to the artwork only, never the anchor. */
export const CAFE_ZOOM_SCALE = { fromZoom: 2, from: 0.85, toZoom: 5, to: 1 } as const;
const ZOOM_SCALE = CAFE_ZOOM_SCALE;
export function cafeMarkerScale(zoom: number): number {
  const t = (zoom - ZOOM_SCALE.fromZoom) / (ZOOM_SCALE.toZoom - ZOOM_SCALE.fromZoom);
  return ZOOM_SCALE.from + Math.min(1, Math.max(0, t)) * (ZOOM_SCALE.to - ZOOM_SCALE.from);
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadSvg(art: string): Promise<HTMLImageElement> {
  let cached = imageCache.get(art);
  if (!cached) {
    cached = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("marker art failed to load"));
      img.src = svgUrl(art);
    });
    imageCache.set(art, cached);
  }
  return cached;
}

export const cafeImageKey = (brand: Brand, status: Status) => `cafe-icon-${brand}-${status}`;

function layer(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = CAFE_MARKER_SIZE * SCALE;
  canvas.height = CAFE_MARKER_SIZE * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  return [canvas, ctx];
}

/** Draws the café marker: just the picture, with a thin white outline and a soft shadow. */
export async function drawCafeMarker(brand: Brand, status: Status): Promise<ImageData> {
  const icon = await loadSvg(cafeIconSvg(brand, status));
  const px = CAFE_MARKER_SIZE * SCALE;
  const inset = ((CAFE_MARKER_SIZE - ICON) / 2) * SCALE;

  const [art, artCtx] = layer();
  artCtx.drawImage(icon, inset, inset, ICON * SCALE, ICON * SCALE);

  const [white, whiteCtx] = layer();
  whiteCtx.drawImage(art, 0, 0);
  whiteCtx.globalCompositeOperation = "source-in";
  whiteCtx.fillStyle = "#FFFFFF";
  whiteCtx.fillRect(0, 0, px, px);

  const [outline, outlineCtx] = layer();
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2;
    outlineCtx.drawImage(white, Math.cos(angle) * OUTLINE * SCALE, Math.sin(angle) * OUTLINE * SCALE);
  }

  const [, ctx] = layer();
  ctx.save();
  ctx.shadowColor = "rgba(74, 44, 33, 0.38)";
  ctx.shadowBlur = 2.5 * SCALE;
  ctx.shadowOffsetY = 1 * SCALE;
  ctx.drawImage(outline, 0, 0);
  ctx.restore();
  ctx.drawImage(art, 0, 0);
  return ctx.getImageData(0, 0, px, px);
}
