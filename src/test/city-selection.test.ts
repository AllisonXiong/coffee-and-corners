import { describe, expect, it } from "vitest";
import { cityFromBaseProperties, distanceKm, findDuplicateCity, localizedCityName, similarCityName } from "@/lib/city-selection";

const chicago = { name: "Chicago", name_en: "Chicago", name_zh: "芝加哥", lat: 41.8781, lng: -87.6298 };

describe("city selection and dedupe", () => {
  it("uses the requested language and falls back only to the other saved language", () => {
    expect(localizedCityName(chicago, "zh")).toBe("芝加哥");
    expect(localizedCityName(chicago, "en")).toBe("Chicago");
    expect(localizedCityName({ name: "local", name_en: "Chicago", name_zh: null }, "zh")).toBe("Chicago");
  });
  it("matches names within 30 km and selects the existing city", () => {
    expect(distanceKm(chicago, { lat: 41.9, lng: -87.65 })).toBeLessThan(30);
    expect(findDuplicateCity([chicago], { ...chicago, name: "Chicago City", lat: 41.9 })).toBe(chicago);
  });
  it("does not merge a matching name more than 30 km away", () => {
    expect(findDuplicateCity([chicago], { ...chicago, lat: 42.2 })).toBeUndefined();
  });
  it("does not merge a different nearby city", () => {
    expect(findDuplicateCity([chicago], { name: "Evanston", lat: 42.0451, lng: -87.6877 })).toBeUndefined();
  });
  it("normalizes punctuation and small spelling differences", () => {
    expect(similarCityName("New York City", "new-york")).toBe(true);
    expect(similarCityName("Springfield", "Springfiel")).toBe(true);
  });
  it("uses both base-map language fields without a network request", () => {
    expect(cityFromBaseProperties({ name: "local", name_en: "Chicago", "name:zh-Hans": "芝加哥" },
      { lat: 41.8781, lng: -87.6298 }, "us")).toMatchObject({ name_en: "Chicago", name_zh: "芝加哥", country_code: "US" });
  });
  it("rejects a base label with neither English nor Chinese", () => {
    expect(cityFromBaseProperties({ name: "本地名" }, { lat: 0, lng: 0 }, null)).toBeNull();
  });
  it("leaves missing base-map country language fields null", () => {
    expect(cityFromBaseProperties({ name_en: "Chicago" }, { lat: 41.88, lng: -87.63 }, "US"))
      .toMatchObject({ country_en: null, country_zh: null, name_zh: null });
  });
  it("never falls back to an unclassified local-language name", () => {
    expect(localizedCityName({ name: "東京", name_en: null, name_zh: null }, "en")).toBe("—");
  });
});
