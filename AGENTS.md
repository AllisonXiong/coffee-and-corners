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
- The browser reads and writes through the Supabase client under RLS (`src/lib/map-data.ts`); no server functions are needed for map data.
- `src/components/WorldMap.tsx` is the only module that imports maplibre-gl and is loaded with `React.lazy`: the library touches the browser at import time.
- Café markers are canvas-drawn images registered with the map (`src/lib/marker-art.ts`) so they can cluster; city pins are DOM markers so they can use the web font.
- UI strings go through `src/lib/i18n.tsx` (English and Simplified Chinese); add both languages for every new string.
- Base-map language and sparse zoom filters use `src/lib/map-labels.ts`; switch text fields in place, never recreate the map, to preserve navigation.
- DOM city pins reserve canvas collision space through a topmost invisible symbol layer; spatial exclusion prevents duplicate translated base labels without hiding distant namesakes.
- Language preferences are saved in localStorage and Auth user metadata (non-privileged profile data); account preference takes precedence on sign-in.
- Global brand catalogs are read-only; map-specific place rows reference stores and are materialized only by an explicit visit or hide action through `ensure_brand_store_place`, retaining existing visit RLS and realtime.
- Catalog stores use stable `store:` presentation IDs; `catalogPlaces` and `catalogVisits` normalize linked rows, hiding and progress through one shared projection.
- User-supplemented brand stores are map-owned places, not writes to the global read-only catalog, so additions and hiding affect only the couple's map.
- City search lives in `src/lib/city-search.ts`: bounded Photon requests fall back to Open-Meteo geocoding, and query retries are explicit so unavailable providers cannot leave the dialog waiting indefinitely.
- City selection, localized names and 30 km/name dedupe use `src/lib/city-selection.ts`; missing English/Chinese names never fall back to unclassified local-language names.
- City bilingual fields and completeness are stored on `places`, not a separate cities table, preserving shared visits, RLS and realtime.
- Travel blank-land selection uses Photon reverse geocoding with a 6-second deadline and a 60 km city/town distance limit; do not add the deferred Google integration.
- Country fill/extrusion is selection-only and uses feature-state; visits tint city pins and local city-centre vicinities only, preventing national check-in coloration.
- Preserve MapLibre's marker classes and animate only inner artwork so DOM city markers remain geographically aligned.
- City visit shading uses a geodesic city-centre vicinity in `src/lib/city-areas.ts`, not an administrative boundary; this keeps visit tint local without coloring a country.
- City cards keep unsaved date/note drafts until check-in and save existing-visit edits without closing the card, so metadata entry remains possible.
- City selection adds one same-URL history entry so browser Back cancels selection instead of leaving the map.
