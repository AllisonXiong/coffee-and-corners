import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
import {
  BACKFILL_ROW_LIMIT, enrichCitySchema, placesRequestSchema,
  type BackfillReply, type EnrichmentReply, type PlacesError, type PlacesReply,
} from "@/lib/places-contract";

// Endpoint auth owns safe 401 errors; generated auth modules remain untouched.
const placesAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { authenticatePlacesRequest } = await import("@/lib/places-search.server");
  let context;
  try { context = await authenticatePlacesRequest(getRequest()); }
  catch {
    setResponseStatus(401);
    throw Object.assign(new Error("Sign in to search places."), { statusCode: 401 });
  }
  setResponseHeader("Cache-Control", "no-store");
  return next({ context });
});

function fail(error: PlacesError) {
  setResponseStatus(error === "rate_limited" ? 429 : error === "forbidden" ? 403 : 200);
  if (error === "rate_limited") setResponseHeader("Retry-After", "60");
  return { ok: false as const, error };
}

/** Authenticated POST service named places-search, using the app's native RPC boundary. */
export const placesSearch = createServerFn({ method: "POST" })
  .middleware([placesAuth])
  .inputValidator(placesRequestSchema)
  .handler(async ({ data, context }): Promise<PlacesReply | BackfillReply> => {
    const { placesAccess, fetchGooglePlaces, enrichGoogleCity } = await import("@/lib/places-search.server");
    const access = await placesAccess(context.supabase, context.userId);
    if (!access.ok) return fail(access.error);
    const key = process.env['GOOGLE_PLACES_API_KEY'];
    if (!key) return fail("unavailable");
    if (!("backfill" in data)) return fetchGooglePlaces(data, key);

    // Every read/update uses the caller's RLS client, never an admin client.
    const pending = await context.supabase.from("places").select("*")
      .eq("map_id", access.mapId).eq("kind", "city").eq("archived", false)
      .eq("names_complete", false).order("created_at").limit(BACKFILL_ROW_LIMIT);
    if (pending.error) return fail("unavailable");
    const initial = await context.supabase.from("places").select("id", { count: "exact", head: true })
      .eq("map_id", access.mapId).eq("kind", "city").eq("archived", false).eq("names_complete", false);
    if (initial.error) return fail("unavailable");
    let processed = 0; let success = 0;
    const deadline = Date.now() + 25000;
    for (const city of pending.data) {
      if (Date.now() >= deadline) break;
      const name = city.name_en || city.name_zh || city.name;
      if (name.trim().length < 2) { processed += 1; continue; }
      const reply = await enrichGoogleCity({ name, lat: city.lat, lng: city.lng, google_place_id: city.google_place_id }, key);
      processed += 1;
      if (!reply.ok) continue;
      const update = await context.supabase.from("places").update(reply.fields)
        .eq("id", city.id).eq("map_id", access.mapId).eq("names_complete", false).select("id");
      if (!update.error && update.data.length) success += 1;
    }
    const remaining = await context.supabase.from("places").select("id", { count: "exact", head: true })
      .eq("map_id", access.mapId).eq("kind", "city").eq("archived", false).eq("names_complete", false);
    if (remaining.error) return fail("unavailable");
    return { ok: true, processed, success, total: initial.count ?? pending.data.length, remaining: remaining.count ?? 0 };
  });

export const enrichCityNames = createServerFn({ method: "POST" })
  .middleware([placesAuth])
  .inputValidator(enrichCitySchema)
  .handler(async ({ data, context }): Promise<EnrichmentReply> => {
    const { placesAccess, enrichGoogleCity } = await import("@/lib/places-search.server");
    const access = await placesAccess(context.supabase, context.userId);
    if (!access.ok) return fail(access.error);
    const key = process.env['GOOGLE_PLACES_API_KEY'];
    if (!key) return fail("unavailable");
    return enrichGoogleCity(data, key);
  });