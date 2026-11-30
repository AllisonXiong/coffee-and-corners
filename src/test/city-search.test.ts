import { afterEach, describe, expect, it, vi } from "vitest";
import { CITY_SEARCH_TIMEOUT_MS, backupCities, nearestCityWithin, photonCities, reverseCity, searchCities } from "@/lib/city-search";

const photon = { features: [{ geometry: { coordinates: [-87.63, 41.88] }, properties: {
  osm_id: 122604, osm_type: "R", osm_key: "place", osm_value: "city", name: "Chicago", countrycode: "us",
} }] };
const backup = { results: [{ id: 4887398, name: "Chicago", latitude: 41.85, longitude: -87.65, feature_code: "PPLA2", country_code: "US" }] };
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("city search reliability", () => {
  it("returns Photon city coordinates and stable IDs", () => {
    expect(photonCities(photon)[0]).toMatchObject({ externalId: "R122604", name: "Chicago", lat: 41.88, lng: -87.63, countryCode: "US" });
  });
  it("retains city and town only, not POIs", () => {
    const city = photon.features[0];
    if (!city) throw new Error("Missing fixture");
    expect(photonCities({ features: [city, { ...city, properties: { ...city.properties, osm_value: "cafe" } }] })).toHaveLength(1);
  });
  it("falls back when Photon fails", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error("Network error")).mockResolvedValueOnce(new Response(JSON.stringify(backup)));
    vi.stubGlobal("fetch", fetcher);
    expect((await searchCities("Chicago", new AbortController().signal))[0]?.externalId).toBe("geonames:4887398");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("falls back when Photon has no matches", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response('{"features":[]}')).mockResolvedValueOnce(new Response(JSON.stringify(backup))));
    expect((await searchCities("Chicago", new AbortController().signal))[0]?.name).toBe("Chicago");
  });
  it("ends a stalled provider after 6 seconds and tries the backup", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockImplementationOnce((_url: string, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener("abort", () => reject(new Error("timeout")));
    })).mockResolvedValueOnce(new Response(JSON.stringify(backup)));
    vi.stubGlobal("fetch", fetcher);
    const pending = searchCities("Chicago", new AbortController().signal);
    await vi.advanceTimersByTimeAsync(CITY_SEARCH_TIMEOUT_MS - 1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await pending)[0]?.name).toBe("Chicago");
    expect(CITY_SEARCH_TIMEOUT_MS).toBe(6000);
  });
  it("does not start backup searches for canceled input", async () => {
    const controller = new AbortController();
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => {
      controller.abort();
      return Promise.reject(new Error("canceled"));
    }));
    await expect(searchCities("Chicago", controller.signal)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("filters backup results to populated cities and towns", () => {
    const city = backup.results[0];
    if (!city) throw new Error("Missing fixture");
    expect(backupCities({ results: [city, { ...city, feature_code: "AIRP" }] })).toHaveLength(1);
  });
  it("accepts the nearest city within 60 km and rejects one beyond it", () => {
    const city = photonCities(photon)[0];
    if (!city) throw new Error("Missing fixture");
    expect(nearestCityWithin([city], { lat: 41.88, lng: -87.63 })?.name).toBe("Chicago");
    expect(nearestCityWithin([city], { lat: 42.6, lng: -87.63 })).toBeNull();
  });
  it("uses Photon reverse geocoding for blank land", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(photon)));
    vi.stubGlobal("fetch", fetcher);
    const city = await reverseCity({ lat: 41.88, lng: -87.63 }, "en", new AbortController().signal);
    expect(city?.name).toBe("Chicago");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("photon.komoot.io/reverse");
  });
});