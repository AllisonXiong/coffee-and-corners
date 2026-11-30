import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import type { NewPlace } from "@/lib/map-data";
import { validStoreCoordinates } from "@/lib/brand-stores";

type CityResult = {
  externalId: string;
  name: string;
  region: string | null;
  country: string | null;
  countryCode: string | null;
  lat: number;
  lng: number;
};

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    state?: string;
    country?: string;
    countrycode?: string;
  };
};

/** City search on Photon; only places tagged as a city or town are kept. */
async function searchCities(query: string, signal: AbortSignal): Promise<CityResult[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=15&lang=en&layer=city`;
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
  if (!response.ok) throw new Error("photon failed");
  const body = (await response.json()) as { features?: PhotonFeature[] };
  const out: CityResult[] = [];
  const seen = new Set<string>();
  for (const feature of body.features ?? []) {
    const p = feature.properties;
    const coords = feature.geometry?.coordinates;
    if (!p || !coords || !p.name || p.osm_key !== "place") continue;
    if (p.osm_value !== "city" && p.osm_value !== "town") continue;
    const externalId = `${p.osm_type ?? ""}${p.osm_id ?? ""}`;
    if (seen.has(externalId)) continue;
    seen.add(externalId);
    out.push({
      externalId,
      name: p.name,
      region: p.state ?? null,
      country: p.country ?? null,
      countryCode: p.countrycode?.toUpperCase() ?? null,
      lat: coords[1],
      lng: coords[0],
    });
  }
  return out;
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

export function AddCityDialog({
  open,
  onOpenChange,
  existingIds,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingIds: Set<string>;
  onAdd: (place: NewPlace) => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const query = useDebounced(text.trim(), 350);
  const results = useQuery({
    queryKey: ["city-search", query],
    queryFn: ({ signal }) => searchCities(query, signal),
    enabled: open && query.length >= 2,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    if (!open) setText("");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border-2 border-dashed sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">✈️ {t("addCity")}</DialogTitle>
          <DialogDescription className="sr-only">{t("searchCity")}</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("searchCity")}
          aria-label={t("searchCity")}
          className="h-12 rounded-2xl"
        />
        <div className="max-h-72 min-h-24 overflow-y-auto">
          {query.length < 2 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("typeToSearch")}</p>
          ) : results.isPending ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("searching")}</p>
          ) : results.isError ? (
            <p role="alert" className="py-6 text-center text-sm text-destructive">
              {t("searchFailed")}
            </p>
          ) : results.data.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("noResults")}</p>
          ) : (
            <ul className="space-y-1">
              {results.data.map((city) => {
                const exists = existingIds.has(city.externalId);
                return (
                  <li key={city.externalId}>
                    <Button variant="plain" size="plain"
                      type="button"
                      disabled={exists}
                      onClick={() =>
                        onAdd({
                          kind: "city",
                          name: city.name,
                          country: city.country,
                          country_code: city.countryCode,
                          lat: city.lat,
                          lng: city.lng,
                          external_id: city.externalId,
                        })
                      }
                      className="flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-secondary disabled:opacity-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{city.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {[city.region, city.country].filter(Boolean).join(", ")}
                        </span>
                      </span>
                      {exists && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {t("alreadyOnMap")}
                        </span>
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AddCafeDialog({
  coords,
  onClose,
  onAdd,
  pending,
  supplementOpen = false,
  onSupplementClose,
  error = false,
}: {
  coords: { lat: number; lng: number } | null;
  onClose: () => void;
  onAdd: (place: NewPlace) => void;
  pending: boolean;
  supplementOpen?: boolean;
  onSupplementClose: () => void;
  error?: boolean;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [brand, setBrand] = useState<"blue_bottle" | "other" | null>(null);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");

  useEffect(() => {
    if (coords || supplementOpen) {
      setName("");
      setAddress("");
      setBrand(null);
      setLatitude("");
      setLongitude("");
    }
  }, [coords, supplementOpen]);

  // Until the user picks, a name that mentions Blue Bottle counts as one.
  const effectiveBrand = supplementOpen ? "blue_bottle" : brand ?? (/blue\s*bottle/i.test(name) ? "blue_bottle" : "other");
  const close = () => { onClose(); onSupplementClose(); };
  const valid = !supplementOpen || (latitude.trim() !== "" && longitude.trim() !== "" && address.trim() !== "" && validStoreCoordinates(Number(latitude), Number(longitude)));

  return (
    <Dialog open={coords !== null || supplementOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent className="rounded-3xl border-2 border-dashed sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">☕ {t(supplementOpen ? "supplementBlueBottle" : "addCafe")}</DialogTitle>
          <DialogDescription className="sr-only">{t("cafeName")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if ((!coords && !supplementOpen) || !name.trim() || !valid) return;
            onAdd({
              kind: "cafe",
              name: name.trim(),
              address: address.trim() || null,
              brand: effectiveBrand,
              lat: supplementOpen ? Number(latitude) : coords?.lat ?? 0,
              lng: supplementOpen ? Number(longitude) : coords?.lng ?? 0,
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="cafe-name">{t("cafeName")}</Label>
            <Input
              id="cafe-name"
              autoFocus
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("cafeNamePlaceholder")}
              className="h-12 rounded-2xl"
            />
          </div>
          {!supplementOpen && <div className="grid grid-cols-2 gap-2">
            {(["blue_bottle", "other"] as const).map((b) => (
              <Button variant="plain" size="plain"
                key={b}
                type="button"
                aria-pressed={effectiveBrand === b}
                onClick={() => setBrand(b)}
                className={`rounded-2xl border-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                  effectiveBrand === b
                    ? "border-primary bg-secondary"
                    : "border-border text-muted-foreground"
                }`}
              >
                {t(b === "blue_bottle" ? "kindBlueBottle" : "kindOther")}
              </Button>
            ))}
          </div>}
          <div className="space-y-1.5">
            <Label htmlFor="cafe-address">{t(supplementOpen ? "storeAddress" : "address")}</Label>
            <Input
              id="cafe-address"
              value={address}
              maxLength={300}
              required={supplementOpen}
              onChange={(e) => setAddress(e.target.value)}
              className="h-12 rounded-2xl"
            />
          </div>
          {supplementOpen && <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="store-lat">{t("latitude")}</Label>
              <Input id="store-lat" type="number" step="any" min={-90} max={90} required value={latitude} onChange={(e) => setLatitude(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="store-lng">{t("longitude")}</Label>
              <Input id="store-lng" type="number" step="any" min={-180} max={180} required value={longitude} onChange={(e) => setLongitude(e.target.value)} /></div>
          </div>}
          {error && <p role="alert" className="text-sm text-destructive">{t("errGeneric")}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-11 flex-1 rounded-full" onClick={close}>
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!name.trim() || !valid || pending}
              className="h-11 flex-1 rounded-full font-display"
            >
              {t("save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
