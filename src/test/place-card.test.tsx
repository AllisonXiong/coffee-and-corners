import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaceCard } from "@/components/PlaceCard";
import type { DisplayPlace } from "@/lib/brand-stores";
import type { Member, Visit } from "@/lib/map-data";

vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
const place: DisplayPlace = {
  id: "city", map_id: "map", kind: "city", name: "Chicago", name_en: "Chicago", name_zh: null,
  lat: 41.8755616, lng: -87.6244212, country: "United States", country_code: "US",
  country_en: "United States", country_zh: null, address: null, brand: "other",
  external_id: null, archived: false, created_by: "me", created_at: "", brand_store_id: null,
  names_complete: false, confidence: null, coord_quality: null,
  google_place_id: null, maps_url: null,
};
const members: Member[] = [{ id: "member", map_id: "map", user_id: "me", slot: 1, letter: "O", created_at: "" }];
const visit: Visit = { id: "visit", place_id: "city", map_id: "map", user_id: "me", visited: true,
  visited_on: "2026-11-20", note: "Old memory", updated_at: "" };
afterEach(cleanup);

describe("city visit metadata", () => {
  it("keeps date and note drafts without creating a visit until check-in", () => {
    const save = vi.fn(); const checkIn = vi.fn();
    render(<PlaceCard place={place} visits={[]} members={members} userId="me" onSetVisit={save} onCheckIn={checkIn} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("date"), { target: { value: "2026-11-15" } });
    fireEvent.change(screen.getByLabelText("note"), { target: { value: "Our trip" } });
    fireEvent.blur(screen.getByLabelText("note"));
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "O iveBeen" }));
    expect(checkIn).toHaveBeenCalledWith({ visited: true, visited_on: "2026-11-15", note: "Our trip" });
  });
  it("updates a saved visit's date and note without closing its card", () => {
    const save = vi.fn(); const close = vi.fn();
    render(<PlaceCard place={place} visits={[visit]} members={members} userId="me" onSetVisit={save} onClose={close} />);
    fireEvent.change(screen.getByLabelText("date"), { target: { value: "2026-11-21" } });
    expect(save).toHaveBeenCalledWith({ visited: true, visited_on: "2026-11-21" });
    fireEvent.change(screen.getByLabelText("note"), { target: { value: "Updated memory" } });
    fireEvent.blur(screen.getByLabelText("note"));
    expect(save).toHaveBeenCalledWith({ visited: true, note: "Updated memory" });
    expect(close).not.toHaveBeenCalled();
  });
});