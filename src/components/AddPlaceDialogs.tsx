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
              confidence: effectiveBrand === "blue_bottle" ? "user_added" : null,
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
