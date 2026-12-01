<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Members are identified by `map_members.slot` (1 = map creator, 2 = joiner), never by their letter: colors and café icons key off the slot so letters can change freely.
- Visit-status rules (place status, label, country color) live only in `src/lib/status.ts` and are covered by `src/test/status.test.ts`: one source for map, cards and stats.
- Maps are created and joined only through the `create_map` / `join_map` database functions: they enforce the two-member limit; there are no insert policies on `maps` or `map_members`.
- Un-visiting sets `visits.visited = false` and removing a place sets `places.archived = true`; rows are never deleted, because realtime delete events cannot be filtered per map.
- Ordinary map data reads/writes use the browser RLS client in `src/lib/map-data.ts`; Google backfill uses the caller's RLS server client so only that member's map can be updated.
- `src/components/WorldMap.tsx` is the only module that imports maplibre-gl and is loaded with `React.lazy`: the library touches the browser at import time.
- Café markers are canvas-drawn images registered with the map (`src/lib/marker-art.ts`) so they can cluster; city pins are DOM markers so they can use the web font.
- UI strings go through `src/lib/i18n.tsx` (English and Simplified Chinese); add both languages for every new string.
- Base-map language and sparse zoom filters use `src/lib/map-labels.ts`; switch text fields in place, never recreate the map, to preserve navigation.
- DOM city pins reserve canvas collision space through a topmost invisible symbol layer; spatial exclusion prevents duplicate translated base labels without hiding distant namesakes.
- Language preferences are saved in localStorage and Auth user metadata (non-privileged profile data); account preference takes precedence on sign-in.
- Global brand catalogs are read-only; map-specific place rows reference stores and are materialized only by an explicit visit or hide action through `ensure_brand_store_place`, retaining existing visit RLS and realtime.
- Catalog stores use stable `store:` presentation IDs; `catalogPlaces` and `catalogVisits` normalize linked rows, hiding and progress through one shared projection.
- User-supplemented brand stores are map-owned places, not writes to the global read-only catalog, so additions and hiding affect only the couple's map.
- Add-place Google search uses `places-search.functions.ts`, a server-only provider helper, and session-scoped Query caching in `places-client.ts`; explicit retries and manual fallback prevent provider failures from blocking additions.
- City selection, localized names and 30 km/name dedupe use `src/lib/city-selection.ts`; missing English/Chinese names never fall back to unclassified local-language names.
- City bilingual fields and completeness are stored on `places`, not a separate cities table, preserving shared visits, RLS and realtime.
- Travel base-label/blank-land clicks use Photon reverse geocoding with a bounded deadline and distance filter; Google bilingual enrichment runs only after an explicit add/check-in/backfill action to avoid charges while browsing.
- Country fill/extrusion is selection-only (feature-state). Visits light Admin-1 regions via `src/lib/admin-regions.ts` (lazy `public/admin-regions.topojson`, point-in-polygon at runtime, feature-state colors; no DB column); rebuild data only with `scripts/build-admin-regions.sh`.
- Preserve MapLibre's marker classes and animate only inner artwork so DOM city markers remain geographically aligned.
- `regionAt` tries the city's own `country_code` first, then all regions: simplified borders must not move a border city abroad.
- Travel taps are exclusive: a base-map city label hit (8 px) adds that label's city; other land selects the region.
- City cards keep unsaved date/note drafts until check-in and save existing-visit edits without closing the card, so metadata entry remains possible.
- City selection adds one same-URL history entry so browser Back cancels selection instead of leaving the map.
- Google search is authenticated same-origin TanStack POST RPC, not a separately deployed Edge Function; dedicated auth middleware returns safe 401 errors without modifying generated auth modules.
- Search request counts are atomically consumed by a security-definer database function for the caller; direct counter writes are denied to prevent quota resets across sessions.
- Google IDs have a per-map unique database index including archived places; re-adding restores the existing row so concurrent requests cannot create duplicate places.
- Country codes for Google cities use the bundled Natural Earth polygons with Turf point-in-polygon, avoiding unapproved external geocoding APIs.
- Café marker art is centred in its box and anchored at its centre with no offset; zoom scaling and selection effects apply only via `icon-size` or the inner artwork (CSS variable), never the marker root, so markers cannot drift from their coordinates.
- Blue Bottle status is the bottle's liquid level (clip-path in `src/lib/marker-art.ts`), not a color or a different icon: one source for map and cards.
