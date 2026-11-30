// Pure visit-status rules shared by the map, the cards and the stats.
// "first" is the member in slot 1 (the map creator), "second" the member in slot 2.
export type Status = "none" | "first" | "second" | "both";

export const STATUS_COLORS: Record<Status, { fill: string; text: string; stroke: string }> = {
  first: { fill: "#9FE3C6", text: "#1F5C46", stroke: "#6FC9A6" },
  second: { fill: "#4A2C21", text: "#FFF4E6", stroke: "#2F1B14" },
  both: { fill: "#FFE49A", text: "#5A3A12", stroke: "#E6C25E" },
  none: { fill: "#EDE9E3", text: "#8A8178", stroke: "#B5ADA3" },
};

export function placeStatus(firstVisited: boolean, secondVisited: boolean): Status {
  if (firstVisited && secondVisited) return "both";
  if (firstVisited) return "first";
  if (secondVisited) return "second";
  return "none";
}

/** The text shown on pins and badges: one letter, both letters, or nothing. */
export function statusLabel(status: Status, firstLetter: string, secondLetter: string): string {
  if (status === "both") return `${firstLetter}${secondLetter}`;
  if (status === "first") return firstLetter;
  if (status === "second") return secondLetter;
  return "";
}

/**
 * A country takes the highest status among its cities: both > first or second.
 * When one city is first-only and another second-only, the country counts as both.
 */
export function countryStatus(cityStatuses: Status[]): Status {
  let first = false;
  let second = false;
  for (const s of cityStatuses) {
    if (s === "both" || s === "first") first = true;
    if (s === "both" || s === "second") second = true;
  }
  return placeStatus(first, second);
}

export function countStatuses(statuses: Status[]): Record<Status, number> {
  const out: Record<Status, number> = { none: 0, first: 0, second: 0, both: 0 };
  for (const s of statuses) out[s] += 1;
  return out;
}
