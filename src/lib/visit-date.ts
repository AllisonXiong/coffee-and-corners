import type { Lang } from "@/lib/i18n";

/** Shows a saved `YYYY-MM-DD` visit date the way people write it: "2024年3月12日" or "March 12, 2024". */
export function formatVisitDate(iso: string, lang: Lang): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (lang === "zh") return `${year}年${month}月${day}日`;
  return new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, day)));
}
