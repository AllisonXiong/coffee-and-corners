#!/usr/bin/env python3
"""Last step of build-admin-regions.sh: stores on every region `m`, the zoom at which it is 1 px wide on screen.

m = log2(40075 * cos(lat) / (512 * sqrt(km2))), from the shipped shapes: km2 is the region's total area and lat the
latitude of its largest piece. The app adds log2(REGION_LINE_MIN_SCREEN_PX) to get the region's first zoom and its
line tier (src/lib/admin-regions.ts), so that threshold can change without rebuilding the data.
"""
import json, math, sys

path = sys.argv[1] if len(sys.argv) > 1 else "public/admin-regions.topojson"
topo = json.load(open(path))
(sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
arcs = []
for arc in topo["arcs"]:
    x = y = 0; points = []
    for dx, dy in arc:
        x += dx; y += dy; points.append((x * sx + tx, y * sy + ty))
    arcs.append(points)

def ring_points(ring):
    points = []
    for index in ring:
        part = arcs[index] if index >= 0 else arcs[~index][::-1]
        points.extend(part[1:] if points else part)
    return points

def km2(ring):
    lat0 = math.radians(sum(pt[1] for pt in ring) / len(ring)); kx = 111.32 * math.cos(lat0); ky = 110.57
    return abs(sum((a[0] * kx) * (b[1] * ky) - (b[0] * kx) * (a[1] * ky) for a, b in zip(ring, ring[1:]))) / 2

for geometry in topo["objects"]["regions"]["geometries"]:
    polygons = [geometry["arcs"]] if geometry["type"] == "Polygon" else geometry["arcs"]
    outers = [ring_points(polygon[0]) for polygon in polygons]
    sized = sorted(((km2(ring), ring) for ring in outers), key=lambda s: -s[0])
    largest = sized[0][1]; lat = sum(pt[1] for pt in largest) / len(largest)
    width_km = math.sqrt(max(1e-6, sum(area for area, _ in sized)))
    props = geometry["properties"]; props.pop("t", None)
    props["m"] = round(math.log2(40075 * max(0.01, math.cos(math.radians(lat))) / (512 * width_km)), 2)
json.dump(topo, open(path, "w"), separators=(",", ":"), ensure_ascii=False)
