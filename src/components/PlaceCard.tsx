import { Button } from "@/components/ui/button";
import { ExternalLink, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useI18n } from "@/lib/i18n";
import type { Member, Visit, VisitPatch } from "@/lib/map-data";
import { cafeIcon } from "@/lib/marker-art";
import { CARD_ICON_HEIGHT_PX } from "@/lib/marker-config";
import { placeStatus } from "@/lib/status";
import { needsVerification, type DisplayPlace } from "@/lib/brand-stores";
import { formatVisitDate } from "@/lib/visit-date";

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
  const { t, lang } = useI18n();
  // A draft is a place picked but not saved yet: nothing is written until "Add".
  const isDraft = place.id.startsWith("draft:");
  const visitOf = (member: Member | undefined) =>
    member ? visits.find((v) => v.place_id === place.id && v.user_id === member.user_id) : undefined;
  const first = members.find((m) => m.slot === 1);
  const second = members.find((m) => m.slot === 2);
  const status = placeStatus(visitOf(first)?.visited ?? false, visitOf(second)?.visited ?? false);
  const mine = visits.find((v) => v.place_id === place.id && v.user_id === userId);
  const iVisited = mine?.visited ?? false;
  // City and draft cards hand the write to the page, which also creates the place and closes the card.
  const checkIn = place.kind === "city" || isDraft ? onCheckIn : undefined;

  // "Visited" on a place I have not checked in yet is only a selection until "Add".
  const [picked, setPicked] = useState(false);
  const [confirming, setConfirming] = useState<"undo" | "remove" | null>(null);
  const [note, setNote] = useState(mine?.note ?? "");
  const [date, setDate] = useState(mine?.visited_on ?? (iVisited ? "" : todayLocal()));
  useEffect(() => {
    setDate(mine?.visited_on ?? (iVisited ? "" : todayLocal()));
  }, [place.id, mine?.visited_on, iVisited]);
  useEffect(() => {
    setNote(mine?.note ?? "");
  }, [place.id, mine?.note]);
  useEffect(() => {
    if (iVisited) setPicked(false);
  }, [iVisited]);

  // Edits to a saved check-in wait for "Save".
  const dirty = iVisited && (date !== (mine?.visited_on ?? "") || note !== (mine?.note ?? ""));
  const adding = !iVisited && (isDraft || picked);

  const toggleVisited = () => {
    if (!iVisited) {
      setPicked((value) => !value);
      return;
    }
    setConfirming("undo");
  };
  // Undoing a check-in clears its date and note too.
  const undo = () => {
    setConfirming(null);
    const patch: VisitPatch = { visited: false, visited_on: null, note: null };
    if (checkIn) checkIn(patch);
    else onSetVisit(patch);
  };
  // A Blue Bottle store belongs to the fixed list, so it can be added as an empty bottle.
  const canAdd = picked || (isDraft && place.brand === "blue_bottle");
  const add = () => {
    const patch: VisitPatch = picked ? { visited: true, visited_on: date || todayLocal(), note: note || null } : { visited: false };
    if (checkIn) {
      checkIn(patch);
      return;
    }
    onSetVisit(patch);
    onClose();
  };
  const save = () => onSetVisit({ visited: true, visited_on: date || null, note: note || null });
  const discard = () => {
    setDate(mine?.visited_on ?? "");
    setNote(mine?.note ?? "");
  };

  const mapsQuery = place.address ? `${place.name} ${place.address}` : `${place.lat},${place.lng}`;
  const subtitle = place.kind === "city" ? place.country : place.address;

  return (
    // The outer box is never clipped, so the tape shows whole; scrolling and rounded corners live on the inner card.
    <div className="place-card-enter pointer-events-auto relative mx-auto w-full max-w-lg sm:mb-4">
    <section
      aria-label={place.name}
      className="max-h-[calc(100dvh-10rem)] w-full overflow-y-auto rounded-t-3xl border-2 border-b-0 border-dashed border-border bg-card p-5 pb-6 shadow-soft sm:rounded-3xl sm:border-b-2"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        {place.kind === "cafe" ? (
          <span className="relative mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary">
            <img
              src={cafeIcon(place.brand === "blue_bottle" ? "blue_bottle" : "other", status).url}
              alt=""
              style={{ width: CARD_ICON_HEIGHT_PX, height: CARD_ICON_HEIGHT_PX }}
            />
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
          aria-label={t("close")}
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
          const isMe = member?.user_id === userId;
          const visited = isMe ? iVisited || picked : (visit?.visited ?? false);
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
                    ? place.kind === "city" && iVisited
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
              onClick={toggleVisited}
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

      {(iVisited || picked || place.kind === "city" || isDraft) && (
        <div className="mt-4 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
          <label className="block text-xs font-semibold text-muted-foreground">
            {t("date")}
            <input
              type="date"
              value={date}
              disabled={checkInPending}
              onChange={(e) => setDate(e.target.value)}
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
              {visit.visited_on && <span className="text-muted-foreground"> · {t("partnerFirstVisited", { date: formatVisitDate(visit.visited_on, lang) })}</span>}
              {visit.note && <span> · {visit.note}</span>}
            </p>
          );
        })}

      {(adding || dirty) && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" disabled={checkInPending} onClick={adding ? onClose : discard} className="rounded-full">
            {t("cancel")}
          </Button>
          <Button type="button" disabled={checkInPending || (adding && !canAdd)} onClick={adding ? add : save} className="rounded-full">
            {checkInPending ? t("saving") : t(adding ? "add" : "save")}
          </Button>
        </div>
      )}

      {onRemove && !isDraft && (
        <Button variant="plain" size="plain"
          type="button"
          onClick={() => setConfirming("remove")}
          className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" /> {t(needsVerification(place.confidence) ? "hideClosedStore" : place.brand === "blue_bottle" ? "hideStore" : "remove")}
        </Button>
      )}
    </section>
    <span className="washi" aria-hidden />
    <ConfirmDialog
      open={confirming === "undo"}
      title={t("undoVisitConfirm")}
      description={t("undoVisitHint")}
      confirmLabel={t("undoVisitYes")}
      cancelLabel={t("undoVisitKeep")}
      onConfirm={undo}
      onCancel={() => setConfirming(null)}
    />
    <ConfirmDialog
      open={confirming === "remove"}
      title={t(place.brand === "blue_bottle" ? "hideStoreConfirm" : "removeConfirm")}
      confirmLabel={t(place.brand === "blue_bottle" ? "hideStore" : "remove")}
      cancelLabel={t("cancel")}
      onConfirm={() => { setConfirming(null); onRemove?.(); }}
      onCancel={() => setConfirming(null)}
    />
    </div>
  );
}
