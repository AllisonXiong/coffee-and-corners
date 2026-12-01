#!/usr/bin/env bash
# Rebuilds public/admin-regions.topojson from Natural Earth 10m (public domain).
# Needs: curl, python3, and mapshaper on PATH (npm i -g mapshaper). Run from the project root.
# Territories under SMALL_KM2 use their whole Admin-0 shape instead of Admin-1 pieces.
set -euo pipefail
SIMPLIFY="${SIMPLIFY:-3%}"; SMALL_KM2="${SMALL_KM2:-1500}"; W="${WORK:-/tmp/ne}"
BASE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
mkdir -p "$W"
[ -f "$W/a1.geojson" ] || curl -sSL -o "$W/a1.geojson" "$BASE/ne_10m_admin_1_states_provinces.geojson"
[ -f "$W/a0.geojson" ] || curl -sSL -o "$W/a0.geojson" "$BASE/ne_10m_admin_0_countries.geojson"
mapshaper "$W/a0.geojson" -each 'km2=this.area/1e6' -filter-fields ADM0_A3,km2 -o "$W/areas.csv"
SMALL_KM2="$SMALL_KM2" W="$W" python3 - <<'PY'
import csv, json, os
w = os.environ["W"]; limit = float(os.environ["SMALL_KM2"])
small = {r["ADM0_A3"] for r in csv.DictReader(open(f"{w}/areas.csv")) if float(r["km2"]) < limit}
a1 = json.load(open(f"{w}/a1.geojson")); a0 = json.load(open(f"{w}/a0.geojson"))
have = {f["properties"]["adm0_a3"] for f in a1["features"]}
out = []
for f in a1["features"]:
    p = f["properties"]
    if p["adm0_a3"] in small: continue
    out.append({"type": "Feature", "geometry": f["geometry"], "properties": {
        "e": p.get("name_en") or p.get("name") or "", "z": p.get("name_zh") or "", "c": p.get("iso_a2") or ""}})
for f in a0["features"]:
    p = f["properties"]
    if p["ADM0_A3"] in small and p["ADM0_A3"] in have:
        out.append({"type": "Feature", "geometry": f["geometry"], "properties": {
            "e": p.get("NAME_EN") or "", "z": p.get("NAME_ZH") or "", "c": p.get("ISO_A2_EH") or "", "w": 1}})
json.dump({"type": "FeatureCollection", "features": out}, open(f"{w}/regions.geojson", "w"))
print(len(out), "regions")
PY
mapshaper "$W/regions.geojson" name=regions -simplify "$SIMPLIFY" weighted keep-shapes -clean \
  -o public/admin-regions.topojson format=topojson quantization=1e5
