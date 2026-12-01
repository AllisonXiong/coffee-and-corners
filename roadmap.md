# Roadmap

- [x] Auto-collapse the floating map title with pointer, keyboard and touch expansion; preserve map and tab positions
- [x] Hide the coffee list completeness note behind a reversible constant, retaining bilingual copy

- [x] Centralize the bilingual app name, tagline and descriptions; update login, shared-map and invitation headings without changing features

- [x] Fix travel marker geographic alignment and selected names, including legacy city names
- [x] Persist city-local visit tint without national coloring
- [x] Enable city date/note entry before check-in and editing afterwards
- [x] Verify travel fixes with saved visits on desktop and mobile

- [x] Sparse single-language base labels, zoom tiers and check-in label priority
- [x] Persist global language in localStorage and user profile (English default)
- [x] Verify map language switching, zoom tiers and saved preference
- [x] Google Places café/city search with debounce, session cache and manual fallback
- [x] Persist Google IDs/links and map-owned Blue Bottle matching/additions
- [x] Bilingual city enrichment, local country lookup and member-only backfill
- [x] Per-user 20/minute search limit using confirmed database counters
- [x] Verify authenticated Google search, saving, dedupe, limit and signed-out refusal
- [ ] Run "Complete city names" on the real map (waiting on: user, it rewrites their saved city names and uses Google quota)
- [x] Blue Bottle store list preloaded on the coffee layer
- [x] Blue Bottle bottle mark (no wordmark) on café markers
- [x] Import uploaded Blue Bottle seed into global read-only brand stores
- [x] Default store markers, per-map visits and closed-store hiding
- [x] Store selection animation, verification notice and supplement entry
- [x] Non-hidden store progress and completeness hint
- [x] Verify seeded-store check-in, hide and supplement flows
- [x] Fix city search indefinite loading and verify real city addition
- [x] Add zoom controls and one-click centered US reset
- [x] Add travel-layer label, existing-city and blank-land click selection with reverse geocoding
- [x] Add 30 km/name city dedupe, bilingual place fields, names_complete=false and localized display
- [x] Add selected-city halo/floating card, dimming and low-zoom country selection
- [x] Add optional lifted-country setting and country-only card
- [x] Verify add/check-in/cancel/reset flows in a signed-in browser
- [x] Province / state fill on the travel layer with bundled Natural Earth data, switch and lit-region names

- [ ] Rebuild region data keeping islands; coast tolerance 8 km; coordinate checks (Hong Kong, Macau, Singapore, Honolulu, Malé, Venice, São Paulo)
- [ ] Size-tiered, zoom-faded province lines; bubble-colored fills with thin edges; hide base province lines
- [ ] Remove 5 km city tint and the fill switch
- [ ] Fix zoom stutter (measured at 4x CPU slowdown, desktop and phone)
- [ ] Region selection with zoom-to-region and a city panel (tile cities + bounded search)
- [ ] Demo mode at ?demo=states with screenshots at world, continent and country zoom
- [x] Brighter province lines at country zoom; city-name tap adds that city, other taps select the region; border cities matched within their own country (not re-tested at the user's request)
- [x] Café marker sizes in marker-config.ts, zoom growth, larger tap area, smoother Blue Bottle (not re-tested at the user's request)
- [x] Swap in the uploaded bear.png, cup.png, bear-cup.png as shared café map/card icons, unmodified (not re-tested at the user's request)
- [x] Adding a place asks first: preview marker and a form with the first-visit date and note, saved only on "I've been"; dates read "First visited" in a readable format (not re-tested at the user's request)
