"""Draw the simple Norway map beside "Faglig bakgrunn" on the front page.

The coast is one line, with contour-like echo lines out at sea, a faint dotted
land border, and the places of study (Sogndal, Trondheim) as positions in
per cent of the picture.

Map data: Natural Earth 1:10m countries (public domain), as packaged in the
npm module world-atlas@2.0.2 (countries-10m.json). Extract Norway, Sweden,
Finland and Russia to GeoJSON geometries first, for example with
topojson-client:  {"norway": {...}, "sweden": {...}, ...}

Usage:  python3 tools/norway-map.py nordic-10m.json > snippet.html
Needs:  shapely (pip install shapely)
"""
import json
import math
import sys

from shapely.geometry import LineString, MultiLineString, MultiPolygon, Polygon, shape
from shapely.ops import transform, unary_union

CLOSE_KM = 10        # joins skerries to the coast and softens narrow fjords
SIMPLIFY_KM = 4      # how plain the coastline is
MIN_ISLAND_KM2 = 400 # smaller islands are left out
ECHOES_KM = [22, 48, 80, 118]  # contour lines out at sea, further apart outwards
PLACES = {"sogndal": (7.1006, 61.2297), "trondheim": (10.3951, 63.4305)}

# Lambert azimuthal equal-area projection centred on Norway, in km
LON0, LAT0, R = math.radians(15), math.radians(65), 6371.0


def laea(lon, lat):
    lon, lat = math.radians(lon), math.radians(lat)
    k = math.sqrt(2 / (1 + math.sin(LAT0) * math.sin(lat) + math.cos(LAT0) * math.cos(lat) * math.cos(lon - LON0)))
    x = R * k * math.cos(lat) * math.sin(lon - LON0)
    y = R * k * (math.cos(LAT0) * math.sin(lat) - math.sin(LAT0) * math.cos(lat) * math.cos(lon - LON0))
    return x, -y  # SVG y grows downwards


def proj(geom):
    return transform(lambda xs, ys, zs=None: tuple(zip(*[laea(x, y) for x, y in zip(xs, ys)])), geom)


def polygons(g):
    return list(g.geoms) if hasattr(g, "geoms") else [g]


def lines_of(g):
    if g.is_empty:
        return []
    if isinstance(g, LineString):
        return [g]
    if isinstance(g, MultiLineString):
        return list(g.geoms)
    return [x for x in getattr(g, "geoms", []) if isinstance(x, LineString)]


def main(src):
    data = {k: shape(v) for k, v in json.load(open(src)).items()}
    # mainland Norway with its coastal islands (not Svalbard or Jan Mayen)
    norway = proj(unary_union([p for p in polygons(data["norway"]) if 3 < p.centroid.x < 32 and 57 < p.centroid.y < 71.5]))
    box = Polygon([(0, 54), (40, 54), (40, 72), (0, 72)])
    near = [p.buffer(0).intersection(box) for k in ("sweden", "finland", "russia") for p in polygons(data[k])
            if p.bounds[0] > 3 and p.bounds[2] < 60 and p.bounds[1] < 72]
    neighbours = proj(unary_union(near))

    land = norway.buffer(CLOSE_KM, join_style="round").buffer(-CLOSE_KM, join_style="round")
    land = MultiPolygon([p for p in polygons(land) if p.area > MIN_ISLAND_KM2]).simplify(SIMPLIFY_KM, preserve_topology=True)

    # Outer edges only: closing the fjords seals some of them at the mouth,
    # and the water left inside (Boknafjorden, Laksefjorden) would be drawn
    # as a tiny loop next to the coast.
    outline = unary_union([LineString(p.exterior.coords) for p in polygons(land)])
    near_border = neighbours.buffer(CLOSE_KM + SIMPLIFY_KM + 2.5)
    coast = lines_of(outline.difference(near_border))
    border = lines_of(outline.intersection(near_border))
    echoes = []
    for d in ECHOES_KM:
        grown = land.buffer(d, join_style="round", quad_segs=6).simplify(SIMPLIFY_KM * 0.8)
        ring = unary_union([LineString(p.exterior.coords) for p in polygons(grown)])
        echoes.append(lines_of(ring.difference(neighbours.buffer(d * 0.6 + 2))))

    minx, miny, maxx, maxy = land.buffer(max(ECHOES_KM) + 4).bounds
    w, h = maxx - minx, maxy - miny

    def path(lines):
        out = []
        for ln in lines:
            pts = [f"{x - minx:.0f} {y - miny:.0f}" for x, y in ln.coords]
            if len(pts) > 1:
                out.append("M" + pts[0] + "L" + " ".join(pts[1:]) + ("Z" if ln.is_ring else ""))
        return "".join(out)

    svg = [f'<svg viewBox="0 0 {w:.0f} {h:.0f}" aria-hidden="true" focusable="false">']
    for i, e in enumerate(echoes, 1):
        svg.append(f'<path class="map-echo map-echo-{i}" d="{path(e)}"/>')
    svg.append(f'<path class="map-border" d="{path(border)}"/>')
    svg.append(f'<path class="map-coast" d="{path(coast)}"/>')
    svg.append("</svg>")
    places = {}
    for name, (lon, lat) in PLACES.items():
        x, y = laea(lon, lat)
        places[name] = (100 * (x - minx) / w, 100 * (y - miny) / h)
    print("\n".join(svg))
    for name, (px, py) in places.items():
        print(f'{name}: style="--x: {px:.1f}%; --y: {py:.1f}%"')


if __name__ == "__main__":
    main(sys.argv[1])
