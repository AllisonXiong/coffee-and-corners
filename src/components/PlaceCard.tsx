import { Button } from "@/components/ui/button";
import { ExternalLink, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useI18n } from "@/lib/i18n";
import type { Member, Visit, VisitPatch } from "@/lib/map-data";
import { cafeIconSvg, marshmallowSvg, svgUrl } from "@/lib/marker-art";
import { placeStatus } from "@/lib/status";
import { needsVerification, type DisplayPlace } from "@/lib/brand-stores";
import { countryName } from "@/lib/city-selection";

const slotClasses = {
  1: "bg-me text-me-foreground border-me",
  2: "bg-partner text-partner-foreground border-partner",
} as const;

export function todayLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function PlaceCard({
  place,
  visits,
  members,
  userId,
  onSetVisit,
  onRemove,
  onClose,
  onCheckIn,
  checkInPending = false,
}: {
  place: DisplayPlace;
  visits: Visit[];
  members: Member[];
  userId: string;
  onSetVisit: (patch: VisitPatch) => void;
  onRemove?: () => void;
  onClose: () => void;
  onCheckIn?: (patch: VisitPatch) => void;
  checkInPending?: boolean;
}) {
  const { t } = useI18n();
  const visitOf = (member: Member | undefined) =>
    member ? visits.find((v) => v.place_id === place.id && v.user_id === member.user_id) : undefined;
  const first = members.find((m) => m.slot === 1);
  const second = members.find((m) => m.slot === 2);
  const status = placeStatus(visitOf(first)?.visited ?? false, visitOf(second)?.visited ?? false);
  const mine = visits.find((v) => v.place_id === place.id && v.user_id === userId);
  const iVisited = mine?.visited ?? false;

  const [note, setNote] = useState(mine?.note ?? "");
  const [date, setDate] = useState(mine?.visited_on ?? "");
  useEffect(() => {
    setDate(mine?.visited_on ?? "");
  }, [place.id, mine?.visited_on]);
  useEffect(() => {
    setNote(mine?.note ?? "");
  }, [place.id, mine?.note]);

  const mapsQuery = place.address ? `${place.name} ${place.address}` : `${place.lat},${place.lng}`;
  const subtitle = place.kind === "city" ? place.country : place.address;

  return (
    <section
      aria-label={place.name}
      className="place-card-enter pointer-events-auto relative mx-auto max-h-[calc(100dvh-10rem)] w-full max-w-lg overflow-y-auto rounded-t-3xl border-2 border-b-0 border-dashed border-border bg-card p-5 pb-6 shadow-soft sm:mb-4 sm:rounded-3xl sm:border-b-2"
    >
      <span className="washi" aria-hidden />
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        {place.kind === "cafe" ? (
          <span className="relative mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary">
            <img
              src={svgUrl(cafeIconSvg(place.brand === "blue_bottle" ? "blue_bottle" : "other", status))}
              alt=""
              className="h-8 w-8"
            />
            {status === "both" && (
              <img src={svgUrl(marshmallowSvg)} alt="" className="absolute -top-1.5 -right-1.5 h-6 w-6" />
            )}
          </span>
        ) : (
          <span className="mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary text-2xl">
            ✈️
          </span>
        )}
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-semibold break-words">{place.name}</h2>
          {subtitle && <p className="text-sm text-muted-foreground break-words">{subtitle}</p>}
          {place.kind === "cafe" && (
            <a
              href={place.maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-accent-foreground underline decoration-dotted underline-offset-4"
            >
              {t("openInGoogleMaps")} <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
        <Button variant="plain" size="plain"
          type="button"
          onClick={onClose}
          aria-label={t("cancel")}
          className="shrink-0 rounded-full p-2 text-muted-foreground hover:bg-secondary"
        >
          <X className="h-5 w-5" />
        </Button>
      </div>

      {needsVerification(place.confidence) && <p className="mt-3 rounded-xl bg-both px-3 py-2 text-sm text-both-foreground">{t("storeUnverified")}</p>}

      <div className="mt-4 grid grid-cols-2 gap-3">
        {([1, 2] as const).map((slot) => {
          const member = members.find((m) => m.slot === slot);
          const visit = visitOf(member);
          const visited = visit?.visited ?? false;
          const isMe = member?.user_id === userId;
          const base =
            "flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 px-3 py-2 text-center transition-all";
          const look = visited
            ? slotClasses[slot]
            : "border-unvisited-border bg-unvisited text-muted-foreground";
          const body = (
            <>
              <span className="font-display text-2xl leading-none font-semibold">
                {member?.letter ?? "?"}
              </span>
              <span className="mt-1 text-xs font-semibold">
                {!member
                  ? t("waitingPartner")
                  : isMe
                    ? checkInPending
                      ? t("saving")
                      : place.kind === "city" && visited
                        ? t("visitedCancel")
                        : t("iveBeen")
                    : visited
                      ? t("theyveBeen")
                      : t("notYet")}
              </span>
            </>
          );
          return isMe ? (
            <Button variant="plain" size="plain"
              key={slot}
              type="button"
              aria-pressed={visited}
              disabled={checkInPending}
              onClick={() => {
                if (place.kind === "city" && onCheckIn) {
                  onCheckIn(visited ? { visited: false } : {
                    visited: true, visited_on: date || todayLocal(), note: note || null,
                  });
                  return;
                }
                onSetVisit(
                  visited || mine?.visited_on
                    ? { visited: !visited }
                    : { visited: true, visited_on: todayLocal() },
                );
              }}
              className={`${base} ${look} cursor-pointer hover:scale-[1.02] active:scale-95 disabled:opacity-60`}
            >
              {body}
            </Button>
          ) : (
            <div key={slot} aria-disabled className={`${base} ${look} border-dashed opacity-90`}>
              {body}
            </div>
          );
        })}
      </div>

      {(iVisited || place.kind === "city") && (
        <div className="mt-4 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
          <label className="block text-xs font-semibold text-muted-foreground">
            {t("date")}
            <input
              type="date"
              value={date}
              disabled={checkInPending}
              onChange={(e) => {
                setDate(e.target.value);
                if (iVisited) onSetVisit({ visited: true, visited_on: e.target.value || null });
              }}
              className="mt-1 block h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"
            />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">
            {t("note")}
            <textarea
              value={note}
              maxLength={1000}
              rows={2}
              disabled={checkInPending}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => {
                if (iVisited && note !== (mine?.note ?? "")) onSetVisit({ visited: true, note: note || null });
              }}
              placeholder={t("notePlaceholder")}
              className="mt-1 block w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>
        </div>
      )}

      {members
        .filter((m) => m.user_id !== userId)
        .map((m) => {
          const visit = visitOf(m);
          if (!visit?.visited || (!visit.visited_on && !visit.note)) return null;
          return (
            <p key={m.id} className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm">
              <span className="font-display font-semibold">{m.letter}</span>
              {visit.visited_on && <span className="text-muted-foreground"> · {visit.visited_on}</span>}
              {visit.note && <span> · {visit.note}</span>}
            </p>
          );
        })}

      {onRemove && !place.id.startsWith("draft:") && (
        <Button variant="plain" size="plain"
          type="button"
          onClick={() => {
            if (window.confirm(t(place.brand === "blue_bottle" ? "hideStoreConfirm" : "removeConfirm"))) onRemove();
          }}
          className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" /> {t(needsVerification(place.confidence) ? "hideClosedStore" : place.brand === "blue_bottle" ? "hideStore" : "remove")}
        </Button>
      )}
    </section>
  );
}

export function CountryCard({ code, onClose }: { code: string; onClose: () => void }) {
  const { t, lang } = useI18n();
  const name = countryName(code, lang) ?? code;
  return (
    <section aria-label={name}
      className="place-card-enter pointer-events-auto relative mx-auto w-full max-w-lg rounded-t-3xl border-2 border-b-0 border-dashed border-border bg-card p-5 pb-6 shadow-soft sm:mb-4 sm:rounded-3xl sm:border-b-2">
      <span className="washi" aria-hidden />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{code}</p>
          <h2 className="font-display text-2xl font-semibold">{name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("zoomForCities")}</p>
        </div>
        <Button variant="plain" size="plain" type="button" onClick={onClose} aria-label={t("cancel")}
          className="shrink-0 rounded-full p-2 text-muted-foreground hover:bg-secondary">
          <X className="h-5 w-5" />
        </Button>
      </div>
    </section>
  );
}
