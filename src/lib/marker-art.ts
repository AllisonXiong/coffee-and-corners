// SVG art for café markers, shared by the map (drawn to canvas) and the cards.
import { STATUS_COLORS, type Status } from "./status";

export const bearSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="12" cy="12" r="7" fill="#B98155"/><circle cx="36" cy="12" r="7" fill="#B98155"/><circle cx="12" cy="12" r="3.5" fill="#F3D2B3"/><circle cx="36" cy="12" r="3.5" fill="#F3D2B3"/><circle cx="24" cy="26" r="17" fill="#C99466"/><ellipse cx="24" cy="31" rx="8" ry="6" fill="#FBE9D3"/><circle cx="17" cy="24" r="2" fill="#3A2418"/><circle cx="31" cy="24" r="2" fill="#3A2418"/><ellipse cx="24" cy="28.5" rx="2.6" ry="1.8" fill="#3A2418"/><path d="M24 30v3m-3 1q3 2 6 0" stroke="#3A2418" stroke-width="1.2" fill="none" stroke-linecap="round"/><circle cx="12.5" cy="30" r="2.5" fill="#F7A8B8" opacity=".7"/><circle cx="35.5" cy="30" r="2.5" fill="#F7A8B8" opacity=".7"/></svg>`;

const cup = (fill: string, stroke: string, steam: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M15 5q-3 4 0 8M23 3q-3 4 0 8M31 5q-3 4 0 8" stroke="${steam}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M7 19h30v9a13 13 0 0 1-13 13h-4A13 13 0 0 1 7 28z" fill="${fill}" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"/><path d="M37 22h2.5a5 5 0 0 1 0 10H36" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/><path d="M9 45h26" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/></svg>`;

export const cupSvg = cup("#D9A273", "#4A2C21", "#B5957D");
export const cupHollowSvg = cup("none", "#B5ADA3", "#CFC8BF");

// The bottle mark from the Blue Bottle logo, without the wordmark.
const BOTTLE_PATH =
  "m118.676 9.412c-6.7-.957-8.494-.239-8.494-6.819.12-1.555 1.794-5.024 4.905.12 1.435 1.675 3.23 2.512 4.665 2.99-1.316-.478 8.733 1.795 15.433.48 1.675 1.196 0 3.23-.598 3.828-.12.12-6.58 1.794-12.681 1.316 0-.12-.718-1.795-.599-1.795-.12.12-2.512 0-2.631-.12m46.776 85.538c-.359-2.632-.718-5.145-1.196-7.418-3.23-11.245-7.418-23.089-18.663-28.233-4.785-1.794-13.758-1.435-15.074-12.561v-33.856l-14.356 2.87v2.154l-.239 6.46s0 2.991.12 6.82c.239 17.227 1.196 28.233-17.586 35.291-11.605 4.427-12.323 9.57-13.638 22.97-.12.957-.24 1.914-.24 2.87 0-.358-3.828 37.326 8.853 97.382 0 0 1.914 9.81 2.153 11.126.12.717.838 1.674 2.872 3.11 21.534 5.144 26.2 1.436 37.445 2.871 11.484 1.555 21.653-5.862 21.892-5.981 1.077-.36 4.905-8.016 5.384-17.826 4.666-26.2 3.47-68.07 2.273-88.05";
const bottle = (fill: string, stroke: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 -6 220 220"><path d="${BOTTLE_PATH}" fill="${fill}" stroke="${stroke}" stroke-width="9" stroke-linejoin="round"/></svg>`;

export const blueBottleSvg = bottle("#00A8D9", "none");
export const blueBottleHollowSvg = bottle("#FFFFFF", "#00A8D9");

export const marshmallowSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="8" cy="8" r="5" fill="#FFDDE6" stroke="#F2A9BA" stroke-width="1.2"/><circle cx="24" cy="8" r="5" fill="#FFDDE6" stroke="#F2A9BA" stroke-width="1.2"/><circle cx="16" cy="18" r="12" fill="#FFF3F6" stroke="#F2A9BA" stroke-width="1.2"/><ellipse cx="11.5" cy="17" rx="1.3" ry="1.9" fill="#2B2B2B"/><ellipse cx="20.5" cy="17" rx="1.3" ry="1.9" fill="#2B2B2B"/><ellipse cx="16" cy="21.5" rx="2" ry="1.4" fill="#F58CA5"/></svg>`;

export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export type Brand = "blue_bottle" | "other";

/**
 * Which picture a café gets: the first member's visits show the bear, the second
 * member's show the Blue Bottle mark or the cup; unvisited shows a hollow outline.
 */
export function cafeIconSvg(brand: Brand, status: Status): string {
  if (brand === "blue_bottle") {
    return status === "none" ? blueBottleHollowSvg : bottle(STATUS_COLORS[status].fill, "#00A8D9");
  }
  if (status === "first") return bearSvg;
  if (status === "none") return cupHollowSvg;
  return cupSvg;
}

const W = 64;
const H = 84;
const SCALE = 2;
export const CAFE_ICON_OFFSET: [number, number] = [0, 12];

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadSvg(svg: string): Promise<HTMLImageElement> {
  let cached = imageCache.get(svg);
  if (!cached) {
    cached = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("marker art failed to load"));
      img.src = svgUrl(svg);
    });
    imageCache.set(svg, cached);
  }
  return cached;
}

export const cafeImageKey = (brand: Brand, status: Status, label: string) =>
  `cafe-${brand}-${status}-${label}`;

/** Draws the whole café marker: picture, status badge underneath, marshmallow bear when both went. */
export async function drawCafeMarker(
  brand: Brand,
  status: Status,
  label: string,
): Promise<ImageData> {
  const [icon, marshmallow] = await Promise.all([
    loadSvg(cafeIconSvg(brand, status)),
    loadSvg(marshmallowSvg),
    document.fonts.load('600 13px "Fredoka"').catch(() => undefined),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.scale(SCALE, SCALE);
  const colors = STATUS_COLORS[status];

  ctx.save();
  ctx.shadowColor = "rgba(90, 58, 18, 0.3)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.arc(32, 30, 23, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFDF8";
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(32, 30, 23, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = status === "none" ? (brand === "blue_bottle" ? "#00A8D9" : STATUS_COLORS.none.stroke) : colors.fill;
  if (status === "none" && brand !== "blue_bottle") ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.drawImage(icon, 16, 14, 32, 32);

  if (status !== "none" && label) {
    const bw = label.length > 1 ? 32 : 24;
    const bh = 19;
    const bx = 32 - bw / 2;
    const by = 57;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 9.5);
    ctx.fillStyle = colors.fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFDF8";
    ctx.stroke();
    ctx.fillStyle = colors.text;
    ctx.font = '600 13px "Fredoka", "Nunito", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 32, by + bh / 2 + 0.5);
  }

  if (status === "both") ctx.drawImage(marshmallow, 41, 0, 23, 23);

  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
