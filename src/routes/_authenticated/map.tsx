import { Button } from "@/components/ui/button";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AddCafeDialog, AddCityDialog } from "@/components/AddPlaceDialogs";
import { Onboarding } from "@/components/Onboarding";
import { CountryCard, PlaceCard, todayLocal } from "@/components/PlaceCard";
import { StatsPanel } from "@/components/StatsPanel";
import type { MapFocus, MapPlace } from "@/components/WorldMap";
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
  type VisitPatch,
} from "@/lib/map-data";
import { countStatuses, countryStatus, placeStatus, type Status } from "@/lib/status";
import { catalogPlaces, catalogVisits, type DisplayPlace } from "@/lib/brand-stores";
import { findDuplicateCity, localizedCityName, localizedCountryName, type CityCandidate, type CountrySelection } from "@/lib/city-selection";
import { cityResultCandidate, reverseCity } from "@/lib/city-search";

const WorldMap = lazy(() => import("@/components/WorldMap"));

type Layer = "coffee" | "travel";
const LIFT_STORAGE_KEY = "our-map-lift-countries";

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
  const { t, lang } = useI18n();
  const layer: Layer = Route.useSearch().layer ?? "coffee";
  const navigate = Route.useNavigate();
  const { data } = useQuery(mapDataQuery(map.id));
  const { data: stores } = useSuspenseQuery(brandStoresQuery());
  useMapRealtime(map.id, userId);
  const setVisit = useSetVisit(map.id, userId);
  const addPlace = useAddPlace(map.id);
  const archivePlace = useArchivePlace(map.id);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DisplayPlace | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<CountrySelection | null>(null);
  const [checkInPending, setCheckInPending] = useState(false);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [liftCountries, setLiftCountries] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [cafeCoords, setCafeCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [supplementOpen, setSupplementOpen] = useState(false);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const reverseRequestRef = useRef(0);
  const selectionHistoryRef = useRef(false);
  const displayPlaces = useMemo(() => catalogPlaces(stores, data ?? { places: [], visits: [] }, map.id), [stores, data, map.id]);
  const displayVisits = useMemo(() => data ? catalogVisits(data) : [], [data]);

  useEffect(() => {
    const cancelOnBack = () => {
      if (!selectionHistoryRef.current) return;
      selectionHistoryRef.current = false;
      reverseAbortRef.current?.abort();
      setSelectedId(null);
      setDraft(null);
      setSelectedCountry(null);
    };
    window.addEventListener("popstate", cancelOnBack);
    return () => window.removeEventListener("popstate", cancelOnBack);
  }, []);

  useEffect(() => {
    if ((selectedId || selectedCountry) && !selectionHistoryRef.current) {
      window.history.pushState({ ...window.history.state, mapSelection: true }, "", window.location.href);
      selectionHistoryRef.current = true;
    } else if (!selectedId && !selectedCountry && selectionHistoryRef.current) {
      selectionHistoryRef.current = false;
      window.history.back();
    }
  }, [selectedId, selectedCountry]);

  useEffect(() => {
    if (window.localStorage.getItem(LIFT_STORAGE_KEY) === "true") setLiftCountries(true);
    return () => reverseAbortRef.current?.abort();
  }, []);

  const changeLiftCountries = (enabled: boolean) => {
    setLiftCountries(enabled);
    window.localStorage.setItem(LIFT_STORAGE_KEY, String(enabled));
  };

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
      name: p.kind === "city" ? localizedCityName(p, lang) : p.name,
      lat: p.lat,
      lng: p.lng,
      countryCode: p.country_code,
      brand: p.brand === "blue_bottle" ? "blue_bottle" : "other",
      status: placeStatus(
        first ? visited.has(`${p.id}:${first.user_id}`) : false,
        second ? visited.has(`${p.id}:${second.user_id}`) : false,
      ),
    }));
  }, [displayPlaces, displayVisits, first, second, lang]);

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

  const selected = draft?.id === selectedId ? draft : displayPlaces.find((p) => p.id === selectedId);
  const selectedForDisplay = useMemo(() => selected ? {
    ...selected,
    name: selected.kind === "city" ? localizedCityName(selected, lang) : selected.name,
    country: selected.kind === "city" ? localizedCountryName(selected, lang) : selected.country,
  } : null, [selected, lang]);
  const selectedCity = useMemo<MapPlace | null>(() => {
    if (!selectedForDisplay || selectedForDisplay.kind !== "city") return null;
    return places.find((p) => p.id === selectedForDisplay.id) ?? {
      id: selectedForDisplay.id,
      kind: "city",
      name: selectedForDisplay.name,
      lat: selectedForDisplay.lat,
      lng: selectedForDisplay.lng,
      countryCode: selectedForDisplay.country_code,
      brand: "other",
      status: "none",
    };
  }, [selectedForDisplay, places]);

  // A place on the other layer, or one the partner just removed, closes its card.
  useEffect(() => {
    if (!selectedId || !data || draft?.id === selectedId) return;
    const place = displayPlaces.find((p) => p.id === selectedId);
    if (!place || (place.kind === "city") !== (layer === "travel")) setSelectedId(null);
  }, [selectedId, data, displayPlaces, layer, draft]);

  const cityIds = useMemo(
    () => new Set(displayPlaces.flatMap((p) => (p.kind === "city" && p.external_id ? [p.external_id] : []))),
    [displayPlaces],
  );

  const selectPlace = useCallback((id: string | null) => {
    reverseAbortRef.current?.abort();
    setSelectedId(id);
    setSelectedCountry(null);
    if (!id) setDraft(null);
  }, []);

  const selectCountry = useCallback((country: CountrySelection | null) => {
    setSelectedCountry(country);
    if (country) {
      reverseAbortRef.current?.abort();
      setSelectedId(null);
      setDraft(null);
    }
  }, []);

  const chooseCity = useCallback((candidate: CityCandidate) => {
    reverseAbortRef.current?.abort();
    setSelectedCountry(null);
    setPlacing(false);
    const existing = findDuplicateCity(displayPlaces.filter((p) => p.kind === "city"), candidate);
    if (existing) {
      setDraft(null);
      setSelectedId(existing.id);
      return;
    }
    const id = `draft:${Date.now()}`;
    setDraft({
      ...candidate,
      id,
      map_id: map.id,
      name: candidate.name_en ?? candidate.name_zh ?? candidate.name,
      name_zh: candidate.name_zh ?? null,
      name_en: candidate.name_en ?? null,
      country: candidate.country ?? null,
      country_zh: candidate.country_zh ?? null,
      country_en: candidate.country_en ?? null,
      country_code: candidate.country_code ?? null,
      address: null,
      brand: "other",
      external_id: candidate.external_id ?? null,
      brand_store_id: null,
      archived: false,
      created_by: userId,
      created_at: "",
      names_complete: false,
      confidence: null,
      coord_quality: null,
    });
    setSelectedId(id);
  }, [displayPlaces, map.id, userId]);

  const onBlankLand = useCallback(async (coordinates: { lat: number; lng: number }) => {
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;
    const request = ++reverseRequestRef.current;
    const toastId = toast.loading(t("findingCity"));
    try {
      const city = await reverseCity(coordinates, lang, controller.signal);
      if (request !== reverseRequestRef.current || controller.signal.aborted) return;
      if (!city) toast.error(t("noNearbyCity"));
      else chooseCity(cityResultCandidate(city));
    } catch {
      if (!controller.signal.aborted && request === reverseRequestRef.current) toast.error(t("noNearbyCity"));
    } finally {
      toast.dismiss(toastId);
    }
  }, [chooseCity, lang, t]);

  const onPlace = useCallback((coords: { lat: number; lng: number }) => {
    setPlacing(false);
    setSelectedId(null);
    setSelectedCountry(null);
    setDraft(null);
    setCafeCoords(coords);
  }, []);

  function add(place: NewPlace) {
    if (place.kind === "city" && findDuplicateCity(displayPlaces.filter((p) => p.kind === "city"), place)) {
      setCityOpen(false);
      chooseCity(place as CityCandidate);
      return;
    }
    addPlace.mutate(place, {
      onSuccess: (created) => {
        setCityOpen(false);
        setCafeCoords(null);
        setSupplementOpen(false);
        setSelectedCountry(null);
        setSelectedId(created.id);
      },
      onError: () => toast.error(t("errGeneric")),
    });
  }

  async function checkInSelectedCity(patch: VisitPatch) {
    if (!selected || selected.kind !== "city" || checkInPending) return;
    setCheckInPending(true);
    try {
      const mine = displayVisits.find((v) => v.place_id === selected.id && v.user_id === userId);
      const visited = mine?.visited ?? false;
      let placeId = selected.id;
      if (selected.id.startsWith("draft:")) {
        const duplicate = findDuplicateCity(displayPlaces.filter((p) => p.kind === "city"), selected);
        if (duplicate) {
          placeId = duplicate.id;
        } else {
          const created = await addPlace.mutateAsync({
            kind: "city",
            name: selected.name_en ?? selected.name_zh ?? selected.name,
            name_en: selected.name_en,
            name_zh: selected.name_zh,
            country: selected.country_en ?? selected.country_zh ?? selected.country,
            country_en: selected.country_en,
            country_zh: selected.country_zh,
            country_code: selected.country_code,
            lat: selected.lat,
            lng: selected.lng,
            external_id: selected.external_id,
          });
          placeId = created.id;
          setDraft(null);
          setSelectedId(created.id);
        }
      }
      await setVisit.mutateAsync({ placeId, patch: visited
        ? { visited: false }
        : { visited_on: mine?.visited_on ?? todayLocal(), ...patch } });
      setFocus({ lat: selected.lat, lng: selected.lng, key: Date.now() });
      setSelectedId(null);
      setDraft(null);
      setSelectedCountry(null);
    } catch {
      toast.error(t("errGeneric"));
    } finally {
      setCheckInPending(false);
    }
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
          selectedCity={selectedCity}
          selectedCountryCode={selectedCountry?.code ?? null}
          liftCountries={liftCountries}
          focus={focus}
          onSelect={selectPlace}
          onCountrySelect={selectCountry}
          onCityPick={chooseCity}
          onBlankLand={(coordinates) => void onBlankLand(coordinates)}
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
                reverseAbortRef.current?.abort();
                setPlacing(false);
                setSelectedId(null);
                setDraft(null);
                setSelectedCountry(null);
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
            liftCountries={liftCountries}
            onLiftCountriesChange={changeLiftCountries}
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
        {!selected && !selectedCountry && (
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
        {selectedForDisplay && data && (
          <PlaceCard
            key={selectedForDisplay.id}
            place={selectedForDisplay}
            visits={displayVisits}
            members={members}
            userId={userId}
            onSetVisit={(patch) =>
              setVisit.mutate(
                { placeId: selectedForDisplay.id, patch },
                { onError: () => toast.error(t("errGeneric")) },
              )
            }
            onCheckIn={(patch) => void checkInSelectedCity(patch)}
            checkInPending={checkInPending}
            onRemove={() => {
              archivePlace.mutate(selectedForDisplay.id, { onError: () => toast.error(t("errGeneric")) });
              setSelectedId(null);
            }}
            onClose={() => selectPlace(null)}
          />
        )}
        {selectedCountry && <CountryCard code={selectedCountry.code} onClose={() => setSelectedCountry(null)} />}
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
