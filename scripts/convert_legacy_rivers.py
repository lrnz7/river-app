import json
import math
from pathlib import Path

# Path file input (legacy QGIS) dan output (aplikasi utama)
ROOT_DIR = Path(__file__).resolve().parent.parent
INPUT_FILE = ROOT_DIR / "river.geojson"
OUTPUT_FILE = ROOT_DIR / "data" / "jabodetabek_rivers.geojson"

def haversine_km(lon1, lat1, lon2, lat2):
    """Menghitung jarak akurat dalam kilometer antara dua koordinat GPS."""
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)

    a = math.sin(dphi / 2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2)**2
    return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1 - a))

def calculate_geometry_length(geometry):
    """Menghitung total panjang LineString atau MultiLineString."""
    geom_type = geometry.get("type")
    coords = geometry.get("coordinates", [])
    total_km = 0.0

    if geom_type == "LineString":
        for i in range(len(coords) - 1):
            total_km += haversine_km(coords[i][0], coords[i][1], coords[i+1][0], coords[i+1][1])
    elif geom_type == "MultiLineString":
        for line in coords:
            for i in range(len(line) - 1):
                total_km += haversine_km(line[i][0], line[i][1], line[i+1][0], line[i+1][1])

    return round(total_km, 2)

def clean_rivers():
    if not INPUT_FILE.exists():
        print(f"Error: File {INPUT_FILE} tidak ditemukan.")
        return

    with open(INPUT_FILE, "r", encoding="utf-8") as f:
        raw_data = json.load(f)

    cleaned_features = []

    for idx, feat in enumerate(raw_data.get("features", []), start=1):
        geom = feat.get("geometry")
        if not geom or geom.get("type") not in ("LineString", "MultiLineString"):
            continue

        props = feat.get("properties") or {}

        # Ambil nama sungai dari berbagai kemungkinan kolom bawaan QGIS/OSM
        name = (
            props.get("name")
            or props.get("NAMOBJ")
            or props.get("nama")
            or "Sungai Tanpa Nama"
        )

        # Keep only the three renderer classes; unknown QGIS classifications fall back by name.
        raw_type = str(props.get("waterway") or props.get("waterway_type") or props.get("fclass") or "").lower()
        if raw_type not in {"river", "canal", "stream"}:
            raw_type = "canal" if any(word in str(name).lower() for word in ("kanal", "saluran", "kalimalang")) else "river"

        # Hitung panjang otomatis
        length_km = calculate_geometry_length(geom)

        cleaned_features.append({
            "type": "Feature",
            "properties": {
                "id": props.get("id") or props.get("@id") or idx,
                "name": str(name).strip(),
                "waterway_type": raw_type,
                "length_km": length_km
            },
            "geometry": geom
        })

    output_geojson = {
        "type": "FeatureCollection",
        "features": cleaned_features
    }

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        # separators=(',', ':') membuang spasi kosong biar ukuran file super kecil
        json.dump(output_geojson, f, ensure_ascii=False, separators=(",", ":"))

    old_size = INPUT_FILE.stat().st_size / (1024 * 1024)
    new_size = OUTPUT_FILE.stat().st_size / (1024 * 1024)
    print(f"Selesai! {len(cleaned_features)} ruas sungai berhasil dikonversi.")
    print(f"Ukuran file turun dari {old_size:.2f} MB -> {new_size:.2f} MB")

if __name__ == "__main__":
    clean_rivers()
