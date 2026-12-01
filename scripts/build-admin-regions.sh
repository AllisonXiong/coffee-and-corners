#!/usr/bin/env bash
# Rebuilds public/admin-regions.topojson from Natural Earth 10m (public domain).
# Needs: curl, python3, and mapshaper on PATH (npm i -g mapshaper). Run from the project root.
# - Territories under SMALL_KM2 use their whole Admin-0 shape instead of Admin-1 pieces.
# - Every island of at least MIN_ISLAND_KM2 (every island of a small territory) is simplified on its own,
#   so none is dropped; small pieces keep DETAIL of their points, the rest SIMPLIFY.
# - m = the zoom at which the region is 1 px wide on screen, added last by scripts/region-line-zoom.py.
set -euo pipefail
SIMPLIFY="${SIMPLIFY:-0.07}"; DETAIL="${DETAIL:-0.15}"; DETAIL_KM2="${DETAIL_KM2:-3000}"
SMALL_KM2="${SMALL_KM2:-1500}"; MIN_ISLAND_KM2="${MIN_ISLAND_KM2:-10}"; W="${WORK:-/tmp/ne}"
BASE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
mkdir -p "$W"
[ -f "$W/a1.geojson" ] || curl -sSL -o "$W/a1.geojson" "$BASE/ne_10m_admin_1_states_provinces.geojson"
[ -f "$W/a0.geojson" ] || curl -sSL -o "$W/a0.geojson" "$BASE/ne_10m_admin_0_countries.geojson"
mapshaper "$W/a0.geojson" -each 'km2=this.area/1e6' -filter-fields ADM0_A3,km2 -o "$W/areas.csv"
SMALL_KM2="$SMALL_KM2" MIN_ISLAND_KM2="$MIN_ISLAND_KM2" DETAIL_KM2="$DETAIL_KM2" W="$W" python3 - <<'PY'
import csv, json, math, os
from collections import Counter
w = os.environ["W"]; limit = float(os.environ["SMALL_KM2"]); min_island = float(os.environ["MIN_ISLAND_KM2"])
detail_km2 = float(os.environ["DETAIL_KM2"])
small = {r["ADM0_A3"] for r in csv.DictReader(open(f"{w}/areas.csv")) if float(r["km2"]) < limit}
a1 = json.load(open(f"{w}/a1.geojson")); a0 = json.load(open(f"{w}/a0.geojson"))
have = {f["properties"]["adm0_a3"] for f in a1["features"]}
counts = Counter(f["properties"]["admin"] for f in a1["features"])
print("most Admin-1 shapes:", ", ".join(f"{n} {c}" for n, c in counts.most_common(10)))
regions = []
for f in a1["features"]:
    p = f["properties"]
    if p["adm0_a3"] in small: continue
    regions.append((f["geometry"], {"e": p.get("name_en") or p.get("name") or "", "z": p.get("name_zh") or "",
        "c": p.get("iso_a2") or "", "a": p["adm0_a3"]}))
for f in a0["features"]:
    p = f["properties"]
    if p["ADM0_A3"] in small and p["ADM0_A3"] in have:
        regions.append((f["geometry"], {"e": p.get("NAME_EN") or "", "z": p.get("NAME_ZH") or "",
            "c": p.get("ISO_A2_EH") or "", "a": p["ADM0_A3"], "w": 1}))

def km2(ring):
    lat0 = math.radians(sum(pt[1] for pt in ring) / len(ring)); kx = 111.32 * math.cos(lat0); ky = 110.57
    return abs(sum((a[0] * kx) * (b[1] * ky) - (b[0] * kx) * (a[1] * ky) for a, b in zip(ring, ring[1:]))) / 2

out = []; dropped = 0
for i, (geometry, props) in enumerate(regions):
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    sized = sorted(((km2(poly[0]), poly) for poly in polygons), key=lambda s: -s[0])
    for n, (area, poly) in enumerate(sized):
        if n and not props.get("w") and area < min_island: dropped += 1; continue
        out.append({"type": "Feature", "geometry": {"type": "Polygon", "coordinates": poly},
            "properties": {**props, "i": i, "d": 1 if props.get("w") or area < detail_km2 else 0}})
json.dump({"type": "FeatureCollection", "features": out}, open(f"{w}/parts.geojson", "w"))
print(len(regions), "regions,", len(out), "pieces kept,", dropped, "islets under", min_island, "km2 left out")
PY
mapshaper "$W/parts.geojson" name=regions \
  -simplify variable percentage="d ? $DETAIL : $SIMPLIFY" weighted keep-shapes -clean \
  -dissolve i copy-fields=e,z,c,a,w -sort i -filter-fields e,z,c,a,w \
  -o public/admin-regions.topojson format=topojson quantization=1e5
python3 scripts/region-line-zoom.py public/admin-regions.topojson
