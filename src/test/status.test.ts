import { describe, expect, it } from "vitest";

import { countryStatus, placeStatus, statusLabel } from "@/lib/status";

describe("visit status", () => {
  it("is O when only O has been", () => {
    expect(statusLabel(placeStatus(true, false), "O", "K")).toBe("O");
  });

  it("is K when only K has been", () => {
    expect(statusLabel(placeStatus(false, true), "O", "K")).toBe("K");
  });

  it("is OK when both have been", () => {
    expect(statusLabel(placeStatus(true, true), "O", "K")).toBe("OK");
  });

  it("shows nothing when nobody has been", () => {
    expect(statusLabel(placeStatus(false, false), "O", "K")).toBe("");
  });
});

describe("country color", () => {
  it("takes OK over O or K", () => {
    expect(countryStatus(["first", "both", "second"])).toBe("both");
  });

  it("shows OK when one city is O-only and another K-only", () => {
    expect(countryStatus(["first", "second"])).toBe("both");
  });

  it("keeps a single member's color when only they have cities there", () => {
    expect(countryStatus(["first", "first"])).toBe("first");
    expect(countryStatus(["second", "none"])).toBe("second");
  });

  it("is uncolored when no city there is visited", () => {
    expect(countryStatus(["none"])).toBe("none");
  });
});

describe("café check-in counts", () => {
  it("counts only-first, only-second and both separately, ignoring unvisited", async () => {
    const { countStatuses } = await import("@/lib/status");
    const counts = countStatuses(["first", "first", "second", "both", "none", "none", "both", "both"]);
    expect(counts.first).toBe(2);
    expect(counts.second).toBe(1);
    expect(counts.both).toBe(3);
  });
});
