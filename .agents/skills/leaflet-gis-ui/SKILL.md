---
name: leaflet-gis-ui
description: >-
  Google Maps-grade Web GIS and Leaflet.js interface skill with zero AI slop. Enforces solid
  high-contrast surfaces, floating omnibox search, horizontal quick-filter chips, slide-out
  feature detail sheets, thumbnail basemap switcher, fractional smooth zoom physics, and
  sidebar-aware camera transitions. Use whenever building or redesigning map interfaces in
  river-app.
---

# Google Maps-Grade Web GIS Guidelines (Zero AI Slop)

Build an interactive spatial tool with the tactile responsiveness, layout discipline, and visual clarity of Google Maps—never a generic AI-generated dashboard.

## 1. Strict Anti-Slop Ban List
- **NO Glassmorphism:** Never use `backdrop-filter: blur()` on map panels. Use crisp, solid surfaces (`#FFFFFF` in light mode, `#181A1F` in dark mode) with `1px solid #E2E8F0` borders and clean elevation shadows (`0 2px 6px rgba(0, 0, 0, 0.16)`).
- **NO AI Color Tropes:** Zero purple/violet/lavender accents, zero neon glow box-shadows, zero decorative gradient headers. Use cartographic blues/teals for waterways, high-contrast crimson/amber for monitoring nodes and KRL lines, and neutral slate inks.
- **NO Fake Data or Filler Copy:** Never invent hydrological stats, fake water levels, or buzzword descriptions. Display only real GeoJSON attributes, exact coordinates, and factual counts.
- **Typography:** Use clean humanist/geometric sans (`Plus Jakarta Sans`, `DM Sans`, or system-ui—never Inter or Geist) and enforce `font-variant-numeric: tabular-nums` on all coordinates, distances, and feature counts.

## 2. Google Maps Spatial Layout
1. **Edge-to-Edge Map Canvas:** `#map` fills `100vw` by `100dvh` (`position: fixed; inset: 0`). Remove the full-width top header bar completely.
2. **Floating Top-Left Omnibox (`width: 376px` on desktop, `calc(100vw - 24px)` on mobile):**
   - Single elevated search container (`height: 48px`, `border-radius: 8px`) housing a layer-drawer toggle button on the left, live instant search input (`Cari sungai, kanal, bendung, atau wilayah...`), and a clear (`×`) button when active.
   - Typing filters rivers, monitoring nodes, and districts in real time inside an attached dropdown list (`max-height: 320px`). Hovering a search result previews/highlights the geometry on the map; clicking flies directly to it.
3. **Horizontal Quick-Filter Chips (Top Bar beside Omnibox):**
   - Floating row of compact pill toggles (`border-radius: 9999px`, `height: 34px`) right next to the Omnibox on desktop (and horizontally scrollable below it on mobile) for instant 1-click layer control with live counts:
     - `Alur Sungai`, `Kanal`, `Rel KRL`, `Bendung / Pintu Air`, `Confluence`, `Batas Wilayah`.
   - Active chips invert to solid dark ink/primary accent; inactive chips stay crisp white with subtle border.
4. **Slide-Out Left Feature Detail Sheet (`width: 376px`):**
   - Clicking any river segment, KRL line, or monitoring node (e.g., Bendung Bekasi, Pos Depok) smoothly slides open a Google Maps-style left detail sheet (`transform: translateX(0)`, `240ms cubic-bezier(0.2, 0, 0, 1)`), replacing cramped Leaflet default popups.
   - Displays: Feature Name (`h2`), Category Badge (`Sungai Utama` / `Kanal` / `Bendung`), Administrative Region, exact Latitude/Longitude (`tabular-nums`), and action buttons: **Zoom ke Objek**, **Salin Koordinat** (with instant inline `"Tersalin"` feedback), and **Buka di Google Maps** (`https://www.google.com/maps?q=lat,lng`).
   - Includes a clean close (`×`) button that clears the active selection highlight.
5. **Bottom-Left Basemap Thumbnail Switcher:**
   - Replace plain radio inputs with a compact square map-layer preview card (`64x64px`, `border-radius: 8px`, `2px solid #FFFFFF` border + shadow) in the bottom-left corner—just like Google Maps' Layers widget.
   - Hovering or clicking expands a horizontal tray of 3 visual basemap tiles: **Peta Bersih** (CartoDB Positron), **Satelit** (Esri World Imagery), and **Mode Gelap** (CartoDB Dark Matter).
6. **Bottom-Right Navigation Cluster:**
   - Stacked rounded controls (`border-radius: 8px`): **Lokasi Saya** (`navigator.geolocation` button), **Reset Jabodetabek** extent button, and stacked `+ / -` zoom buttons, paired with a clean metric scale bar (`L.control.scale({ imperial: false })`).

## 3. Dynamic Map Physics & Micro-Interactions
- **Fluid Fractional Zoom:** Initialize Leaflet with `zoomSnap: 0.25`, `zoomDelta: 0.5`, and `wheelPxPerZoomLevel: 90` so scroll-wheel zooming glides smoothly like Google Maps instead of snapping harshly.
- **Sidebar-Aware Camera Flight:** Always use `map.flyToBounds(bounds, { paddingTopLeft: [416, 48], paddingBottomRight: [48, 48], duration: 0.8 })` when a desktop left sheet/omnibox is open so the target river or node centers cleanly in the visible map area rather than hiding behind the panel.
- **Tactile Polyline & Marker Hover:** Hovering a river segment increases `weight` by `+2.5px`, shifts stroke color to high-contrast highlight, calls `layer.bringToFront()`, and displays a lightweight cursor-following tooltip with the river name.
