# Repository Guidelines

## Project Structure

This repository is a static Leaflet map for rivers and administrative areas in Jabodetabekjur. The app entry point is `index.html`; interaction and data loading live in `main.js`; layout and map styling are in `style.css`. `river.geojson` contains river features, and `IDN_adm_2_kabkota.json` contains kabupaten/kota boundaries. `river.geojson.qgz` is the QGIS project used to work with river data. There is no separate test or source directory.

## Development

Serve the repository over HTTP so browser `fetch()` can load the GeoJSON files:

```powershell
py -m http.server 8000
```

Open `http://localhost:8000` in a browser. This project has no package manager, build step, or automated test command. For a quick check, confirm the map and both datasets load, search for a river, toggle administrative boundaries, select a feature, and close the detail panel. Inspect the browser console for load or runtime errors.

## Coding Style

Keep the existing plain HTML, CSS, and JavaScript structure. Use two spaces for indentation, semicolons in JavaScript, and single quotes for JavaScript strings. Use descriptive lower camel case for variables and functions (for example, `selectedRiverLayer` and `showDetailPanel`); use kebab case for CSS classes and IDs (for example, `.search-container` and `#detail-panel`). Keep map data in GeoJSON files rather than embedding large datasets in application code.

## Data and Configuration

The map loads Leaflet and Turf from public CDNs and expects the GeoJSON files at the repository root. Preserve those paths or update the loaders in `main.js` when relocating data. Review GeoJSON edits in a map or GIS tool and keep the QGIS project aligned with river dataset changes. Do not commit credentials or local environment files.

## Commits and Pull Requests

Recent history uses short imperative summaries, sometimes with conventional prefixes such as `feat(map):`. Keep commits focused and summaries concise. A pull request should describe the user-visible change, list affected data or files, and include screenshots for interface changes. For map or dataset changes, state how the relevant features were checked in a browser.

## GIS & Leaflet Anti-Slop Rules
- Never alter or truncate raw `.geojson` coordinate arrays unless explicitly instructed.
- Map UI overlays (floating sidebars, layer controls, legends, and popups) must use a sharp, cartographic/technical aesthetic—no bloated white SaaS cards or generic drop-shadows covering the map canvas.
- Always include color-coded hydrological hierarchy (e.g., main river stem vs. tributaries/canals) in map legends and line weights.
- River lines should follow the natural sinuosity of the waterway; avoid straight-line shortcuts or artificial angularity unless the river is channeled or engineered.
- When selecting or highlighting a river feature in the map, use a visually distinct, non-distracting highlight (e.g., halo effect, bold stroke with opacity) rather than relying on browser-default pointer outlines or unclear emphasis.
- When styling river lines, use a subtle halo or outline (e.g., rgba(0, 0, 0, 0.3)) to increase legibility against the basemap without obscuring the primary stroke or coordinate data.
- Avoid embedding large GeoJSON geometries directly in the main JS bundle; keep spatial data in `.geojson` files and load them via `fetch`.
- Do not overwrite, reproject, or "straighten" river geometries unless the user explicitly requests a cartographic simplification; preserve the coordinate accuracy from the source GeoJSON.
- Always include a legend and clear layer control that distinguish between river networks, canals, and administrative boundaries.
- Keep map controls and data panels minimal and compact, with sharp, technical styling, to avoid obscuring the map canvas.
- Do not modify coordinate arrays (e.g., by removing vertices or segmenting lines) unless the user explicitly requests such edits.
- Maintain smooth, continuous river geometries; avoid creating sharp angles or "chords" unless the river is known to be channeled or straightened in that segment.
- Use a crisp, technical visual hierarchy for Leaflet layers: primary rivers bold with halo, secondary rivers medium weight, canals as thin lines, and administrative boundaries as faint fills or thin outlines.


## OSM & GeoJSON Spatial Pipeline Rules
- **Never hallucinate coordinates:** Whenever asked to add, update, or refine river/canal geometries from OpenStreetMap (OSM), ALWAYS write and execute a Python script querying the Overpass API (`https://overpass-api.de/api/interpreter`).
- **Required OSM Tags:** Query `way["waterway"~"river|canal"]` and `relation["waterway"~"river|canal"]` within the Jabodetabek bounding box (`-6.75, 106.45, -5.95, 107.30`) or filter by exact `name` regex.
- **Geometry Cleaning:** Merge fragmented OSM ways sharing the same river name into unified `MultiLineString` or `LineString` features, standardize property keys (`name`, `waterway_type`, `length_km`, `das_region`), and simplify geometry tolerance (`0.0001` degrees via Shapely) so Leaflet renders smoothly without lag.
- **Script Organization:** Store all OSM fetcher/cleaner scripts inside a `scripts/` directory so data updates remain reproducible.