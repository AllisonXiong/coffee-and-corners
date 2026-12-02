import { Button } from "@/components/ui/button";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AddCafeDialog } from "@/components/AddPlaceDialogs";
import { PlacesSearchDialog } from "@/components/PlacesSearchDialog";
import { Onboarding } from "@/components/Onboarding";
import { PlaceCard, todayLocal } from "@/components/PlaceCard";
import { RegionPanel } from "@/components/RegionPanel";
import { StatsPanel } from "@/components/StatsPanel";
import { MapBrandHeader } from "@/components/MapBrandHeader";
import type { MapFocus, MapPlace } from "@/components/WorldMap";
import { useI18n } from "@/lib/i18n";
import { APP_DESCRIPTION, APP_NAME, APP_TAGLINE } from "@/lib/brand";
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
import { catalogPlaces, catalogVisits, nearbyBlueBottle, type DisplayPlace } from "@/lib/brand-stores";
import { findDuplicateCity, localizedCityName, localizedCountryName, type CityCandidate } from "@/lib/city-selection";
import type { RegionCity, RegionFeature } from "@/lib/admin-regions";
import { DEMO_PARAM, withDemoData } from "@/lib/demo-data";
import { cityResultCandidate, reverseCity } from "@/lib/city-search";
import { placesErrorKey, usePlacesApi } from "@/lib/places-client";
import { biasCafeSearch, countryFromAddress, isBlueBottleName, placeTypeAllowed, type GooglePlace } from "@/lib/places-contract";
import { countryCodeAt } from "@/lib/country-boundaries";

const WorldMap = lazy(() => import("@/components/WorldMap"));

type Layer = "coffee" | "travel";
const LIFT_STORAGE_KEY = "our-map-lift-countries";

export const Route = createFileRoute("/_authenticated/map")({
  // Coffee is the default layer and stays out of the URL.
  // ?demo=states lays sample check-ins over the map in memory, for looking at the colors.
  validateSearch: (search: Record<string, unknown>): { layer?: Layer; demo?: typeof DEMO_PARAM } => ({
    ...(search["layer"] === "travel" ? { layer: "travel" as const } : {}),
    ...(search["demo"] === DEMO_PARAM ? { demo: DEMO_PARAM } : {}),
  }),
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(membershipQuery(context.userId)),
      context.queryClient.ensureQueryData(brandStoresQuery())]);
  },
  head: () => ({
    meta: [
      { title: `${APP_NAME} — ${APP_TAGLINE}` },
      { name: "description", content: APP_DESCRIPTION },
      { property: "og:title", content: `${APP_NAME} — ${APP_TAGLINE}` },
      { property: "og:description", content: APP_DESCRIPTION },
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

function SharedMap({ map, members: savedMembers, userId }: { map: MapRow; members: Member[]; userId: string }) {
  const { t, lang } = useI18n();
  const search = Route.useSearch();
  const layer: Layer = search.layer ?? "coffee";
  const demo = search.demo === DEMO_PARAM;
  const navigate = Route.useNavigate();
  const { data: savedData } = useQuery(mapDataQuery(map.id));
  const { data: stores } = useSuspenseQuery(brandStoresQuery());
  useMapRealtime(map.id, userId);
  const setVisit = useSetVisit(map.id, userId);
  const addPlace = useAddPlace(map.id);
  const archivePlace = useArchivePlace(map.id);
  const placesApi = usePlacesApi(userId);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DisplayPlace | null>(null);
  // Google's types for the draft picked from search, checked once more before "Add" writes anything.
  const draftTypesRef = useRef<{ id: string; types: string[] } | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<RegionFeature | null>(null);
  const [regionCityList, setRegionCityList] = useState<{ regionId: number; cities: RegionCity[] } | null>(null);
  const onRegionCities = useCallback((regionId: number, cities: RegionCity[]) => setRegionCityList({ regionId, cities }), []);
  const [checkInPending, setCheckInPending] = useState(false);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [liftCountries, setLiftCountries] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [cafeSearchOpen, setCafeSearchOpen] = useState(false);
  const [mapCenter, setMapCenter] = useState({ lat: 37, lng: -95, zoom: 3.5 });
  const [placing, setPlacing] = useState(false);
  const [cafeCoords, setCafeCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [supplementOpen, setSupplementOpen] = useState(false);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const reverseRequestRef = useRef(0);
  const selectionHistoryRef = useRef(false);
  // Demo mode only changes what is shown: the saved data and members are never touched.
  const { data, members } = useMemo(() => demo && savedData
    ? withDemoData(savedData, stores, savedMembers, map.id) : { data: savedData, members: savedMembers },
  [demo, savedData, stores, savedMembers, map.id]);
  const demoBlocked = () => {
    if (demo) toast.info(t("demoReadOnly"));
    return demo;
  };
  const displayPlaces = useMemo(() => catalogPlaces(stores, data ?? { places: [], visits: [] }, map.id), [stores, data, map.id]);
  const displayVisits = useMemo(() => data ? catalogVisits(data) : [], [data]);

  useEffect(() => {
    const cancelOnBack = () => {
      if (!selectionHistoryRef.current) return;
      selectionHistoryRef.current = false;
      reverseAbortRef.current?.abort();
      setSelectedId(null);
      setDraft(null);
      setSelectedRegion(null);
    };
    window.addEventListener("popstate", cancelOnBack);
    return () => window.removeEventListener("popstate", cancelOnBack);
  }, []);

  useEffect(() => {
    if ((selectedId || selectedRegion) && !selectionHistoryRef.current) {
      window.history.pushState({ ...window.history.state, mapSelection: true }, "", window.location.href);
      selectionHistoryRef.current = true;
    } else if (!selectedId && !selectedRegion && selectionHistoryRef.current) {
      selectionHistoryRef.current = false;
      window.history.back();
    }
  }, [selectedId, selectedRegion]);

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
      // Every café on this map that is not archived, Blue Bottle included.
      cafeVisits: countStatuses(cafes.map((p) => p.status)),
      otherCafes: cafes.filter((p) => p.brand === "other").length,
      cities: countStatuses(cities.map((p) => p.status)),
      countries: [...byCountry.values()].filter((s) => countryStatus(s) !== "none").length,
    };
  }, [places]);

  // A city nobody has checked in to leaves no circle on the map.
  const shownPlaces = useMemo(() => places.filter((p) => p.kind !== "city" || p.status !== "none"), [places]);
  // A café picked but not saved yet shows as a temporary preview marker.
  const mapPlaces = useMemo<MapPlace[]>(() => draft && draft.kind !== "city" && draft.id === selectedId
    ? [...shownPlaces, { id: draft.id, kind: "cafe", name: draft.name, lat: draft.lat, lng: draft.lng, countryCode: draft.country_code,
      brand: draft.brand === "blue_bottle" ? "blue_bottle" : "other", status: "none" }]
    : shownPlaces, [shownPlaces, draft, selectedId]);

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

  const selectPlace = useCallback((id: string | null) => {
    reverseAbortRef.current?.abort();
    setSelectedId(id);
    setSelectedRegion(null);
    if (!id) setDraft(null);
  }, []);

  const selectRegion = useCallback((region: RegionFeature | null) => {
    setSelectedRegion(region);
    if (region) {
      reverseAbortRef.current?.abort();
      setSelectedId(null);
      setDraft(null);
    }
  }, []);

  // Picking a city never saves it: it opens a draft card, and only "I've been" writes anything.
  const chooseCity = useCallback((candidate: CityCandidate, google?: GooglePlace) => {
    reverseAbortRef.current?.abort();
    setSelectedRegion(null);
    setPlacing(false);
    const cities = displayPlaces.filter((p) => p.kind === "city");
    const existing = (google ? cities.find((p) => p.google_place_id === google.place_id) : undefined)
      ?? findDuplicateCity(cities, candidate);
    if (existing) {
      setDraft(null);
      setSelectedId(existing.id);
      setFocus({ lat: existing.lat, lng: existing.lng, key: Date.now() });
      toast.info(t("alreadyOnMap"));
      return;
    }
    const id = `draft:${Date.now()}`;
    draftTypesRef.current = google ? { id, types: google.types } : null;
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
      address: google?.address ?? null,
      brand: "other",
      external_id: candidate.external_id ?? google?.place_id ?? null,
      google_place_id: google?.place_id ?? null,
      maps_url: google?.maps_url ?? null,
      brand_store_id: null,
      archived: false,
      created_by: userId,
      created_at: "",
      names_complete: false,
      confidence: null,
      coord_quality: null,
    });
    setSelectedId(id);
    setFocus({ lat: candidate.lat, lng: candidate.lng, key: Date.now() });
  }, [displayPlaces, map.id, userId, t]);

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
    setSelectedRegion(null);
    setDraft(null);
    setCafeCoords(coords);
  }, []);

  // The place-on-map and "add a Blue Bottle store" forms open the draft card too: only "Add" saves.
  function add(place: NewPlace) {
    setCityOpen(false);
    setCafeCoords(null);
    setSupplementOpen(false);
    if (place.kind === "city") chooseCity(place as CityCandidate);
    else openCafeDraft(place);
  }

  // Undoing the last check-in on an ordinary café takes it off the map; Blue Bottle stores stay as empty bottles.
  function setVisitOnSelected(place: DisplayPlace, patch: VisitPatch) {
    if (demoBlocked()) return;
    const lastVisit = !patch.visited && place.kind !== "city" && place.brand !== "blue_bottle"
      && !displayVisits.some((v) => v.place_id === place.id && v.user_id !== userId && v.visited);
    setVisit.mutate({ placeId: place.id, patch }, {
      onSuccess: () => {
        if (!lastVisit) return;
        archivePlace.mutate(place.id, { onError: () => toast.error(t("errGeneric")) });
        setSelectedId(null);
      },
      onError: () => toast.error(t("errGeneric")),
    });
  }

  // A place typed in by hand opens the same draft card as a search result: nothing is saved until "Add".
  async function saveManualPlace(place: NewPlace) {
    setCityOpen(false); setCafeSearchOpen(false);
    if (place.kind === "city") chooseCity(place as CityCandidate);
    else openCafeDraft(place);
  }

  function openCafeDraft(place: Omit<NewPlace, "kind">, googleTypes?: string[]) {
    reverseAbortRef.current?.abort();
    setSelectedRegion(null);
    const id = `draft:${Date.now()}`;
    // Hand-placed cafés carry no Google types and are not restricted.
    draftTypesRef.current = googleTypes ? { id, types: googleTypes } : null;
    setDraft({
      id, map_id: map.id, kind: "cafe", name: place.name, address: place.address ?? null,
      lat: place.lat, lng: place.lng, country: null, country_code: null,
      name_zh: null, name_en: null, country_zh: null, country_en: null,
      brand: place.brand ?? "other", external_id: place.external_id ?? null,
      google_place_id: place.google_place_id ?? null, maps_url: place.maps_url ?? null, brand_store_id: null,
      archived: false, created_by: userId, created_at: "", names_complete: false,
      confidence: place.confidence ?? null, coord_quality: null,
    });
    setSelectedId(id);
    setFocus({ lat: place.lat, lng: place.lng, key: Date.now() });
  }

  // Search results open a draft card with a preview marker; nothing is saved until "I've been".
  async function addGoogleCafe(result: GooglePlace) {
    const blueBottle = isBlueBottleName(result.name);
    const existing = displayPlaces.find((place) => place.google_place_id === result.place_id)
      ?? (blueBottle ? nearbyBlueBottle(displayPlaces.filter((place) => place.kind === "cafe" && place.brand === "blue_bottle"), result) : undefined);
    reverseAbortRef.current?.abort();
    setCafeSearchOpen(false);
    setSelectedRegion(null);
    if (existing) {
      setDraft(null);
      setSelectedId(existing.id);
      setFocus({ lat: existing.lat, lng: existing.lng, key: Date.now() });
      toast.info(t("alreadyOnMap"));
      return;
    }
    openCafeDraft({ name: result.name, address: result.address, lat: result.lat, lng: result.lng,
      brand: blueBottle ? "blue_bottle" : "other", external_id: result.place_id,
      google_place_id: result.place_id, maps_url: result.maps_url, confidence: blueBottle ? "user_added" : null }, result.types);
  }

  async function addGoogleCity(result: GooglePlace) {
    const country = countryFromAddress(result.address);
    setCityOpen(false);
    chooseCity({ kind: "city", name: result.name, lat: result.lat, lng: result.lng,
      country, country_code: countryCodeAt(result.lat, result.lng), external_id: result.place_id,
      name_en: lang === "en" ? result.name : null, name_zh: lang === "zh" ? result.name : null,
      country_en: lang === "en" ? country : null, country_zh: lang === "zh" ? country : null }, result);
  }

  async function checkInSelectedCity(patch: VisitPatch) {
    if (!selected || checkInPending) return;
    const isDraft = selected.id.startsWith("draft:");
    if ((selected.kind !== "city" && !isDraft) || demoBlocked()) return;
    // Second check before saving: a search result outside this page's type whitelist is never written.
    const source = draftTypesRef.current;
    if (isDraft && source?.id === selected.id) {
      const city = selected.kind === "city";
      if (!placeTypeAllowed(city ? "locality" : "cafe", { name: selected.name, types: source.types })) {
        toast.error(t(city ? "placesNoCities" : "notACafe"));
        return;
      }
    }
    setCheckInPending(true);
    try {
      if (selected.kind !== "city") {
        const created = await addPlace.mutateAsync({ kind: "cafe", name: selected.name, address: selected.address,
          lat: selected.lat, lng: selected.lng, google_place_id: selected.google_place_id, external_id: selected.external_id,
          maps_url: selected.maps_url, brand: selected.brand === "blue_bottle" ? "blue_bottle" : "other",
          confidence: selected.confidence });
        if (patch.visited) await setVisit.mutateAsync({ placeId: created.id, patch });
        setFocus({ lat: created.lat, lng: created.lng, key: Date.now() });
        setSelectedId(null);
        setDraft(null);
        return;
      }
      const mine = displayVisits.find((v) => v.place_id === selected.id && v.user_id === userId);
      const visited = mine?.visited ?? false;
      let enriched = null;
      if (!visited && !selected.names_complete) {
        try {
          enriched = await placesApi.enrich({ name: selected.name_en || selected.name_zh || selected.name,
            lat: selected.lat, lng: selected.lng, google_place_id: selected.google_place_id });
        } catch (error) { toast.error(t(placesErrorKey(error))); }
      }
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
            address: selected.address,
            google_place_id: selected.google_place_id,
            maps_url: selected.maps_url,
            ...(enriched ?? {}),
          });
          placeId = created.id;
          setDraft(null);
          setSelectedId(created.id);
        }
      } else if (enriched) {
        const updated = await addPlace.mutateAsync({ kind: "city", name: enriched.name_en,
          lat: selected.lat, lng: selected.lng, external_id: selected.external_id, ...enriched });
        placeId = updated.id;
      }
      await setVisit.mutateAsync({ placeId, patch: visited
        ? { visited: false, visited_on: null, note: null }
        : { visited_on: mine?.visited_on ?? todayLocal(), ...patch } });
      // Undoing the last check-in on a city takes the city off the map, so no grey circle stays behind.
      if (visited && !displayVisits.some((v) => v.place_id === selected.id && v.user_id !== userId && v.visited)) {
        await archivePlace.mutateAsync(placeId);
      }
      setFocus({ lat: selected.lat, lng: selected.lng, key: Date.now() });
      setSelectedId(null);
      setDraft(null);
      setSelectedRegion(null);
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
          places={mapPlaces}
          firstLetter={firstLetter}
          secondLetter={secondLetter}
          placing={placing}
          selectedId={selectedId}
          selectedCity={selectedCity}
          selectedRegionId={selectedRegion?.id ?? null}
          liftCountries={liftCountries}
          focus={focus}
          onSelect={selectPlace}
          onRegionSelect={selectRegion}
          onRegionCities={onRegionCities}
          onBlankLand={(coordinates) => void onBlankLand(coordinates)}
          onCityLabel={chooseCity}
          onPlace={onPlace}
          onCenterChange={setMapCenter}
        />
      </Suspense>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-2 p-3 sm:p-4">
        <MapBrandHeader />
        <div
          role="tablist"
          className="pointer-events-auto relative z-10 grid grid-cols-2 gap-1 rounded-full border-2 border-dashed border-border bg-card/95 p-1 font-display text-base font-medium shadow-soft"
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
                setSelectedRegion(null);
                void navigate({ to: ".", replace: true,
                  search: { ...(l === "travel" ? { layer: l } : {}), ...(demo ? { demo: DEMO_PARAM } : {}) } });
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
            members={savedMembers}
            userId={userId}
            blueBottle={stats.blueBottle}
            cafeVisits={stats.cafeVisits}
            otherCafes={stats.otherCafes}
            cities={stats.cities}
            countries={stats.countries}
            onSupplement={() => { setSelectedId(null); setSupplementOpen(true); }}
            liftCountries={liftCountries}
            onLiftCountriesChange={changeLiftCountries}
          />
        </div>
        {demo && (
          <p role="status" data-testid="demo-badge"
            className="pointer-events-auto rounded-full border-2 border-dashed border-destructive bg-card px-4 py-1.5 text-sm font-semibold text-destructive shadow-soft select-none lg:absolute lg:top-4 lg:left-20">
            🧪 {t("demoMode")} <span className="font-normal text-muted-foreground">· {t("demoHint")}</span>
          </p>
        )}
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

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-end">
        {!selected && !selectedRegion && (
          <Button variant="plain" size="plain"
            type="button"
            onClick={() => {
              if (layer === "travel") setCityOpen(true);
              else setCafeSearchOpen(true);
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
            onSetVisit={(patch) => setVisitOnSelected(selectedForDisplay, patch)}
            onCheckIn={(patch) => void checkInSelectedCity(patch)}
            checkInPending={checkInPending}
            onRemove={() => {
              if (demoBlocked()) return;
              archivePlace.mutate(selectedForDisplay.id, { onError: () => toast.error(t("errGeneric")) });
              setSelectedId(null);
            }}
            onClose={() => selectPlace(null)}
          />
        )}
        {selectedRegion && !selectedForDisplay && layer === "travel" && (
          <RegionPanel key={selectedRegion.id} region={selectedRegion} cities={regionCityList?.regionId === selectedRegion.id ? regionCityList.cities : null} userId={userId}
            busy={addPlace.isPending} onPick={chooseCity}
            onSearchPick={(place) => void addGoogleCity(place)}
            onClose={() => setSelectedRegion(null)} />
        )}
      </div>

      <PlacesSearchDialog open={cityOpen || cafeSearchOpen} type={cityOpen ? "locality" : "cafe"}
        userId={userId} center={{ lat: mapCenter.lat, lng: mapCenter.lng }}
        bias={cityOpen || biasCafeSearch(countryCodeAt(mapCenter.lat, mapCenter.lng), mapCenter.zoom)}
        onOpenChange={(open) => { if (!open) { setCityOpen(false); setCafeSearchOpen(false); } }}
        onSelect={cityOpen ? addGoogleCity : addGoogleCafe} onManual={saveManualPlace} />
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
