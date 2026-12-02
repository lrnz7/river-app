---
name: design-taste-frontend
description: >-
  Anti-slop frontend design skill. Enforces clean visual hierarchy, deliberate typography,
  equal container edges, restrained color systems, purposeful micro-interactions, and high
  accessibility across static HTML/CSS, Tailwind, and interactive web applications. Use this
  whenever building, redesigning, polishing, or reviewing any web UI or when a page looks
  generic, templated, or "AI-made".
---

# Anti-Slop Frontend Guidelines

Build interfaces that look engineered for the specific product—never generic, templated, or cluttered with decorative AI filler.

## 1. Detect Context First: App/GIS Dashboard vs. Marketing Page
Before changing layout structure, identify what you are building:
- **Interactive Web App / GIS Map / Dashboard (e.g., Leaflet maps, ERP, POS, admin panels):**
  - Keep the full-viewport (`100vh` / `100dvh`) workspace layout intact. Do NOT convert the app into a scrolling multi-section landing page.
  - Preserve map controls, layer toggles, legends, coordinate readouts, data tables, and status badges/pills when they carry operational data.
  - Focus improvements on panel hierarchy, spacing consistency, crisp contrast, clean typography, and non-intrusive floating/docked controls.
- **Marketing / Company / Landing Page:**
  - Keep sections distinct with generous vertical breathing room (one clear focal idea per screen height) and one primary call-to-action per screen.
  - Show real product UI or real domain visuals instead of abstract decorative blobs.

## 2. Core Visual & Layout Rules
1. **Equal Edges & Grid Alignment:** Every container, card, navbar, and panel must align strictly to shared grid edges. Never leave elements awkwardly staggered or overflowing horizontally at 1440px, 1024px, 768px, 390px, or 320px.
2. **Restrained Color Palette:** Use one cohesive system (1 primary background surface, 1 elevated surface, 1 primary ink, 1 muted ink, and 1–2 functional accents). Never use generic purple/violet/lavender AI gradients or neon glow effects unless explicitly requested.
3. **Typography Hierarchy:** Use a clear, limited type scale (maximum 4–5 distinct sizes) and at most 2 font weights (Regular + Medium/Semibold/Bold) per component group. Ensure high text contrast (WCAG AA minimum) against map tiles, cards, and backgrounds.
4. **Flat & Purposeful Surfaces:** Avoid heavy drop shadows, thick borders everywhere, glassmorphism blur stacked on blur, or unnecessary divider lines. Use subtle 1px borders (`border-slate-200` / `border-white/10`) or tonal surface shifts to separate panels.
5. **Shallow Nesting:** Keep card and panel structures at most 2 boxes deep. Do not wrap a card inside another bordered box inside another container.

## 3. Motion & Interaction Rules
- **Quiet Micro-Interactions:** Buttons and interactive controls respond crisply on hover and press (`translateY` 1–2px or subtle background shift). Never apply 3D card tilt, auto-playing carousels, or random blinking elements.
- **No Scroll-Jacking or Heavy Scroll Fade-Ins:** Never hide core content behind scroll-triggered opacity fade-ins or parallax text. Respect `prefers-reduced-motion`.
- **Touch & Keyboard Accessibility:** Every interactive control, toggle, and button outside running text must have a minimum 44x44px hit target (or clean >=8px spacing in dense toolbars), visible `:focus-visible` rings, proper `<label>` / `aria-label` attributes, and logical heading order (`h1` -> `h2` -> `h3`).

## 4. Copy & Content Discipline
- **Direct, Concrete Copy:** Headings name exact functions, datasets, or locations. Buttons use clear verb + object labels (e.g., "Filter Sungai", "Reset Peta", "Export GeoJSON") rather than vague filler.
- **Zero AI Slop:** Never use buzzword filler ("seamless", "revolutionize", "unleash", "next-gen", "delve", "elevate"), fake testimonials, placeholder "Lorem ipsum", or decorative captions explaining obvious UI controls.
