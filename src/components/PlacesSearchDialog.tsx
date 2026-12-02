import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { countryCodeAt } from "@/lib/country-boundaries";
import { validStoreCoordinates } from "@/lib/brand-stores";
import { placesErrorKey, usePlacesApi } from "@/lib/places-client";
import { isBlueBottleName, placesCacheKey, PLACES_DEBOUNCE_MS, PLACES_MIN_QUERY_LENGTH, type GooglePlace, type PlacesQuery } from "@/lib/places-contract";
import type { NewPlace } from "@/lib/map-data";

export function PlacesSearchDialog({ open, onOpenChange, type, center, bias, userId, onSelect, onManual }: {
  open: boolean; onOpenChange: (open: boolean) => void; type: "cafe" | "locality";
  center: { lat: number; lng: number }; bias: boolean; userId: string;
  onSelect: (place: GooglePlace) => Promise<void>; onManual: (place: NewPlace) => Promise<void>;
}) {
  const { t, lang } = useI18n();
  const api = usePlacesApi(userId);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [country, setCountry] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const city = type === "locality";

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), PLACES_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    if (!open) {
      setText(""); setQuery(""); setManual(false); setName(""); setAddress(""); setCountry(""); setError(null);
    }
  }, [open]);

  const input: PlacesQuery = { query, type, lang: lang === "zh" ? "zh-CN" : "en", ...(bias ? center : {}) };
  const results = useQuery({
    queryKey: ["places-dialog", ...placesCacheKey(userId, input)],
    queryFn: () => api.search(input), enabled: open && !manual && query.length >= PLACES_MIN_QUERY_LENGTH,
    retry: false, staleTime: Infinity, gcTime: Infinity, networkMode: "always",
  });
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await action(); } catch (failure) { setError(failure); } finally { setBusy(false); }
  };
  const startManual = () => {
    setName(text.trim()); setLatitude(String(center.lat)); setLongitude(String(center.lng));
    setManual(true); setError(null);
  };
  const valid = name.trim().length >= 2 && latitude.trim() !== "" && longitude.trim() !== "" &&
    validStoreCoordinates(Number(latitude), Number(longitude));

  return <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto rounded-3xl border-2 border-dashed sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">{city ? "✈️" : "☕"} {t(city ? "addCity" : "addCafe")}</DialogTitle>
        <DialogDescription className="sr-only">{t(city ? "searchCity" : "searchCafe")}</DialogDescription>
      </DialogHeader>
      {manual ? <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        const coordinates = { lat: Number(latitude), lng: Number(longitude) };
        void run(() => onManual({ kind: city ? "city" : "cafe", name: name.trim(), ...coordinates,
          address: address.trim() || null, country: country.trim() || null,
          country_code: city ? countryCodeAt(coordinates.lat, coordinates.lng) : null,
          ...(city ? { [lang === "zh" ? "name_zh" : "name_en"]: name.trim(),
            [lang === "zh" ? "country_zh" : "country_en"]: country.trim() || null, names_complete: false }
            : { brand: isBlueBottleName(name) ? "blue_bottle" : "other", confidence: isBlueBottleName(name) ? "user_added" : null }),
        }));
      }}>
        <div className="space-y-1.5"><Label htmlFor="manual-place-name">{t(city ? "cityName" : "cafeName")}</Label>
          <Input id="manual-place-name" autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} disabled={busy} /></div>
        <div className="space-y-1.5"><Label htmlFor="manual-place-address">{t(city ? "countryLabel" : "address")}</Label>
          <Input id="manual-place-address" maxLength={300} value={city ? country : address} onChange={(e) => city ? setCountry(e.target.value) : setAddress(e.target.value)} disabled={busy} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5"><Label htmlFor="manual-place-lat">{t("latitude")}</Label>
            <Input id="manual-place-lat" type="number" step="any" min={-90} max={90} required value={latitude} onChange={(e) => setLatitude(e.target.value)} disabled={busy} /></div>
          <div className="space-y-1.5"><Label htmlFor="manual-place-lng">{t("longitude")}</Label>
            <Input id="manual-place-lng" type="number" step="any" min={-180} max={180} required value={longitude} onChange={(e) => setLongitude(e.target.value)} disabled={busy} /></div>
        </div>
        {error !== null && <p role="alert" className="text-sm text-destructive">{t("errGeneric")}</p>}
        <div className="flex gap-2"><Button type="button" variant="outline" className="flex-1 rounded-full" disabled={busy} onClick={() => setManual(false)}>{t("searchInstead")}</Button>
          <Button type="submit" className="flex-1 rounded-full" disabled={!valid || busy}>{t(busy ? "saving" : "save")}</Button></div>
      </form> : <>
        <Input autoFocus maxLength={200} value={text} onChange={(e) => { setText(e.target.value); setError(null); }}
          placeholder={t(city ? "searchCity" : "searchCafe")} aria-label={t(city ? "searchCity" : "searchCafe")} disabled={busy} className="h-12 rounded-2xl" />
        <div className="max-h-72 min-h-24 overflow-y-auto" aria-busy={busy}>
          {busy ? <p role="status" className="py-6 text-center text-sm text-muted-foreground">{t("saving")}</p>
            : error !== null || results.isError ? <div className="py-6 text-center">
              <p role="alert" className="text-sm text-destructive">{t(placesErrorKey(error ?? results.error))}</p>
              <Button variant="outline" className="mt-3" onClick={() => { setError(null); void results.refetch(); }}>{t("retry")}</Button>
            </div> : text.trim().length < PLACES_MIN_QUERY_LENGTH ? <p className="py-6 text-center text-sm text-muted-foreground">{t("typeToSearch")}</p>
              : results.isPending || text.trim() !== query ? <p role="status" className="py-6 text-center text-sm text-muted-foreground">{t("searching")}</p>
                : !results.data?.length ? <p className="py-6 text-center text-sm text-muted-foreground">{t(city ? "placesNoCities" : "placesNoCafes")}</p>
                  : <ul className="space-y-1">{results.data.map((place) => <li key={place.place_id}>
                    <Button variant="plain" size="plain" className="flex w-full flex-col items-start rounded-2xl px-3 py-3 text-left hover:bg-secondary" onClick={() => void run(() => onSelect(place))}>
                      <span className="block font-semibold break-words">{place.name}</span>
                      <span className="mt-1 block text-xs text-muted-foreground break-words">{place.address}</span>
                    </Button>
                  </li>)}</ul>}
        </div>
        <div className="flex items-center justify-between border-t pt-3">
          <Button variant="outline" className="rounded-full" onClick={startManual} disabled={busy}>{t("manualAdd")}</Button>
          {!!results.data?.length && <a href="https://maps.google.com" target="_blank" rel="noreferrer" className="text-sm font-semibold text-muted-foreground">{t("googleAttribution")}</a>}
        </div>
      </>}
    </DialogContent>
  </Dialog>;
}