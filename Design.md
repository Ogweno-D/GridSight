# GridSight AI — Design Specification (`DESIGN.md`)
**Event:** Norrsken Nairobi Fixathon (Track 01: Energy)  
**Target:** 16:9 Widescreen Live Projector Demo

---

### 1. COLOR PALETTE & TYPOGRAPHY
- **Typography:**
  - **Primary Sans:** `Lexend Deca` (Google Fonts: `400, 500, 600, 700`) for all headings, UI controls, cards, and body text.
  - **Tabular Numbers:** `tabular-nums` (`JetBrains Mono` or `font-mono tabular-nums`) on all kW loads, elevation meters, population density figures, and composite scores (`0–100`) so numbers never jitter when sliders move.
- **Surfaces & Borders (Organic Clean-Energy Cream):**
  - **Base Canvas:** Warm Cream (`#FAF8F2`)
  - **Elevated Cards & Floating Drawers:** Soft Sand/Cream (`#F3EFE6` or `#FAF8F2/95` with `backdrop-blur-md`)
  - **Subtle Dividers & Borders:** Warm Stone (`#E2DDD0`)
- **Brand & Semantic Accents (Forest & Emerald Energy):**
  - **Primary Dark Text / Headings:** Deep Forest Green (`#064E3B`)
  - **Secondary Muted Text:** Moss Slate (`#3F5249`)
  - **Primary CTA / Active Toggles / Clean Surplus:** Forest Green (`#15803D`) & Electric Emerald (`#10B981`)
  - **Modelled Telemetry Badges & Target Compute Line:** Warm Amber (`#D97706` text / `#FEF3C7` pill fill)
  - **Community Power Demand Curve:** River Sky Blue (`#0284C7` / `#38BDF8`)
  - **Failed Hard Feasibility Gates:** Crisp Coral Red (`#E11D48` text / `#FFE4E6` alert fill)

---

### 2. VIEW 1: LANDING HOMEPAGE (`view === "home"`, Default on Load)
A clean, high-contrast editorial hero screen on `#FAF8F2` cream that frames the thesis before entering the map:
- **Top Minimal Bar:** Topographic grid logo mark + **"GridSight AI"** wordmark + badge `"Norrsken Nairobi Fixathon • Energy Track"`.
- **Center Hero Block:**
  - **Headline (`Lexend Deca` 700, `#064E3B`):** *"Turning Stranded Clean Energy into Sovereign AI Compute."*
  - **Subheadline (`#3F5249`):** *"GridSight AI matches Kenya's off-peak small hydro and solar mini-grids with local AI inference data centres—keeping regulated data domestic while lowering last-mile electrification costs for underserved communities."*
  - **3 Proof Metric Pills (on `#F3EFE6` cards with `#E2DDD0` borders):**
    1. **`533 kW+` Gitugu Proof Model** *(Hydrobox + Gridless precedent, Murang'a)*
    2. **Sovereign Local Inference** *(Restricted cross-border data kept in Kenya)*
    3. **`0ms` Spatial Decision Engine** *(Topography, neglect & hourly load matching)*
  - **Primary Action Button:** Large `#15803D` (hover `#166534`) button with white text: **"Launch Spatial Matchmaker →"** (transitions smoothly to `view === "app"`).

---

### 3. VIEW 2: FULL-SCREEN TOPOGRAPHIC COMMAND WORKSPACE (`view === "app"`)

#### A. Floating Top Navigation Bar (`h-14`, `z-[1000]`)
- **Left:** Logo mark + **"GridSight AI"** + compact **"Home"** button (returns to landing hero).
- **Center:** Segmented pill toggle (`#F3EFE6` track, `#15803D` active pill with white text): **"Surplus Energy Sites"** vs. **"New Investment Sites"**.
- **Right:** Live engine status pill (`"Deterministic Spatial Engine • 0ms"` in emerald) + **"Reset Weights"** text button.

#### B. Full-Bleed Center Canvas (`w-screen h-screen`)
- Full-screen **OpenTopoMap** terrain view of Kenya (`[-0.5, 37.5]`, zoom `6`) so elevation contours and river valleys are clearly visible.
- **Custom Map Pins with Score Callouts:**
  - **#1 Ranked Passed Site:** Pulsing forest-emerald ring (`#15803D` / `#10B981`) with score callout.
  - **Viable Alternative Sites:** Steady emerald/amber pins.
  - **Gate-Failed Sites:** Muted coral red pins (`#E11D48`).
- **Floating Bottom-Left Map Legend:** Compact `#FAF8F2/95` card explaining pin states and highland free-air cooling elevation zones (`>1,500m`).

#### C. Collapsible Left Control Drawer (`w-[340px]`, `fixed left-4 top-16 bottom-4 z-[1000]`)
- **Floating Toggle Button (Top-Left when closed or open):** Pill button (`#FAF8F2` with `#E2DDD0` border, `SlidersHorizontal` icon + **"Weights & Gates"**) plus an `X` close button inside the drawer header.
- **Hard Constraints Card (`#F3EFE6`):**
  - `Target Compute Load` slider (`100 kW – 5,000 kW`, tabular readout)
  - `Max Population Density` slider (`500 – 6,000 /km²`, tabular readout)
- **5 Priority Weight Sliders (`0–100%`):**
  - **Renewable Surplus**, **Energy Neglect & Rationing**, **Local Jobs & Equity**, **Fibre & Grid**, and **Topography & Cooling**.
- **Live Ranked Shortlist:** Scrollable site cards showing rank (`#1`, `#2`, `#3`), site & county name, density tag (`/km²`), score pill (`0–100`), and green check or red gate-failure tag.

#### D. Collapsible Right Intelligence Drawer (`w-[420px]`, `fixed right-4 top-16 bottom-4 z-[1000]`)
- **Floating Toggle Button (Top-Right):** Pill button (`#FAF8F2` with `#E2DDD0` border, `PanelRight` icon + **"Site Intelligence"**) plus an `X` close button inside the drawer header.
- **Site Hero Header:** Site title (`#064E3B`), county + mode tag, large `#15803D` Composite Score badge (`0–100`), and 4-stat micro-grid (`Elevation m`, `Slope °`, `Density /km²`, `Fibre km`).
- **Gate & Telemetry Strip:** Full-width emerald pass or coral failure banner, followed by compact **`Confirmed`** (forest green) vs. **`Modelled`** (warm amber) trust pills.
- **24-Hour Surplus Chart Card:** Clean Recharts area chart contrasting emerald generation (`#10B981`) against sky-blue community demand (`#0284C7`) with a dashed amber `ReferenceLine` at `y = targetLoadKw`.
- **Spatial Decision Agent Feed (5 Structured Cards on `#F3EFE6`):**
  1. **Weight Trade-Off Trace**
  2. **Topography, Cooling & Land-Density Buffer**
  3. **Time-of-Day Workload Schedule**
  4. **Community & Jobs Impact**
  5. **Regulatory & Data Governance Flags** (using *"restricted"*, never *"illegal"*, for cross-border data rules)
