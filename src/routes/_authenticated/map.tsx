import { Button } from "@/components/ui/button";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { AddCafeDialog, AddCityDialog } from "@/components/AddPlaceDialogs";
import { Onboarding } from "@/components/Onboarding";
import { PlaceCard } from "@/components/PlaceCard";
import { StatsPanel } from "@/components/StatsPanel";
import type { MapPlace } from "@/components/WorldMap";
import { useI18n } from "@/lib/i18n";
import {
  mapDataQuery,
  brandStoresQuery,
  membershipQuery,
  useAddPlace,
  useArchivePlace,
  useMapRealtime,
  useSetVisit,
  type MapRow,
  type Member,
  type NewPlace,
} from "@/lib/map-data";
import { countStatuses, countryStatus, placeStatus, type Status } from "@/lib/status";
import { catalogPlaces, catalogVisits } from "@/lib/brand-stores";

const WorldMap = lazy(() => import("@/components/WorldMap"));

type Layer = "coffee" | "travel";

export const Route = createFileRoute("/_authenticated/map")({
  // Coffee is the default layer and stays out of the URL.
  validateSearch: (search: Record<string, unknown>): { layer?: Layer } =>
    search["layer"] === "travel" ? { layer: "travel" } : {},
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(membershipQuery(context.userId)),
      context.queryClient.ensureQueryData(brandStoresQuery())]);
  },
  head: () => ({
    meta: [
      { title: "Our Map — everywhere we've been" },
      { name: "description", content: "A shared map for two: the cafés and cities each of you has been to." },
      { property: "og:title", content: "Our Map — everywhere we've been" },
      { property: "og:description", content: "A shared map for two: the cafés and cities each of you has been to." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MapPage,
  errorComponent: MapError,
  notFoundComponent: MapNotFound,
});

function MapError(props: Partial<ErrorComponentProps>) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <main className="paper-dots flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4">
      <h1 className="font-display text-2xl font-semibold">{t("loadFailed")}</h1>
      <Button variant="plain" size="plain"
        type="button"
        className="rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground"
        onClick={() => {
          void router.invalidate();
          props.reset?.();
        }}
      >
        {t("retry")}
      </Button>
    </main>
  );
}

function MapNotFound() {
  return <MapError />;
}

function MapPage() {
  const { userId } = Route.useRouteContext();
  const { data } = useSuspenseQuery(membershipQuery(userId));
  if (!data.map) return <Onboarding userId={userId} />;
  return <SharedMap map={data.map} members={data.members} userId={userId} />;
}

function SharedMap({ map, members, userId }: { map: MapRow; members: Member[]; userId: string }) {
  const { t } = useI18n();
  const layer: Layer = Route.useSearch().layer ?? "coffee";
  const navigate = Route.useNavigate();
  const { data } = useQuery(mapDataQuery(map.id));
  const { data: stores } = useSuspenseQuery(brandStoresQuery());
  useMapRealtime(map.id, userId);
  const setVisit = useSetVisit(map.id, userId);
  const addPlace = useAddPlace(map.id);
  const archivePlace = useArchivePlace(map.id);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cityOpen, setCityOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [cafeCoords, setCafeCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [supplementOpen, setSupplementOpen] = useState(false);
  const displayPlaces = useMemo(() => catalogPlaces(stores, data ?? { places: [], visits: [] }, map.id), [stores, data, map.id]);
  const displayVisits = useMemo(() => data ? catalogVisits(data) : [], [data]);

  const first = members.find((m) => m.slot === 1);
  const second = members.find((m) => m.slot === 2);
  const firstLetter = first?.letter ?? "O";
  const secondLetter = second?.letter ?? "K";

  const places = useMemo<MapPlace[]>(() => {
    const visited = new Set(
      displayVisits.filter((v) => v.visited).map((v) => `${v.place_id}:${v.user_id}`),
    );
    return displayPlaces.map((p) => ({
      id: p.id,
      kind: p.kind === "city" ? "city" : "cafe",
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      countryCode: p.country_code,
      brand: p.brand === "blue_bottle" ? "blue_bottle" : "other",
      status: placeStatus(
        first ? visited.has(`${p.id}:${first.user_id}`) : false,
        second ? visited.has(`${p.id}:${second.user_id}`) : false,
      ),
    }));
  }, [displayPlaces, displayVisits, first, second]);

  const stats = useMemo(() => {
    const cafes = places.filter((p) => p.kind === "cafe");
    const cities = places.filter((p) => p.kind === "city");
    const byCountry = new Map<string, Status[]>();
    for (const c of cities) {
      if (c.countryCode) byCountry.set(c.countryCode, [...(byCountry.get(c.countryCode) ?? []), c.status]);
    }
    return {
      blueBottle: countStatuses(cafes.filter((p) => p.brand === "blue_bottle").map((p) => p.status)),
      otherCafes: cafes.filter((p) => p.brand === "other").length,
      cities: countStatuses(cities.map((p) => p.status)),
      countries: [...byCountry.values()].filter((s) => countryStatus(s) !== "none").length,
    };
  }, [places]);

  const selected = displayPlaces.find((p) => p.id === selectedId);
  // A place on the other layer, or one the partner just removed, closes its card.
  useEffect(() => {
    if (!selectedId || !data) return;
    const place = displayPlaces.find((p) => p.id === selectedId);
    if (!place || (place.kind === "city") !== (layer === "travel")) setSelectedId(null);
  }, [selectedId, data, displayPlaces, layer]);

  const cityIds = useMemo(
    () => new Set(displayPlaces.flatMap((p) => (p.kind === "city" && p.external_id ? [p.external_id] : []))),
    [displayPlaces],
  );

  const onPlace = useCallback((coords: { lat: number; lng: number }) => {
    setPlacing(false);
    setSelectedId(null);
    setCafeCoords(coords);
  }, []);

  function add(place: NewPlace) {
    addPlace.mutate(place, {
      onSuccess: (created) => {
        setCityOpen(false);
        setCafeCoords(null);
        setSupplementOpen(false);
        setSelectedId(created.id);
      },
      onError: () => toast.error(t("errGeneric")),
    });
  }

  return (
    <main className="fixed inset-0 overflow-hidden bg-background">
      <Suspense fallback={<div className="paper-dots absolute inset-0 bg-background" />}>
        <WorldMap
          layer={layer}
          places={places}
          firstLetter={firstLetter}
          secondLetter={secondLetter}
          placing={placing}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onPlace={onPlace}
        />
      </Suspense>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-2 p-3 sm:p-4">
        <div
          role="tablist"
          className="pointer-events-auto grid grid-cols-2 gap-1 rounded-full border-2 border-dashed border-border bg-card/95 p-1 font-display text-base font-medium shadow-soft"
        >
          {(["coffee", "travel"] as const).map((l) => (
            <Button variant="plain" size="plain"
              key={l}
              type="button"
              role="tab"
              aria-selected={layer === l}
              onClick={() => {
                setPlacing(false);
                void navigate({ to: ".", search: l === "travel" ? { layer: l } : {}, replace: true });
              }}
              className={`rounded-full px-5 py-2 transition-colors ${
                layer === l ? "bg-both text-both-foreground shadow-soft" : "text-muted-foreground"
              }`}
            >
              {l === "coffee" ? "☕" : "✈️"} {t(l)}
            </Button>
          ))}
        </div>
        <div className="flex w-full justify-center lg:absolute lg:top-4 lg:right-4 lg:w-auto">
          <StatsPanel
            layer={layer}
            map={map}
            members={members}
            userId={userId}
            blueBottle={stats.blueBottle}
            otherCafes={stats.otherCafes}
            cities={stats.cities}
            countries={stats.countries}
            onSupplement={() => { setSelectedId(null); setSupplementOpen(true); }}
          />
        </div>
        {placing && (
          <p
            role="status"
            className="pointer-events-auto rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-soft"
          >
            📍 {t("placingHint")}
            <Button variant="plain" size="plain" type="button" className="ml-3 underline" onClick={() => setPlacing(false)}>
              {t("cancel")}
            </Button>
          </p>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-end">
        {!selected && (
          <Button variant="plain" size="plain"
            type="button"
            onClick={() => {
              if (layer === "travel") setCityOpen(true);
              else setPlacing(true);
            }}
            className="pointer-events-auto m-4 mb-8 inline-flex h-14 items-center gap-2 rounded-full bg-primary px-6 font-display text-lg font-medium text-primary-foreground shadow-soft transition-transform hover:scale-105 active:scale-95"
          >
            <Plus className="h-5 w-5" /> {t("add")}
          </Button>
        )}
        {selected && data && (
          <PlaceCard
            key={selected.id}
            place={selected}
            visits={displayVisits}
            members={members}
            userId={userId}
            onSetVisit={(patch) =>
              setVisit.mutate(
                { placeId: selected.id, patch },
                { onError: () => toast.error(t("errGeneric")) },
              )
            }
            onRemove={() => {
              archivePlace.mutate(selected.id, { onError: () => toast.error(t("errGeneric")) });
              setSelectedId(null);
            }}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>

      <AddCityDialog open={cityOpen} onOpenChange={setCityOpen} existingIds={cityIds} onAdd={add} />
      <AddCafeDialog
        coords={cafeCoords}
        onClose={() => setCafeCoords(null)}
        onAdd={add}
        pending={addPlace.isPending}
        supplementOpen={supplementOpen}
        onSupplementClose={() => setSupplementOpen(false)}
        error={addPlace.isError}
      />
    </main>
  );
}
