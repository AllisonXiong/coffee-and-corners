import { Button } from "@/components/ui/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Plus } from "lucide-react";
import { placesErrorKey, usePlacesApi } from "@/lib/places-client";

import { rpcErrorKey } from "@/components/Onboarding";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import type { MapRow, Member } from "@/lib/map-data";
import type { Status } from "@/lib/status";

export type Counts = Record<Status, number>;

const avatarClasses = {
  1: "bg-me text-me-foreground",
  2: "bg-partner text-partner-foreground",
} as const;

function Avatar({ member, slot }: { member: Member | undefined; slot: 1 | 2 }) {
  return (
    <span
      className={`flex h-10 w-10 items-center justify-center rounded-full border-2 border-card font-display text-lg font-semibold shadow-soft ${
        member ? avatarClasses[slot] : "border-dashed border-unvisited-border bg-unvisited text-muted-foreground"
      }`}
    >
      {member?.letter ?? "?"}
    </span>
  );
}

function StatusCounts({ counts, first, second }: { counts: Counts; first: string; second: string }) {
  return (
    <>
      <span className="rounded-full bg-me px-1.5 text-me-foreground">
        {first} {counts.first}
      </span>
      <span aria-hidden> · </span>
      <span className="rounded-full bg-partner px-1.5 text-partner-foreground">
        {second} {counts.second}
      </span>
      <span aria-hidden> · </span>
      <span className="rounded-full bg-both px-1.5 text-both-foreground">
        {first}
        {second} {counts.both}
      </span>
    </>
  );
}

export function StatsPanel({
  layer,
  map,
  members,
  userId,
  blueBottle,
  cafeVisits,
  otherCafes,
  cities,
  countries,
  onSupplement,
  liftCountries,
  onLiftCountriesChange,
  regionFill,
  onRegionFillChange,
}: {
  layer: "coffee" | "travel";
  map: MapRow;
  members: Member[];
  userId: string;
  blueBottle: Counts;
  cafeVisits: Counts;
  otherCafes: number;
  cities: Counts;
  countries: number;
  onSupplement: () => void;
  liftCountries: boolean;
  onLiftCountriesChange: (enabled: boolean) => void;
  regionFill: boolean;
  onRegionFillChange: (enabled: boolean) => void;
}) {
  const { t, lang, setLang, languageSaving, languageError } = useI18n();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const first = members.find((m) => m.slot === 1);
  const second = members.find((m) => m.slot === 2);
  const me = members.find((m) => m.user_id === userId);
  const firstLetter = first?.letter ?? "O";
  const secondLetter = second?.letter ?? "K";
  const [copied, setCopied] = useState(false);
  const [letter, setLetter] = useState("");
  const placesApi = usePlacesApi(userId);
  const backfill = useMutation({
    mutationFn: () => placesApi.backfill(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["mapdata", map.id] }),
  });

  const saveLetter = useMutation({
    mutationFn: async (next: string) => {
      const { error } = await supabase.from("map_members").update({ letter: next }).eq("user_id", userId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setLetter("");
      return queryClient.invalidateQueries({ queryKey: ["membership", userId] });
    },
  });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  const total = (c: Counts) => c.none + c.first + c.second + c.both;

  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-3xl border-2 border-dashed border-border bg-card/95 py-2 pr-2 pl-4 shadow-soft">
      <div className="min-w-0 text-xs leading-5 font-semibold" data-testid="stats">
        {layer === "coffee" ? (
          <>
            <p className="whitespace-nowrap">
              {t("blueBottle")}: <StatusCounts counts={blueBottle} first={firstLetter} second={secondLetter} />
              <span className="text-muted-foreground"> / {total(blueBottle)}</span>
              <Button variant="plain" size="plain" className="ml-1 inline-flex align-middle" aria-label={t("supplementBlueBottle")} title={t("supplementBlueBottle")} onClick={onSupplement}><Plus className="h-4 w-4" /></Button>
            </p>
            <p className="text-[10px] text-muted-foreground">{t("storeListHint")}</p>
            <p className="whitespace-nowrap" data-testid="cafe-check-ins">
              {t("cafeCheckIns")}: <StatusCounts counts={cafeVisits} first={firstLetter} second={secondLetter} />
            </p>
            <p className="text-muted-foreground">
              {t("otherCafes")} {otherCafes}
            </p>
          </>
        ) : (
          <>
            <p className="whitespace-nowrap">
              {t("cities")}: <StatusCounts counts={cities} first={firstLetter} second={secondLetter} />
            </p>
            <p className="text-muted-foreground">
              {countries} {t("countries")}
            </p>
          </>
        )}
      </div>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="plain" size="plain" type="button" aria-label={t("appName")} className="flex shrink-0 -space-x-2 rounded-full">
            <Avatar member={first} slot={1} />
            <Avatar member={second} slot={2} />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 space-y-4 rounded-3xl border-2 border-dashed p-5">
          {members.length < 2 && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground">{t("inviteCode")}</p>
              <div className="mt-1 flex items-center justify-between gap-2 rounded-2xl bg-both px-4 py-2 text-both-foreground">
                <span className="font-display text-2xl font-semibold tracking-[0.25em]" data-testid="invite-code">
                  {map.invite_code}
                </span>
                <Button variant="plain" size="plain"
                  type="button"
                  className="text-xs font-bold underline decoration-dotted underline-offset-4"
                  onClick={() => {
                    void navigator.clipboard.writeText(map.invite_code).then(() => setCopied(true));
                  }}
                >
                  {copied ? t("copied") : t("copy")}
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t("inviteHint")}</p>
            </div>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (/^[A-Z]$/.test(letter) && letter !== me?.letter) saveLetter.mutate(letter);
            }}
          >
            <label className="text-xs font-semibold text-muted-foreground">
              {t("yourLetter")}
              <input
                value={letter}
                onChange={(e) => {
                  saveLetter.reset();
                  setLetter(e.target.value.replace(/[^A-Za-z]/g, "").slice(-1).toUpperCase());
                }}
                placeholder={me?.letter ?? ""}
                className="mt-1 block h-10 w-14 rounded-xl border border-input bg-background text-center font-display text-lg text-foreground"
              />
            </label>
            <Button variant="plain" size="plain"
              type="submit"
              disabled={!letter || letter === me?.letter || saveLetter.isPending}
              className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-40"
            >
              {t("save")}
            </Button>
          </form>
          {saveLetter.error && (
            <p role="alert" className="text-xs text-destructive">
              {t(rpcErrorKey(saveLetter.error.message))}
            </p>
          )}
          <div>
            <p className="text-xs font-semibold text-muted-foreground">{t("language")}</p>
            <div className="mt-1 grid grid-cols-2 gap-1 rounded-full bg-secondary p-1 text-sm font-semibold">
              {(["en", "zh"] as const).map((l) => (
                <Button variant="plain" size="plain"
                  key={l}
                  type="button"
                  aria-pressed={lang === l}
                  disabled={languageSaving}
                  onClick={() => setLang(l)}
                  className={`rounded-full py-1.5 ${lang === l ? "bg-card shadow-soft" : "text-muted-foreground"}`}
                >
                  {l === "en" ? "English" : "中文"}
                </Button>
              ))}
            </div>
            {languageError && <p role="alert" className="mt-2 text-xs text-destructive">{t("languageSaveFailed")}</p>}
          </div>
          {layer === "travel" && (
            <Button variant="plain" size="plain" type="button" role="switch" aria-checked={regionFill}
              onClick={() => onRegionFillChange(!regionFill)}
              className="flex w-full items-center justify-between rounded-2xl bg-secondary px-3 py-2 text-sm font-semibold">
              <span>{t("regionFill")}</span>
              <span aria-hidden className={`relative h-6 w-11 rounded-full transition-colors ${regionFill ? "bg-primary" : "bg-unvisited-border"}`}>
                <span className={`absolute top-1 h-4 w-4 rounded-full bg-card shadow-soft transition-transform ${regionFill ? "translate-x-6" : "translate-x-1"}`} />
              </span>
            </Button>
          )}
          {layer === "travel" && (
            <Button variant="plain" size="plain" type="button" role="switch" aria-checked={liftCountries}
              onClick={() => onLiftCountriesChange(!liftCountries)}
              className="flex w-full items-center justify-between rounded-2xl bg-secondary px-3 py-2 text-sm font-semibold">
              <span>{t("liftCountries")}</span>
              <span aria-hidden className={`relative h-6 w-11 rounded-full transition-colors ${liftCountries ? "bg-primary" : "bg-unvisited-border"}`}>
                <span className={`absolute top-1 h-4 w-4 rounded-full bg-card shadow-soft transition-transform ${liftCountries ? "translate-x-6" : "translate-x-1"}`} />
              </span>
            </Button>
          )}
          {layer === "coffee" && <Button variant="outline" className="w-full rounded-full" onClick={onSupplement}>{t("supplementBlueBottle")}</Button>}
          <div className="space-y-2">
            <Button variant="outline" className="w-full rounded-full" disabled={backfill.isPending}
              onClick={() => backfill.mutate()}>{t(backfill.isPending ? "backfillWorking" : "completeCityNames")}</Button>
            {backfill.isPending && <progress className="h-2 w-full" aria-label={t("backfillWorking")} />}
            {backfill.data && <p role="status" className="text-xs text-muted-foreground">
              {backfill.data.total === 0 ? t("backfillNone") : t("backfillProgress", {
                success: backfill.data.success, processed: backfill.data.processed, remaining: backfill.data.remaining,
              })}
            </p>}
            {backfill.data && backfill.data.processed > backfill.data.success && <p className="text-xs text-muted-foreground">{t("backfillPartial")}</p>}
            {backfill.isError && <p role="alert" className="text-xs text-destructive">{t(placesErrorKey(backfill.error))}</p>}
          </div>
          <Button variant="plain" size="plain"
            type="button"
            onClick={() => void signOut()}
            className="text-sm font-semibold text-muted-foreground underline decoration-dotted underline-offset-4"
          >
            {t("signOut")}
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}
