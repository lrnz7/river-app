#!/usr/bin/env python3
"""Fetch and merge selected Jabodetabek waterways from OpenStreetMap."""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

try:
    from shapely.geometry import GeometryCollection, LineString, MultiLineString, mapping
    from shapely.ops import linemerge, unary_union
except ImportError as exc:
    raise SystemExit(
        "Shapely is required. Install it with: python -m pip install shapely"
    ) from exc


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "data" / "jabodetabek_rivers.geojson"
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
# South, west, north, east. This covers the Jabodetabek focus area documented in AGENTS.md.
BBOX = "-6.75,106.45,-5.95,107.30"
OSM_NAME_REGEX = r"cikeas|bekasi|kalimalang|cbl|cikarang|ciliwung|cisadane"

TARGETS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"^(?:(?:sungai|kali)\s+)?cikeas$", re.IGNORECASE), "Sungai Cikeas"),
    (re.compile(r"^(?:(?:kali|kanal|saluran)\s+)?kalimalang$", re.IGNORECASE), "Kalimalang"),
    (
        re.compile(r"^(?:(?:kanal|sungai|kali)\s+)?(?:cbl|cikarang\s+bekasi\s+laut)$", re.IGNORECASE),
        "Kanal CBL",
    ),
    (re.compile(r"^(?:(?:sungai|kali)\s+)?ciliwung$", re.IGNORECASE), "Sungai Ciliwung"),
    (re.compile(r"^(?:(?:sungai|kali)\s+)?cisadane$", re.IGNORECASE), "Sungai Cisadane"),
    (re.compile(r"^(?:(?:kali|sungai)\s+)?bekasi$", re.IGNORECASE), "Kali Bekasi"),
)
EXPECTED_NAMES = {canonical_name for _, canonical_name in TARGETS}

WATERWAY_PRIORITY = {"river": 0, "canal": 1, "stream": 2, "drain": 3}
EARTH_RADIUS_KM = 6371.0088


def build_query() -> str:
    """Request named waterway ways and route relations in the focus area."""
    return f"""[out:json][timeout:180];
(
  way["waterway"~"^(river|canal|stream|drain)$",i]["name"~"{OSM_NAME_REGEX}",i]({BBOX});
  relation["waterway"~"^(river|canal|stream|drain)$",i]["name"~"{OSM_NAME_REGEX}",i]({BBOX});
);
out geom;"""


def fetch_overpass(endpoint: str, timeout: int, retries: int) -> dict[str, Any]:
    """POST one Overpass QL query and retry transient API/network failures."""
    payload = urlencode({"data": build_query()}).encode("utf-8")
    request = Request(
        endpoint,
        data=payload,
        headers={
            "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
            "User-Agent": "RiverApp-OSM-river-fetcher/1.0",
        },
        method="POST",
    )

    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            with urlopen(request, timeout=timeout) as response:
                result = json.loads(response.read().decode("utf-8"))
            if not isinstance(result.get("elements"), list):
                raise ValueError("Overpass returned JSON without an elements array")
            return result
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, ValueError) as exc:
            last_error = exc
            if attempt + 1 < retries:
                delay = min(2 ** attempt, 8)
                print(f"Overpass attempt {attempt + 1} failed: {exc}; retrying in {delay}s", file=sys.stderr)
                time.sleep(delay)

    raise RuntimeError(f"Overpass request failed after {retries} attempts: {last_error}")


def named_target(tags: dict[str, Any]) -> tuple[str, str] | None:
    """Resolve OSM name aliases to the six requested display names."""
    for key in ("name", "alt_name", "loc_name"):
        for candidate in str(tags.get(key, "")).split(";"):
            candidate = candidate.strip()
            if not candidate:
                continue
            for pattern, canonical_name in TARGETS:
                if pattern.fullmatch(candidate):
                    return canonical_name, str(tags.get("waterway", ""))
    return None


def coordinates_from_geometry(geometry: Any) -> list[tuple[float, float]]:
    """Convert Overpass lat/lon objects into GeoJSON lon/lat line coordinates."""
    if not isinstance(geometry, list):
        return []
    coordinates = [
        (float(point["lon"]), float(point["lat"]))
        for point in geometry
        if isinstance(point, dict) and "lon" in point and "lat" in point
    ]
    if len(coordinates) < 2 or len(set(coordinates)) < 2:
        return []
    return coordinates


def element_lines(element: dict[str, Any]) -> list[LineString]:
    """Read a way directly or each way member of a named route relation."""
    if element.get("type") == "way":
        geometries = [element.get("geometry")]
    else:
        geometries = [
            member.get("geometry")
            for member in element.get("members", [])
            if member.get("type") == "way"
        ]

    lines: list[LineString] = []
    for geometry in geometries:
        coordinates = coordinates_from_geometry(geometry)
        if coordinates:
            line = LineString(coordinates)
            if line.length > 0:
                lines.append(line)
    return lines


def merge_lines(lines: list[LineString]) -> LineString | MultiLineString | None:
    """Node overlaps and join connected OSM segments without dropping source vertices."""
    if not lines:
        return None
    noded = unary_union(lines)
    if isinstance(noded, (LineString, MultiLineString)):
        linework = noded
    elif isinstance(noded, GeometryCollection):
        parts = [part for part in noded.geoms if isinstance(part, LineString)]
        if not parts:
            return None
        linework = MultiLineString(parts)
    else:
        return None

    merged = linework if isinstance(linework, LineString) else linemerge(linework)
    if isinstance(merged, (LineString, MultiLineString)) and not merged.is_empty:
        return merged
    return None


def haversine_km(coordinates: Any) -> float:
    """Calculate geodesic length from the preserved WGS84 vertices."""
    total = 0.0
    for (lon_a, lat_a), (lon_b, lat_b) in zip(coordinates, coordinates[1:]):
        phi_a, phi_b = math.radians(lat_a), math.radians(lat_b)
        delta_phi = phi_b - phi_a
        delta_lambda = math.radians(lon_b - lon_a)
        hav = math.sin(delta_phi / 2) ** 2 + math.cos(phi_a) * math.cos(phi_b) * math.sin(delta_lambda / 2) ** 2
        total += 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(hav)))
    return total


def geometry_length_km(geometry: LineString | MultiLineString) -> float:
    """Sum line lengths for either a single connected line or a multipart network."""
    lines = [geometry] if isinstance(geometry, LineString) else list(geometry.geoms)
    return sum(haversine_km(line.coords) for line in lines)


def collect_features(elements: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Group duplicate/fragmented ways by canonical river name and merge each network."""
    groups: dict[str, dict[str, Any]] = defaultdict(lambda: {"lines": {}, "types": Counter()})

    for element in elements:
        tags = element.get("tags") or {}
        resolved = named_target(tags)
        if not resolved:
            continue
        canonical_name, tagged_type = resolved
        waterway_type = tagged_type.lower()
        if waterway_type not in WATERWAY_PRIORITY:
            continue

        group = groups[canonical_name]
        for line in element_lines(element):
            # Normalizing the coordinate order deduplicates relation members that repeat ways.
            signature = line.normalize().wkb
            if signature not in group["lines"]:
                group["lines"][signature] = line
                group["types"][waterway_type] += 1

    features: list[dict[str, Any]] = []
    for canonical_name, group in sorted(groups.items()):
        geometry = merge_lines(list(group["lines"].values()))
        if geometry is None:
            continue

        # Prefer the dominant tag, with a stable river/canal/stream tie-break order.
        type_counts: Counter[str] = group["types"]
        chosen_type = min(
            type_counts,
            key=lambda item: (-type_counts[item], WATERWAY_PRIORITY[item]),
        )
        features.append(
            {
                "type": "Feature",
                "geometry": mapping(geometry),
                "properties": {
                    "name": canonical_name,
                    "waterway": chosen_type,
                    "waterway_type": chosen_type,
                    "length_km": round(geometry_length_km(geometry), 3),
                    # No authoritative basin boundary was queried, so do not infer a DAS name.
                    "das_region": None,
                },
            }
        )
    return features


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="GeoJSON output path")
    parser.add_argument("--timeout", type=int, default=240, help="HTTP timeout in seconds")
    parser.add_argument("--retries", type=int, default=3, help="Number of Overpass attempts")
    parser.add_argument("--endpoint", default=OVERPASS_URL, help="Overpass API interpreter URL")
    parser.add_argument("--verbose", action="store_true", help="Print matched raw OSM names and tags")
    args = parser.parse_args()

    try:
        response = fetch_overpass(args.endpoint, args.timeout, args.retries)
        if args.verbose:
            for element in response["elements"]:
                tags = element.get("tags") or {}
                if re.search(r"cikarang|cbl", str(tags.get("name", "")), re.IGNORECASE):
                    bounds = [line.bounds for line in element_lines(element)]
                    print(
                        f"OSM {element.get('type')} {element.get('id')} {tags.get('name')} "
                        f"[waterway={tags.get('waterway', '')}] bounds={bounds}"
                    )
        features = collect_features(response["elements"])
        if not features:
            raise RuntimeError("No matching named waterways were returned; output was not changed")

        output = {
            "type": "FeatureCollection",
            "name": "Jaringan sungai dan kanal Jabodetabek",
            "attribution": "© OpenStreetMap contributors",
            "license": "ODbL-1.0",
            "source": OVERPASS_URL,
            "osm_base_timestamp": response.get("osm3s", {}).get("timestamp_osm_base"),
            "features": features,
        }
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (OSError, RuntimeError, ValueError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    print(f"Saved {len(features)} merged waterways to {args.output}")
    found_names = {feature["properties"]["name"] for feature in features}
    for missing_name in sorted(EXPECTED_NAMES - found_names):
        print(f"  No matching OSM geometry found for {missing_name}", file=sys.stderr)
    for feature in features:
        properties = feature["properties"]
        print(
            f"  {properties['name']}: {properties['waterway']}, "
            f"{properties['length_km']:.3f} km"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
