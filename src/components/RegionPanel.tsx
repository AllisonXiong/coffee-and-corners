import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inRegion, loadAdminRegions, regionBounds, regionCountryName, regionName, type RegionCity, type RegionFeature } from "@/lib/admin-regions";
import { localizedCityName, type CityCandidate } from "@/lib/city-selection";
import { useI18n } from "@/lib/i18n";
import { placesErrorKey, usePlacesApi } from "@/lib/places-client";
import { placesCacheKey, PLACES_DEBOUNCE_MS, PLACES_MIN_QUERY_LENGTH, type GooglePlace, type PlacesQuery } from "@/lib/places-contract";

/** Bottom panel for a selected province / state: its cities from the map itself, and a search limited to it. */
export function RegionPanel({ region, cities, userId, busy, onPick, onSearchPick, onClose }: {
  region: RegionFeature;
  /** null while the map is still moving to the region. */
  cities: RegionCity[] | null;
  userId: string;
  busy: boolean;
  onPick: (city: CityCandidate) => void;
  onSearchPick: (place: GooglePlace) => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const api = usePlacesApi(userId);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), PLACES_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const name = regionName(region.properties, lang);
  const country = regionCountryName(region.properties, lang);
  const [west, south, east, north] = regionBounds(region);
  const input: PlacesQuery = { query, type: "locality", lang: lang === "zh" ? "zh-CN" : "en", bounds: { south, west, north, east } };
  const searching = query.length >= PLACES_MIN_QUERY_LENGTH;
  const results = useQuery({
    queryKey: ["region-search", region.id, ...placesCacheKey(userId, input)],
    queryFn: async () => {
      const [places, index] = await Promise.all([api.search(input), loadAdminRegions()]);
      return places.filter((place) => inRegion(index, region, place.lat, place.lng));
    },
    enabled: searching, retry: false, staleTime: Infinity, gcTime: Infinity, networkMode: "always",
  });
  const row = "flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-secondary disabled:cursor-default disabled:opacity-60";

  return (
    <section aria-label={name} data-testid="region-panel"
      className="place-card-enter pointer-events-auto relative mx-auto flex max-h-[min(46dvh,26rem)] w-full max-w-lg cursor-default flex-col rounded-t-3xl border-2 border-b-0 border-dashed border-border bg-card p-5 pb-4 shadow-soft select-none sm:mb-4 sm:rounded-3xl sm:border-b-2">
      <span className="washi" aria-hidden />
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          {country && <p className="truncate text-xs font-semibold tracking-wide text-muted-foreground uppercase">{country}</p>}
          <h2 className="truncate font-display text-2xl font-semibold">{name}</h2>
        </div>
        <Button variant="plain" size="plain" type="button" onClick={onClose} aria-label={t("close")} title={t("close")}
          className="shrink-0 cursor-pointer rounded-full border-2 border-border bg-secondary p-2 text-foreground hover:bg-accent">
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" value={text} onChange={(event) => setText(event.target.value)} maxLength={120}
          placeholder={t("regionSearchPlaceholder", { name })} aria-label={t("regionSearchPlaceholder", { name })}
          className="cursor-text rounded-full pl-9 select-text" />
      </div>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
        {searching ? (
          results.isPending ? <p role="status" className="px-3 py-2 text-sm text-muted-foreground">{t("searching")}</p>
          : results.isError ? <p role="alert" className="px-3 py-2 text-sm text-destructive">{t(placesErrorKey(results.error))}</p>
          : results.data.length === 0 ? <p className="px-3 py-2 text-sm text-muted-foreground">{t("placesNoResults")}</p>
          : <ul>{results.data.map((place) => (
              <li key={place.place_id}>
                <Button variant="plain" size="plain" type="button" className={row} disabled={busy} onClick={() => onSearchPick(place)}>
                  <span className="min-w-0"><span className="block truncate font-semibold">{place.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{place.address}</span></span>
                </Button>
              </li>))}</ul>
        ) : (
          <>
            <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("regionCities")}</p>
            {cities === null ? <p role="status" className="px-3 py-2 text-sm text-muted-foreground">{t("regionCitiesLoading")}</p>
            : cities.length === 0 ? <p className="px-3 py-2 text-sm text-muted-foreground">{t("regionCitiesEmpty")}</p>
            : <ul data-testid="region-cities">{cities.map((city) => (
                <li key={city.key}>
                  <Button variant="plain" size="plain" type="button" className={row} disabled={busy} onClick={() => onPick(city.candidate)}>
                    <span className="truncate font-semibold">{localizedCityName(city.candidate, lang)}</span>
                  </Button>
                </li>))}</ul>}
          </>
        )}
      </div>
    </section>
  );
}
