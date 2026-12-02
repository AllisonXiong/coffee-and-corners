import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { countryName, distanceKm } from "@/lib/city-selection";
import { countryCodeAt } from "@/lib/country-boundaries";
import {
  countryFromAddress, placeTypeAllowed, placesSearchBody, PLACES_FIELD_MASK, PLACES_RESULT_LIMIT,
  type PlacesQuery, type PlacesReply, type EnrichCityInput, type EnrichmentReply,
} from "@/lib/places-contract";

export async function authenticatePlacesRequest(request: Request) {
  const url = process.env['SUPABASE_URL'];
  const publishable = process.env['SUPABASE_PUBLISHABLE_KEY'];
  const bearer = request.headers.get("authorization");
  if (!url || !publishable || !bearer?.startsWith("Bearer ")) throw new Error("Unauthorized");
  const client = createClient<Database>(url, publishable, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: bearer }, fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (headers.get("Authorization") === `Bearer ${publishable}`) headers.delete("Authorization");
      headers.set("apikey", publishable);
      return fetch(input, { ...init, headers });
    } },
  });
  const { data, error } = await client.auth.getClaims(bearer.slice(7));
  if (error || !data?.claims.sub) throw new Error("Unauthorized");
  return { supabase: client, userId: data.claims.sub };
}

export async function placesAccess(client: SupabaseClient<Database>, userId: string) {
  const membership = await client.from("map_members").select("map_id").eq("user_id", userId).maybeSingle();
  if (membership.error || !membership.data) return { ok: false as const, error: "forbidden" as const };
  const allowed = await client.rpc("consume_places_search_request");
  if (allowed.error) return { ok: false as const, error: "unavailable" as const };
  if (!allowed.data) return { ok: false as const, error: "rate_limited" as const };
  return { ok: true as const, mapId: membership.data.map_id };
}

const googleResponse = z.object({ places: z.array(z.object({
  id: z.string().min(1), displayName: z.object({ text: z.string().min(1) }),
  formattedAddress: z.string().default(""),
  location: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }),
  googleMapsUri: z.string().url().optional(),
  types: z.array(z.string()).default([]), primaryType: z.string().optional(),
})).default([]) });

export async function fetchGooglePlaces(input: PlacesQuery, key: string): Promise<PlacesReply> {
  const send = (includeType: boolean, restrict = true) => fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST", signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": PLACES_FIELD_MASK },
    body: JSON.stringify(placesSearchBody(input, includeType, restrict)),
  });
  try {
    let response = await send(true);
    // Some deployments reject locality as includedType. This never switches APIs.
    if (response.status === 400 && input.type === "locality") response = await send(false);
    if (!response.ok) return { ok: false, error: "unavailable" };
    let body = googleResponse.safeParse(await response.json());
    if (!body.success) return { ok: false, error: "unavailable" };
    // A strict search inside a region sometimes misses a well-known city; ask once more with a bias instead.
    if (input.bounds && body.data.places.length === 0) {
      response = await send(true, false);
      if (!response.ok) return { ok: false, error: "unavailable" };
      body = googleResponse.safeParse(await response.json());
      if (!body.success) return { ok: false, error: "unavailable" };
    }
    // The type whitelist is applied here, on the server, so no caller can receive a school as a city.
    const allowed = body.data.places.filter((place) => placeTypeAllowed(input.type, { name: place.displayName.text, types: place.types }));
    return { ok: true, results: allowed.slice(0, PLACES_RESULT_LIMIT).map((place) => ({
      place_id: place.id, name: place.displayName.text, address: place.formattedAddress,
      lat: place.location.latitude, lng: place.location.longitude,
      types: place.types, primary_type: place.primaryType ?? null,
      maps_url: /^https:\/\/(?:www\.)?google\.com\/maps\//.test(place.googleMapsUri ?? "")
        ? place.googleMapsUri ?? "" : `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(place.id)}&query=${encodeURIComponent(place.displayName.text)}`,
    })) };
  } catch {
    // No provider payload, request headers or secret-derived information is logged or returned.
    return { ok: false, error: "unavailable" };
  }
}

export async function enrichGoogleCity(input: EnrichCityInput, key: string): Promise<EnrichmentReply> {
  const queries = await Promise.all((["zh-CN", "en"] as const).map((lang) =>
    fetchGooglePlaces({ query: input.name, lat: input.lat, lng: input.lng, type: "locality", lang }, key)));
  const zh = queries[0]; const en = queries[1];
  if (!zh?.ok || !en?.ok) return { ok: false, error: "unavailable" };
  const english = input.google_place_id
    ? en.results.find((p) => p.place_id === input.google_place_id)
    : en.results.filter((p) => distanceKm(input, p) <= 30).sort((a, b) => distanceKm(input, a) - distanceKm(input, b))[0];
  const chinese = zh.results.find((p) => p.place_id === english?.place_id);
  if (!english || !chinese || distanceKm(input, english) > 30) return { ok: false, error: "unavailable" };
  const code = countryCodeAt(input.lat, input.lng);
  const countryEn = countryFromAddress(english.address, countryName(code, "en"));
  const countryZh = countryFromAddress(chinese.address, countryName(code, "zh"));
  if (!countryEn || !countryZh) return { ok: false, error: "unavailable" };
  return { ok: true, fields: { name_en: english.name, name_zh: chinese.name,
    country_en: countryEn, country_zh: countryZh, country_code: code,
    google_place_id: english.place_id, maps_url: english.maps_url, names_complete: true } };
}