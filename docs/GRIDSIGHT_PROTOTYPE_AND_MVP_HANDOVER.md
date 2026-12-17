# GridSight AI: Prototype and MVP Handover

| | |
|---|---|
| **Purpose** | Record what the hackathon prototype actually does, how it works and where its limits are, then define a commercially viable MVP, its architecture and its roadmap. |
| **Status** | Draft for founding-team review. The prototype sections describe the code; the MVP sections are proposals, not decisions. |
| **Date** | 2026-12-16 |
| **Branch** | `feat/3d-simulation`, documented at commit `c0fa242` |
| **Readers** | Founding team, future engineers, product managers, technical investors |
| **Companion** | [GRIDSIGHT_MVP_FEATURE_BACKLOG.md](GRIDSIGHT_MVP_FEATURE_BACKLOG.md), the implementation checklist for Section 10 |

**Conventions used in this document**

- `path:line` references point to files at commit `c0fa242`. Line numbers will drift as the code changes.
- **Feature status labels** (Section 3):
  - **Functional**: the feature works in the browser as described.
  - **Modelled**: it runs on prototype calculations or modelled inputs, not measured data.
  - **Illustrative**: it exists only to demonstrate an idea and carries no data.
- **Data classifications** (Section 5):
  - **Verified**: independently confirmed against a recorded source.
  - **Modelled**: produced by a calculation or a team estimate.
  - **Assumption**: a hand-set parameter or index with no recorded derivation.
  - **Illustrative**: demonstration-only.
- **[source needed]** marks a place where a figure or claim would need a citation before external use. This document contains no market-size figures.
- **Unclear** marks something the code does not settle. It is not a guess.

## Table of contents

1. [Product Overview](#1-product-overview)
2. [Problem and Market Context](#2-problem-and-market-context)
3. [Current Prototype Features](#3-current-prototype-features)
4. [Technical Architecture](#4-technical-architecture)
5. [Data Model](#5-data-model)
6. [Scoring and Feasibility Logic](#6-scoring-and-feasibility-logic)
7. [User Journeys](#7-user-journeys)
8. [Community Impact Model](#8-community-impact-model)
9. [Prototype Limitations](#9-prototype-limitations)
10. [Actual MVP Definition](#10-actual-mvp-definition)
11. [Recommended Product Architecture for the MVP](#11-recommended-product-architecture-for-the-mvp)
12. [Development Roadmap](#12-development-roadmap)
13. [Open Questions and Decisions](#13-open-questions-and-decisions)
- [Appendix A: Glossary](#appendix-a-glossary)
- [Appendix B: How to run the project](#appendix-b-how-to-run-the-project)
- [Appendix C: How the figures in this document were checked](#appendix-c-how-the-figures-in-this-document-were-checked)

---

## 1. Product Overview

### 1.1 What GridSight AI is

GridSight AI is a browser-based geospatial decision-support prototype. It screens candidate locations in Kenya for small AI inference facilities powered by renewable energy. The app header calls it a "Distributed Clean-Energy AI Inference Matchmaker — Kenya" (`src/main.tsx:40`). The team reports that the prototype won 1st runner-up at the Norrsken Nairobi Fixathon.

The prototype combines:

- a dataset of six candidate sites (`src/data/sites.ts`);
- a deterministic engine that applies three hard gates and a weighted multi-criteria score (`src/lib/`);
- an interactive Leaflet map, ranked candidate cards and a site detail drawer with a 24-hour energy chart;
- a template-based "Deterministic Decision Agent" that explains the current results in text;
- "Ask GridSight", a local, rule-based assistant that answers questions about the dashboard and can change its settings;
- a conceptual three.js 3D simulation with a Community Impact layer and a guided walkthrough, "See GridSight in Action".

Everything runs in the browser. There is no backend, no database, no user account and no live data feed.

### 1.2 The problem

Renewable generators, especially mini-grids and small hydro plants, can produce more electricity than local demand uses at some hours. That extra output may go unused [source needed]. Demand for AI inference, the running of trained models to answer requests, is growing [source needed], and some inference workloads can run close to where the energy is produced. Matching the two is hard. The relevant information covers generation profiles, community demand, population density, terrain, fibre connectivity and grid infrastructure. It is scattered across organisations and formats, and combining it usually takes geospatial and energy expertise.

### 1.3 Why it matters in Kenya and Africa (qualitative)

- Kenya's electricity mix includes a large share of renewable generation, including geothermal, hydro, wind and solar [source needed for any share or capacity figure].
- Rural energy access and supply reliability remain uneven. Mini-grid and off-grid programmes serve communities beyond the main grid [source needed]. One prototype site name refers to the KOSAP programme, but the code holds no programme data.
- Fibre backbone coverage has expanded, but the last-mile distance to fibre still varies widely between sites [source needed].
- Local compute capacity could support the digital economy and keep some data processing in the country [source needed]. Any data-residency benefit needs legal review (Section 13).
- A paying compute customer could, in principle, add revenue for renewable projects that serve communities. That revenue might support maintenance and reliability. This is a hypothesis to test, not an established outcome (Section 2.2).

### 1.4 Intended users

The README names "renewable developers, investors and planners" (`README.md:3`). This document uses five personas:

| Persona | What they want from GridSight |
|---|---|
| Energy producer (mini-grid or IPP operator) | Find out whether its generation could serve a compute customer after community demand, and what a facility would need |
| Data centre / edge compute developer | Shortlist sites where a given IT load passes power, terrain and density screens, with fibre nearby |
| Infrastructure investor | Compare sites on a consistent, explainable basis and see what is verified and what is not |
| Government or county planner | See where renewable surplus, energy need and community co-benefits overlap |
| Non-technical consultant or adviser | Get plain-language explanations without geospatial or energy-modelling expertise |

### 1.5 Proposed solution

A screening and assessment platform with these parts:

1. It ingests site-level energy, demographic, terrain and infrastructure data, with provenance recorded.
2. It applies transparent hard gates and a configurable, explainable score.
3. It lets users compare sites, save assessments and export reports.
4. It explains results in plain language and is honest about uncertainty.

The prototype demonstrates steps 2 to 4 on hand-entered data. The MVP must make step 1 real (Section 10).

### 1.6 Value proposition

| User | Value today (prototype) | Value targeted (MVP) |
|---|---|---|
| Energy producer | Shows how surplus compares with a chosen IT load, and the hours when modelled generation covers community demand plus that load | Assessment based on its own metered data, under a data-sharing agreement |
| Compute developer | One screen with gates, a score, a map and per-site details | Saved, comparable assessments and exportable diligence reports |
| Investor | Explainable score breakdown and confidence labels | Data provenance per field, a versioned methodology and an audit trail |
| Planner | Energy-need indices and Community Impact storytelling | Validated indicators and region-wide screening |
| Consultant | Plain-language assistant and walkthrough | Assistant grounded on verified data, with sources cited |

---

## 2. Problem and Market Context

### 2.1 How the pieces relate

```mermaid
flowchart LR
  Gen["Renewable generation: hydro, solar, geothermal"] --> Community["Community demand, served first"]
  Gen --> Surplus["Potential surplus, modelled and not contracted"]
  Surplus --> Inference["Local AI inference facility"]
  Fibre["Fibre and grid infrastructure"] --> Inference
  Inference --> Revenue["Possible revenue for the energy project, needs a power-purchase agreement"]
  Revenue --> Reliability["Possible support for maintenance and reliability"]
  Reliability --> Community
  Inference --> Local["Possible local jobs, suppliers and skills, needs commitments"]
  Investment["Local infrastructure investment"] --> Fibre
  Investment --> Gen
```

- **Renewable generation and potential surplus.** Generation that exceeds community demand and existing commitments at a given hour is *potential* surplus. It only becomes *available* power through dispatch rights, interconnection and a commercial agreement. The prototype keeps this distinction in its copy (`src/simulation/impact/benefits.ts:52`, `src/simulation/SimulationMetrics.tsx:82`).
- **Distributed AI inference data centres.** Inference can run in smaller, modular facilities. Some inference workloads can tolerate being shifted in time or location, so they may fit variable renewable supply. The prototype's "covered hours" are a workload-shifting hint (`src/lib/analysis.ts:19`). Which workloads tolerate this, and how much, is a market question [source needed].
- **Energy access.** The community comes first. A facility must never be modelled as taking power from households. The prototype enforces this in copy and in its scene logic (`src/simulation/impact/benefits.ts:112`, `src/simulation/story/script.ts:198`).
- **Local infrastructure investment.** Fibre routes and grid upgrades built for a facility *could* serve neighbours where shared access is agreed (`src/simulation/impact/benefits.ts:55-59`).
- **Community development.** Jobs, local procurement, training and economic activity are possible co-benefits. They depend on commitments that GridSight does not hold (Section 8).

### 2.2 Why renewables plus local AI inference could be a commercial opportunity (hypotheses)

These are hypotheses for Phases 5 and 6 to validate. They are not findings.

| # | Hypothesis | What would validate it |
|---|---|---|
| H1 | Some renewable producers have generation they cannot sell at some hours | Metered generation and dispatch data from partners [source needed] |
| H2 | Some inference workloads can use intermittent or time-shifted supply | Interviews with compute developers and workload profiling [source needed] |
| H3 | A site's fibre distance and terrain can be bridged at acceptable cost | Cost data from fibre operators and contractors [source needed] |
| H4 | Developers and investors will pay for faster, explainable screening with provenance | Pilot usage, letters of intent, pricing tests (Phase 6) |
| H5 | Community co-benefits can be committed contractually and measured | Partner agreements and community engagement (Section 8) |

**Counterpoints to test.** Intermittent supply versus 24/7 service expectations. Hardware, cooling and connectivity costs. Latency requirements. Regulation of electricity sale and of data centres. Community consent. Each of these appears in Section 13 as an open question. This document draws no conclusion on any of them.

---

## 3. Current Prototype Features

### 3.1 Main dashboard

- **What it does.** A single-page screening dashboard. A header holds the lens toggle, a link to the 3D simulation and a static "Prototype data confidence" badge. A left panel holds the site-analysis controls and the ranked candidates. The map sits in the centre and the site details on the right. A footer carries a disclaimer, and an "Ask GridSight" launcher opens the assistant.
- **How it works.** `src/main-entry.tsx:1` mounts `App` from `src/main.tsx`. `App` holds five pieces of React state: target IT load, density cap, weights, selected site and mode (`src/main.tsx:23`). It recomputes the ranking with `rankSites` whenever a control changes (`src/main.tsx:25`). The layout is responsive, with breakpoints at 1050 px and 700 px (`src/styles.css`).
- **Data consumed.** `sites` from `src/data/sites.ts`, `DEFAULT_SETTINGS` from `src/lib/dashboard.ts:14`.
- **What it displays.** Everything in 3.2 to 3.13. The footer reads: "Screening tool only — power availability, land, permits and interconnection require independent verification." (`src/main.tsx:40`).
- **Status.** Functional. The data behind it is Modelled or Illustrative.

### 3.2 Interactive geospatial map

- **What it does.** Shows the six sites as coloured markers on a Kenya map. Clicking a marker selects that site and opens a popup.
- **How it works.** `react-leaflet` `MapContainer` with `center={[-.5,37.5]}`, `zoom={6}` and `scrollWheelZoom` (`src/main.tsx:40`). The tile layer is configured as:
  - URL: `https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png`
  - attribution: `&copy; OpenStreetMap contributors, &copy; OpenTopoMap`

  Markers are `L.divIcon` dots coloured by `markerStatus` (`src/main.tsx:21`, `src/lib/dashboard.ts:21`):
  - red: "Fails gate";
  - green: "Passes screen", meaning the site passes and scores above 70;
  - amber: "Trade-offs", meaning the site passes and scores 70 or below.

  A CSS rule moves the zoom control below the map title bar (`src/styles.css:5`).
- **Data consumed.** `lat` and `lng` of each site, plus the engine result for its colour and popup.
- **What it displays.** Markers, a popup with the site name, `score/100` and either "passes screen" or the gate-failure reasons, and a three-colour legend.
- **Not present.** No base-layer switcher. No county boundaries. No fibre, grid or population layers. No clustering and no search. Marker positions are the only geospatial content; distances, slopes and densities are stored as numbers on each site record, not computed from geometry.
- **Status.** Functional. The coordinates are Illustrative (Section 5).

### 3.3 Surplus Energy Sites mode

- **What it does.** The default "lens" (`DEFAULT_SETTINGS.mode = 'surplus'`, `src/lib/dashboard.ts:14`), labelled "Surplus Energy Sites" and "existing energy lens" (`src/lib/dashboard.ts:4-5`).
- **How it works.** The composite score is multiplied by `site.modeFit.surplus / 100` (`src/lib/scoring.ts:39`). The lens changes nothing else: same data, same gates, same weights.
- **Data consumed.** `modeFit.surplus`, a hand-set percentage per site.
- **What it displays.** The header toggle is highlighted. Candidate cards show "existing energy lens".
- **Status.** Functional. The lens-fit values are Assumptions with no recorded derivation.

### 3.4 New Investment Sites mode

- **What it does.** The alternative lens, labelled "New Investment Sites" and "future investment lens".
- **How it works.** `rankSites` takes the surplus-lens score, which is already rounded, and rescales it by `modeFit.investment / modeFit.surplus`, rounding again (`src/lib/scoring.ts:45`). The net effect is blended score × `modeFit.investment / 100`, with two roundings. It does not model new generation, construction cost or any investment variable.
- **Data consumed.** `modeFit.investment`.
- **What it displays.** The same views as surplus mode, re-ranked. At default settings the order becomes Lodwar, Nanyuki, Kericho, Gitugu, then the two failing sites, Olkaria and Ruiru (Section 6.10).
- **Status.** Functional mechanics. The meaning of the lens is an Assumption; the code does not say what "investment fit" measures.

### 3.5 Compute-load selection

- **What it does.** The "Target AI compute load" slider sets the IT load: 100 to 5,000 kW in 100 kW steps, default 300 kW (`src/lib/dashboard.ts:9`, `src/lib/dashboard.ts:14`).
- **How it works.** The IT load feeds three calculations:
  1. the power gate: `surplus_kw < targetLoadKw` fails (`src/lib/feasibility.ts:8`);
  2. the renewable score, through facility demand = IT load × PUE 1.3 (`src/lib/scoring.ts:4-5`, `src/lib/scoring.ts:32`);
  3. covered hours: profile hours where generation ≥ community demand + IT load (`src/lib/analysis.ts:6`).

  The panel shows facility demand under the slider, with the note "IT load × PUE 1.3; power gate uses selected IT load".
- **Data consumed.** `surplus_kw`, `profile` and `community_demand_kw`.
- **What it displays.** The kW value, the facility demand, and re-ranked cards, map and drawer.
- **Note.** The gate compares surplus with the IT load, not with facility demand. The assistant flags this: "The prototype gate does not check this." (`src/chat/replies.ts:228`). See Section 9.
- **Status.** Functional. PUE 1.3 is an Assumption.

### 3.6 Population-density filtering

- **What it does.** The "Max Population Density (people/km²)" slider: 500 to 6,000 in steps of 100, default 3,500 (`src/lib/dashboard.ts:10`, `src/lib/dashboard.ts:14`). It is labelled a "Land-buffer screening constraint".
- **How it works.** It is a hard gate, not a filter. A site fails when `population_density_km2 > maxPopDensity` (`src/lib/feasibility.ts:10`). Failing sites stay visible and rank below passing ones. Density also enters the spatial score through fixed bands that do not depend on the slider (Section 6.6).
- **Data consumed.** `population_density_km2`.
- **What it displays.** Pass or fail in the drawer banner, a "Density cap" metric, gate reasons, and the density on each candidate card.
- **Status.** Functional. The density values are Illustrative, Modelled or Pending verification, depending on the site.

### 3.7 Multi-criteria scoring engine

- **What it does.** Computes five factor scores, each from 0 to 100, and blends them with five weight sliders (0 to 100, auto-normalised). It then applies the lens fit.
- **How it works.** `scoreSite` and `spatialScore` in `src/lib/scoring.ts:16-41`. The exact formulas are in Section 6. The sliders are labelled from `FACTOR_LABELS` (`src/lib/dashboard.ts:6`).
- **Data consumed.** All numeric site fields except `lat`, `lng`, `generation_kw` and `community_demand_kw`. The last two are used elsewhere.
- **What it displays.** The composite score on cards, popups and the drawer. Factor scores appear in the drawer. A full breakdown is available through the assistant.
- **Status.** Functional. The formula constants are Assumptions.

### 3.8 Hard feasibility gates

- **What it does.** Three must-pass screens:
  - power: surplus ≥ IT load;
  - slope: ≤ 12°;
  - density: ≤ the cap.
- **How it works.** `evaluateFeasibility` (`src/lib/feasibility.ts:7-22`) returns three flags, a list of reasons and per-gate `checks` with the measured value, limit, unit and rule.
- **Data consumed.** `surplus_kw`, `slope_deg`, `population_density_km2`, and the two slider settings.
- **What it displays.** ✓ or ✕ for each gate and the reasons in the drawer, the marker colour, and "Screened pass" or "N gate issue(s)" on the cards.
- **Status.** Functional. The thresholds are prototype Assumptions. The code comment says "screening constraints, not engineering certification" (`src/lib/feasibility.ts:6`).

### 3.9 Site ranking

- **What it does.** Orders the candidates: passing sites first, then by score, highest first.
- **How it works.** `.sort((a,b)=>Number(b.feasible)-Number(a.feasible)||b.score-a.score)` (`src/lib/scoring.ts:46`). Equal scores keep the dataset order, because JavaScript's sort is stable. The cards list `ranked` in order, and clicking a card selects that site (`src/main.tsx:40`).
- **Data consumed.** Engine results.
- **What it displays.** The ranked cards. Each shows the name, county, density, score and gate status.
- **Status.** Functional.

### 3.10 Site Detail Drawer

- **What it does.** A right-hand panel for the selected site.
- **How it works.** `src/components/SiteDetailDrawer.tsx`. Its props come from `App`: the selected result, `runnerUpSite = ranked[1]` (`src/main.tsx:27`), the settings, and an `onAskAssistant` callback.
- **What it displays:**
  - the eyebrow "Selected site · {confidence}", then the name and county;
  - a gate banner, "All hard gates pass" or "Hard-gate failures", with ✓/✕ for each gate and the reasons;
  - twelve metrics: Composite score; Elevation / slope; Population density; Density cap; Target / surplus; Renewable capacity (`generation_kw`); Renewable / need / jobs; Infra / spatial; Spatial density score; Fibre distance; Runner-up; Data confidence;
  - the 24-hour energy chart (3.12);
  - the "Run Deterministic Decision Agent" button (3.11);
  - "Ask GridSight about {site}".
- **Quirk.** The runner-up is always the #2 site in the ranking. If the user selects the #2 site, the drawer names that same site as the runner-up. This was found by reading `src/main.tsx:27`; it is not covered by a test.
- **Status.** Functional.

### 3.11 Deterministic Decision Agent

- **What the code calls it.** The function is `runDecisionAgent` (`src/lib/analysis.ts:10`). The button reads "Run Deterministic Decision Agent" and its output is headed "Structured local analysis" (`src/components/SiteDetailDrawer.tsx:14`). The README calls it "an explicitly labelled deterministic offline analysis" (`README.md:17`).
- **How it "decides".** It does not rank, score or decide. It fills six text templates from engine results that already exist:

| Field | Content (from `src/lib/analysis.ts`) |
|---|---|
| reasoning (`:17`) | Score; whether all gates pass, with the reasons if not; whether density is within the cap |
| comparison (`:18`) | The runner-up (`ranked[1]`), its score and gate status |
| schedule (`:19`) | Covered hours (`coveredHours`, `:6`), with "Treat this as a workload-shifting hint, not a power commitment." |
| spatial (`:20`) | Spatial score, elevation, slope, density sub-score, and the strongest and weakest factor (`factorExtremes`, `:8`, unweighted factor scores) |
| risks (`:21`) | The confidence label, a fixed verification checklist, and the raw slider weights (not the normalised shares) |
| recommendation (`:22`) | Fixed text, the same for every site: "Retain community service commitments and local employment safeguards. Advance only sites that pass all power, slope and density gates after independent technical and regulatory diligence." |

- **Data consumed.** The selected and runner-up `SiteResult`s, the weights, the IT load and the density cap.
- **Status.** Functional (deterministic, offline, no network). Calling it an "Agent" overstates what it does; see Section 13.

### 3.12 Energy generation and demand charts

- **Drawer chart.** A Recharts `AreaChart` titled "24-hour energy profile" with the note "Modelled generation and demand; not a guarantee of available 24/7 power." (`src/components/SiteDetailDrawer.tsx:14`).
  - Its data has one row per hour: `generation` (the site's `profile[h]`), `demand` (the flat `community_demand_kw`) and `surplus = max(0, generation − demand)` (`src/components/SiteDetailDrawer.tsx:11`).
  - Only two series are drawn: "Renewable generation" and "Community demand". `surplus` is computed but not plotted. The X axis is hidden. A tooltip shows values on hover.
- **3D simulation capacity bar.** A CSS bar, `CapacityBar` (`src/simulation/SimulationMetrics.tsx:26-46`), splits `generation_kw` into four parts:
  - community demand;
  - compute load within the potential surplus;
  - remaining potential surplus;
  - capacity not counted as surplus = `max(0, generation_kw − community_demand_kw − surplus_kw)` (`src/simulation/model.ts:94`).

  It is tagged "Derived".
- **Data consumed.** `profile`, `community_demand_kw`, `generation_kw` and `surplus_kw`.
- **Important.** Profiles are three shared shapes (hydro, solar, geothermal). They are not scaled to each site's capacity (Section 5.3).
- **Status.** Functional rendering. The data is Modelled, and in shape Illustrative.

### 3.13 Chatbot ("Ask GridSight")

**Where and how.** A floating, non-modal dialog (`src/chat/ChatAssistant.tsx`). It opens from the "Ask GridSight" launcher or from the drawer's "Ask GridSight about …" button. It exists only on the dashboard, not on the 3D simulation page.

**Runs fully locally.** `createLocalProvider` (`src/chat/localProvider.ts:63`, id `local-deterministic`, label "GridSight local assistant (deterministic, offline)") parses messages with regular expressions in `src/chat/intents.ts` ("No network calls, no model", `src/chat/intents.ts:1`). It answers from `knowledge.ts` functions that re-run the existing engine.

There is no LLM, external API, SDK or key:
- `src/chat/assistant.test.ts:249-256` asserts that there is no LLM SDK dependency and no `fetch(`, `XMLHttpRequest`, `WebSocket` or API-key pattern in the source;
- the e2e script checks that answering makes no network requests.

A `ChatProvider` interface (`src/chat/types.ts:62`) is the seam for a future backend-hosted model.

**Inputs.** A `DashboardSnapshot`: the settings, all sites, the ranked results exactly as rendered, and the selected and runner-up IDs (`src/main.tsx:32`). The assistant changes the dashboard only through the dashboard's own setters (`src/main.tsx:33`, `src/chat/actions.ts:14`).

**How a message is routed** (`src/chat/localProvider.ts:66-133`), in order of precedence:
1. a command;
2. a "what if";
3. an unsupported-data topic, which is refused;
4. a glossary definition;
5. an unknown place;
6. a "sort by measure" request;
7. the highest-scoring topic.

**Topics (22)** (`src/chat/intents.ts:7-10`, patterns `:99-122`):

| Topic | Example trigger words | Answer |
|---|---|---|
| help | "help", "what can you do", "examples" | Capability list and suggestions |
| greeting | "hi", "hello", "jambo", "habari", "good morning" | Same as help, with a greeting |
| thanks | "thanks", "asante" | Short acknowledgement |
| settings | "current settings", "my weights", "filters" | Lens, IT load, facility demand, density cap, selected site and runner-up, weights with normalised shares |
| analysis | "full analysis", "decision agent", "risks", "next steps", "what should we verify" | Decision Agent output (3.11) |
| recommend | "recommend", "which site should", "best site", "suggest" | Refuses to recommend ("I can't make an investment recommendation…", `src/chat/replies.ts:388`) and lists up to three passing sites |
| compare | "compare", "vs", "versus", "better than" | Side-by-side table for 2–3 sites; more than three falls back to the ranking table |
| rankReason | "why … ranked/first/ahead" | Why a site holds its position: gates first, then score and lens fit |
| marker | "colour", "green", "red", "marker", "legend" | Marker rules and which sites have which colour |
| gates | "gate", "pass", "fail", "feasible", "constraints" | Per-gate checks, plus gate-fix buttons such as "Set IT load to 400 kW" |
| factor | "jobs", "employment", "energy need", "rationing" | Explains one factor score |
| score | "score", "weights", "formula", "factors" | Score build-up table: factor score, share and points, then the lens fit |
| schedule | "when", "hours", "overnight", "24/7", "profile" | Covered hours, profile peak and low |
| energy | "energy", "surplus", "solar", "capacity" | Capacity, surplus, demand, renewable share, profile range, power gate |
| compute | "compute", "IT load", "PUE", "GPUs", "data centre" | IT load, PUE, facility demand, largest IT load that passes per site, and a warning when facility demand exceeds surplus |
| density | "density", "population", "land buffer" | Density gate and density band |
| terrain | "slope", "elevation", "cooling", "terrain" | Slope gate and spatial score components |
| infrastructure | "fibre", "connectivity", "internet", "backhaul" | Fibre distance and infrastructure score |
| confidence | "confidence", "verified", "illustrative", "sources" | Confidence labels and their meanings (`src/chat/replies.ts:19-24`) |
| ranking | "rank", "list", "all sites", "top" | Ranking table |
| navigate | "where is", "how do I change/find" | Where a control is, with a "Go to …" button |
| overview | "suitable", "viable", "explain", "tell me about", "pros and cons" | Plain-language site summary |

**Commands (9)** (`src/chat/intents.ts:12-21`, parser `:197-227`). Each one applies immediately with an **Undo** button:

| Command | Example | Effect |
|---|---|---|
| select | "select Lodwar", "show me Olkaria on the map" | Selects the site and can scroll to the details or the map |
| mode | "switch to new investment sites" | Sets the lens |
| targetLoad | "set the load to 600 kW", "increase load by 200", "1.5 MW" | Sets the IT load, absolute or relative, in kW or MW |
| densityCap | "set the density cap to 4000" | Sets the cap, absolute or relative |
| weight | "set jobs weight to 40%" | Sets one weight |
| resetWeights | "reset weights" | Restores the default weights |
| resetAll | "reset", "back to defaults" | Restores `DEFAULT_SETTINGS` |
| reveal | "go to the map", "open the details" | Scrolls to and focuses a section: controls, weights, candidates, map or details |
| undo | "undo", "go back" | Reverts the last change; single level only (`src/chat/localProvider.ts:16`) |

Values snap to the slider ranges and steps, and the reply says so (`src/chat/localProvider.ts:34-45`).

**Other capabilities:**
- **"What if" questions** (`src/chat/intents.ts:229-243`). Hypothetical IT load, density cap, weight or lens values. The engine is re-run on a copy (`simulate`, `src/chat/knowledge.ts:25`) and the dashboard is not changed. An "Apply to dashboard" button is offered.
- **Measure rankings (9)** (`src/chat/knowledge.ts:87-98`). Sort by surplus, capacity, slope, elevation, density, fibre, renewable share, score or jobs index, with words such as "most", "lowest", "flattest", "closest".
- **Glossary (13)** (`src/chat/intents.ts:159-173`). PUE, IT load, facility demand, surplus, hard gates, density cap, lens, spatial score, composite score, confidence labels, energy need, runner-up, normalised weights.
- **Site references.** By alias: id, distinctive name words or county words, generated from the data (`src/chat/intents.ts:62-77`). By "top / #1", "runner-up / #2", "worst / last", "top two/three/four". By "this site" for the selection. By "it / that one" for the last site discussed.
- **Follow-ups.** "What about Ruiru?" keeps the previous topic (`src/chat/localProvider.ts:94`).
- **Refusals (8 categories)** (`src/chat/intents.ts:146-155`). Resource measurements, temperature or climate, cost or financial, latency, water/hazard/security, carbon, land ownership/tax/permits, job counts. The reply is "GridSight doesn't hold … data", with the closest signal it does hold (`src/chat/replies.ts:521-531`).
- **Unknown places.** Around 40 named towns, or a capitalised unknown word, get "I couldn't find … among GridSight's candidate sites" (`src/chat/intents.ts:157`, `:298-306`).
- **UI.** A context bar showing the selection and settings; a "Based on earlier settings" line on answers that are now stale; suggestion chips; "Clear conversation"; Esc to close; a full-width bottom sheet on phones; `role="log"` live region.

**Limits:**
- Regular-expression understanding. It is English only, apart from a few Swahili greetings and thanks. Unusual phrasing falls back to "I'm not sure how to answer that…".
- No memory beyond the session, and no saved history. Refreshing clears it. The conversation lives inside the `ChatAssistant` component. Opening the 3D page renders `SimulationPage` in place of the dashboard (`src/main.tsx:39-40`), which unmounts the assistant, so the conversation should also be cleared after a visit to the 3D page. This is inferred from the code and not covered by a test.
- It knows only the six sites in the snapshot and the engine. It has no external knowledge and cannot add sites or data.
- It cannot see or control the 3D simulation.
- It does not recommend investments.

**Status.** Functional (deterministic, offline). Its answers carry the same Modelled or Illustrative status as the data they quote.

### 3.14 3D infrastructure simulation, including "See GridSight in Action"

**Entry and loading.** The header link "3D Simulation" goes to `#/simulation` (`src/simulation/route.ts:6`). The page is code-split and lazy-loaded (`src/main.tsx:18`). It opens with the dashboard's settings and selected site, and it never writes back to them (`src/simulation/SimulationPage.tsx:48-52`).

**Controls** (`src/simulation/SimulationControls.tsx`):
- site selector;
- compute demand, using the same 100–5,000 kW slider limits;
- time of day, 0–23 h, default 12:00;
- generation switches: solar and hydro, plus geothermal for geothermal sites;
- layer switches: battery, community demand, scene labels, Community Impact;
- "Reset simulation";
- camera controls: zoom, rotate and reset buttons; drag, scroll or pinch; arrow keys when the scene has focus.

**Data layer.** `buildSimulation` (`src/simulation/model.ts:68-108`) re-runs `rankSites` with the dashboard's weights, lens and density cap, so the rank, gates and score match the dashboard. It derives:
- the hourly kW value;
- covered hours;
- `remainingKw = surplus_kw − itLoadKw` (`:83`);
- capacity not counted as surplus (`:94`);
- scene-only values.

The scene-only values are:
- battery state: charging if the hour has spare modelled generation, discharging if the hour is not covered (`:88-89`); GridSight holds no storage data;
- a module count of 1 to 5 (`:100`);
- 0–1 intensities for the flow animation.

Switching off the source behind the site's own profile creates a "Scenario" with zero generation and surplus, and the engine is re-run (`:65`). Switching off other sources changes no figures.

**Scene.** three.js with OrbitControls and CSS2DRenderer labels (`src/simulation/scene/createEnergyScene.ts`). It draws:
- terrain;
- vegetation;
- solar, hydro and geothermal plants;
- a substation;
- battery storage;
- a modular data centre;
- a fibre route;
- community buildings;
- animated energy and data flows.

It adapts to the device:
- the pixel ratio is capped (`:43`);
- if frames stay slower than about 30 fps, quality steps down: lower resolution, then no shadows, then on-demand drawing (`:199-227`);
- every GPU resource is released on exit (`:286-296`);
- without WebGL a fallback message appears and the figures still work (`src/simulation/EnergyInfrastructureScene.tsx`).

**Live figures panel** (`src/simulation/SimulationMetrics.tsx`):
- the gate checks, the rank, and the score;
- capacity, community demand, potential surplus, requested load, remaining surplus or shortfall, and fibre;
- the Community Impact count;
- the capacity bar;
- an hourly status;
- a "Simulated in the scene only" list.

Every figure carries a provenance tag: "Dataset · {confidence}", "Engine", "Your input", "Derived", "Scenario" or "Simulated". A "Verified" tag would appear only for `confidence === 'Confirmed'` (`src/simulation/SimulationMetrics.tsx:58`). No site has that label.

**"See GridSight in Action" walkthrough.**
- **Script.** `src/simulation/story/script.ts` is pure, with no three.js and no network. `buildStory` produces seven scenes: community, energy, analysis, build, operate, benefits and picture (`SCENE_ORDER`, `:35`). The beat IDs are listed in `BEATS` (`:19-30`).
- **Branching.** The story branches only on the engine verdict, `result.feasible` (`:80`):
  - *viable*: "Building it: a proposed scenario", then "How it runs", then "What could change for the community";
  - *blocked*: "Implementation on hold", then "Why it can't run here", then "The community, as it is today".
- **Blocked alternatives.** For a blocked site the script searches the slider steps for the highest IT load that passes (`:123`). It also looks for the best-ranked other site that passes (`:124`). These drive the "Replay at … kW" and "Replay with …" buttons.
- **Scene 3, "GridSight at work".** Steps through seven checks: energy and demand, surplus vs load, density, slope, fibre and grid, compute fit, verdict.
- **Timing.** Each beat lasts long enough to read its narration at `WORDS_PER_SECOND = 2.75` (about 165 words a minute), with `LEAD_IN = .9`, `MIN_BEAT = 4` and `MAX_BEAT = 9.5` seconds, rounded to 0.5 s (`:60-69`). Computed with defaults on 2026-12-16 (Appendix C):
  - Gitugu at 300 kW (viable): 219 s, about 3.7 min;
  - Ruiru at 300 kW (blocked): 160.5 s, about 2.7 min.
- **Playback.** Scenes auto-advance until scene 7 (`src/simulation/SimulationPage.tsx:99-104`).
- **Controls** (`src/simulation/story/StoryOverlay.tsx`):
  - play/pause, previous, next, scene dots and replay;
  - narration-text toggle;
  - "Explore freely";
  - site and compute-demand inputs on some beats;
  - "Show before / Show after" on the final scene for a viable site.
- **Accessibility and devices.** Reduced-motion mode replaces animation with steps. Scene changes are announced through a live region. The walkthrough is offered only when WebGL is available (`src/simulation/SimulationPage.tsx:148`).
- **Labelling.** Figures in captions are tagged dataset, engine, input, derived or scenario. Construction, people, vehicles and benefits are tagged "Illustrative" or "Potential".

**Status.** Functional (rendering and controls). The figures are Modelled, since they come from the dataset and engine. The geometry, distances, battery, modules, people, animation and construction are Illustrative. The disclaimer reads "Conceptual simulation — not a verified digital twin or power-flow model." (`src/simulation/SimulationMetrics.tsx:106`).

### 3.15 Community Impact storytelling

- **What it does.** Explains in everyday language how a community *could* benefit from a responsibly built site nearby, and what is *not* promised.
- **How it works:**
  - Content and status live in `src/simulation/impact/benefits.ts`: six benefit areas, A to F, in `BENEFITS` (`:35-72`), and nine clickable hotspots in `HOTSPOTS` (`:84-121`).
  - `buildImpact` (`:156-218`) links status to the engine. Every benefit is "Potential" only while `result.feasible` is true; otherwise all are "On hold" (`:171-177`).
  - "Direct" is always zero (`counts.direct: 0`, `:215`), because GridSight holds no agreements.
  - Five scene items are counted as illustrative (`ILLUSTRATIVE_SCENE`, `:127-133`).
  - The panel is `CommunityImpact.tsx`. Pins and people are drawn by `impactLayer.ts`.
- **Data consumed.** From `SimulationModel`: community demand, surplus, IT load, facility demand, remaining surplus, power gate, fibre, infrastructure score, the jobs index, density, and the unserved-grid and rationing indices. Where no data exists the panel shows "Not held": local procurement, training partnerships, economic impact, household connection data, facility-level supply data (`:194`).
- **What it displays:**
  - the panel starts minimised to a pill;
  - a "Community first" statement;
  - the engine screen note;
  - "Direct benefits: none on record";
  - six benefit tiles with a status each;
  - for each tile: possible opportunities, "For {site}, GridSight holds" facts with source tags, and "What this does not promise";
  - nine 3D pins; clicking a pin or building opens its explanation and glides the camera to it;
  - a live KPI, "Community impact opportunities" (`src/simulation/SimulationMetrics.tsx:49-53`).
- **Status.** Functional (UI, engine link). The content is Illustrative and qualitative. Details are in Section 8.

### 3.16 Audio and narration

- **What it does.** Narrates the "See GridSight in Action" walkthrough in plain English, with original background music, subtle environmental effects and synchronised captions. The aim is that someone who has never seen GridSight understands each scene, with or without sound.
- **How it works:**
  - **Script and variants** (`src/simulation/audio/voiceover.ts`): `VOICE_LINES` holds 53 spoken lines, one or more per beat. A line that states an outcome has a variant per outcome:
    - the site's source (solar, hydro, geothermal or switched off);
    - pass or fail for each gate;
    - the verdict;
    - the first failing gate;
    - the way forward (lower load, another site, or none).
  - **Choosing a line.** `voiceLineFor(plan, model, scene, beat)` picks the variant from the same `StoryPlan` and `SimulationModel` the card uses, so the voice cannot contradict the engine. The voice never reads out figures: the card and captions show them with their provenance tags.
  - **Voice.** Clips were generated offline with the open-weight Kokoro-82M model (Apache-2.0; voice `af_heart`) through `kokoro-onnx` (MIT), using `scripts/narration/generate.py`. They are loudness-normalised (−18 LUFS) and stored as 24 kHz mono MP3 in `src/simulation/audio/narration/`, with a `manifest.json` of text and durations.
  - **Bundling.** The clips are bundled as inline data in a lazily loaded chunk (`narrationData.ts`), prefetched when the 3D page opens and decoded locally. There is no runtime text-to-speech, no API and no key.
  - **Engine** (`audioEngine.ts`): a Web Audio graph. Voice, music and effects buses feed a mix, then a fade, a compressor and a small output trim. The result feeds both the speakers (through volume and mute) and a `MediaStreamAudioDestinationNode` for the video export. Music sits about 14 dB under the voice and ducks a further ~7.5 dB while it speaks.
  - **Music and effects.** Both are synthesised live and are original:
    - Music (`music.ts`) is a seeded, generative D-major pad with bass, arpeggio and percussion layers that change by scene.
    - Effects (`ambience.ts`) are wind, water near a hydro plant, hum and fans around the facility, construction taps, pass/fail/info tones on the gate checks, and a whoosh between scenes.
  - **Sync** (`useStoryAudio.ts`). The walkthrough's existing story clock is the only clock. Each tick starts the current beat's line at the matching offset, so pause, resume, unmuting mid-beat and scene jumps stay aligned. While the voice is audible, `fitPlanToVoice` stretches any beat that is shorter than its line (plus lead-in and tail) and shifts the later beats. Default pacing is unchanged when muted or when narration is off.
  - **Autoplay.** Audio starts inside the click on "See GridSight in Action", the user gesture browsers require.
- **Data consumed.**
  - The `StoryPlan` (scene and beat timing, verdict, failing gates, suggestion, highest passing load).
  - The `SimulationModel` (source, whether it is online, the gate results).
  - Stored user preferences: `localStorage` key `gridsight:audio-prefs:v1`.
- **What it displays.**
  - A sound group at the top left during the walkthrough:
    - mute/unmute, with a live status: Narrating, Sound on, Muted, Paused, Loading narration…, or Narration unavailable;
    - a captions toggle;
    - a "Sound settings" panel: volume, narration, background music, sound effects, captions, and "Replay '{scene}' with narration", which restarts the current scene so picture and voice stay together.
  - Captions above the story card. They show the spoken words, split into cues at sentence breaks, and keep running when muted. Screen readers continue to receive the card's caption and narration text.
- **Status.** Functional. The narration content is plain-language explanation, with no figures. The voice is synthetic, and that is disclosed in the settings panel. Music and effects are illustrative atmosphere.
- **Verification.**
  - Unit tests (`src/simulation/audio/audio.test.ts`) run over every site × load step × four lens and density settings × sources on/off. They check:
    - every beat has a line, and every line is reachable;
    - the voice agrees with the engine's verdict and each gate;
    - benefit lines say "could" and contain no figures;
    - every clip matches its script text;
    - every line fits its (fitted) beat;
    - fitting only ever lengthens beats and is idempotent;
    - captions are always part of the line being spoken.
  - Whisper (small.en) transcription of all 53 clips matched the script with 1.7% average word mismatch. The worst cases were homophones and spellings, such as "GridSight" heard as "grid site" and "fibre" as "fiber".

### 3.17 Video export

- **What it does.** "Download 3D Presentation" (header button) records the complete narrated walkthrough as a video file for investor decks, pitches and stakeholder meetings. It records the existing simulation, not a second animation.
- **How it works** (`src/simulation/export/`):
  - **Starting.** `useVideoExport.ts` opens the walkthrough at scene 1 (paused under a 4 s title card), preloads the plan's narration, and switches the scene into recording mode via `setRecording` in `createEnergyScene.ts`. In recording mode:
    - the render size is fixed at 16:9 (896×504 CSS px, with the pixel ratio scaled to 1920 or 1280 px wide, so there is no distortion);
    - there is no adaptive quality drop;
    - story time follows the recording's own clock (seconds of video so far, not counting time with the tab hidden), so the title card, walkthrough and end card keep their lengths at any frame rate;
    - each narration line is scheduled ahead on the audio clock, so it starts on its beat even when frames arrive slowly;
    - shots are framed above the caption band;
    - a callback runs after every rendered frame.
  - **Compositing.** `compositor.ts` draws each frame onto a 1920×1080 (or 1280×720) canvas:
    - the stage's sky gradient;
    - the actual WebGL frame;
    - the CSS2D labels, redrawn from their on-screen boxes;
    - a caption band with the scene, caption, spoken subtitles and the beat's facts, tagged exactly like the card;
    - GridSight's seven checks during scene 3;
    - the site and verdict;
    - a whole-video progress line;
    - title and end cards with the honesty notes.
  - **Encoding.** `canvas.captureStream(30)` supplies the video track and the audio engine's stream destination supplies the audio track. `MediaRecorder` encodes both. `mediaFormats.ts` picks a format the browser can actually record: WebM VP9+Opus, then VP8+Opus, then one MP4 option: H.264+AAC where the browser can encode AAC, otherwise H.264+Opus, labelled as such (Chrome on Linux has no AAC encoder, and a bare `video/mp4` there records VP9+Opus, so it is never trusted to mean H.264+AAC). After recording, the dialog warns if an MP4's codecs are ones slide software often can't play. If the audio track can't be combined with the chosen format, it falls back to video only and says so.
  - **Finishing.** `webmDuration.ts` writes the missing duration into the WebM header. The file downloads automatically (`GridSight-AI-3D-Product-Demo_<Site>_<load>kW_<date>.<ext>`). The app then probes the file in a `<video>` element to report its resolution and length, and revokes the object URLs.
  - **Interruptions.** A hidden tab pauses the recorder and the story together, and both resume on return. A watchdog stops cleanly if frames stop arriving, for example after a WebGL context loss. Cancel discards everything.
- **Data consumed.** The same `StoryPlan`, `SimulationModel`, audio engine and scene as the interactive walkthrough, plus the dialog options: format, 1080p or 720p, narration, music, effects and burned-in captions.
- **What it displays.**
  - An options dialog with an estimated length and the formats this browser can record.
  - A full-screen studio with a live preview of the exact frames being encoded, the current scene, a percentage, the time remaining and Cancel.
  - A results dialog showing the file, length, resolution, "Video ✓ · Audio ✓", format and size, with "Download again" and "Captions (.vtt)". A WebVTT file aligned to the video's timeline is also available before recording.
  - Where recording is impossible, an explanation, the captions file, and a screen-recording route.
- **Status.** Functional in Chromium-based browsers and Firefox (WebM). MP4 depends on the browser: H.264+AAC needs an AAC encoder, which Chrome has on Windows and macOS but not on Linux (where the MP4 option is H.264+Opus). Only Chrome on Linux was tested here. Recording runs in real time (about 4 minutes for a passing site) and the tab must stay visible. Frame rate depends on the device's GPU. The video inherits every honesty label of the walkthrough.
- **Verification.**
  - Unit tests (`src/simulation/export/export.test.ts`) cover format preference and fallbacks, the file names, the WebM duration patcher (and the layouts it refuses) and caption wrapping.
  - Browser checks in `e2e/dashboard.e2e.mjs` cover the dialog, formats, axe, the VTT download, the 16:9 render size, the preview content, progress, cancel and the phone layout.
  - `e2e/export.e2e.mjs` (`npm run test:export`) records full videos and inspects them with ffprobe/ffmpeg: codecs, resolution, duration, frame rate, and loudness of music against narration. It checks sync two ways:
    - picture: the burned-in progress line is compared with frame timestamps;
    - sound: speech onsets are compared with the beat schedule computed from the engine.

---

## 4. Technical Architecture

### 4.1 Stack

| Concern | Technology (from `package.json` unless noted) |
|---|---|
| Framework | React 18.3 (`react`, `react-dom`) with `StrictMode` (`src/main-entry.tsx:1`) |
| Language | TypeScript 5.6, `strict: true`, target ES2020 (`tsconfig.app.json`) |
| Build / dev server | Vite 6 with `@vitejs/plugin-react` (`vite.config.ts`); build = `tsc -b && vite build` |
| Styling | Plain CSS files, no CSS framework: `src/styles.css`, `src/chat/chat.css`, `src/simulation/simulation.css`, `src/simulation/impact/impact.css`, `src/simulation/story/story.css`. Fonts Manrope and DM Mono through a Google Fonts `@import` (`src/styles.css:1`) |
| Icons | `lucide-react` |
| Mapping | Leaflet 1.9 + `react-leaflet` 4.2, OpenTopoMap raster tiles |
| Charting | Recharts 2.15 |
| 3D | three.js 0.187 (OrbitControls, CSS2DRenderer, BufferGeometryUtils), simulation chunk only |
| State management | React `useState` / `useMemo` in `App`; props down, setters passed to the assistant; no Redux or other store library |
| Routing | Hash route with `useSyncExternalStore` (`src/simulation/route.ts`) |
| Backend / persistence | None. No environment variables. No local storage. |
| Testing | Vitest 2.1 (unit), `playwright-core` 1.66 (browser script), `axe-core` 4.14 (accessibility) |
| Tooling not present | No CI configuration, linter, formatter, Dockerfile, or Node version pin (`engines` or `.nvmrc`) |

### 4.2 How state flows

1. **Dashboard state.** `App` (`src/main.tsx:22-41`) owns `target`, `maxPopDensity`, `weights`, `selected` and `mode`. `ranked = useMemo(() => rankSites(...))` (`:25`). Selection falls back to `ranked[0]` (`:26`, `:28`). The runner-up is `ranked[1]` (`:27`).
2. **Rendering.** `ranked` and the settings flow as props to the candidate cards, map markers and `SiteDetailDrawer`. Children never mutate state; they call setters such as `setSelected`.
3. **Assistant.** `App` builds a read-only `DashboardSnapshot` (`:32`) and a `DashboardController` of its own setters (`:33`). The assistant returns `DashboardAction`s (`src/chat/types.ts:20-27`), which `applyDashboardAction` routes to those setters (`src/chat/actions.ts:14-24`). Undo is a stored inverse action.
4. **Routing.** `useRoute()` reads `window.location.hash`. When it is `#/simulation`, `App` renders `SimulationPage` instead of the dashboard (`src/main.tsx:39`). `App` stays mounted, so dashboard settings and selection survive the round trip; the e2e script checks this. The `ChatAssistant` is part of the dashboard markup, so it unmounts while the 3D page is open and its conversation is not kept.
5. **Simulation.** `SimulationPage` copies the opening site and IT load into its own state once (`src/simulation/SimulationPage.tsx:50`). It derives `model = buildSimulation(...)` and `plan = buildStory(...)` with `useMemo` (`:70-72`), and pushes a `sceneState` object into the imperative three.js scene (`EnergyInfrastructureScene`, `scene.update(state)`). The walkthrough clock is a small external store (`src/simulation/story/clock.ts`), so only the overlay re-renders as time advances.
6. **Persistence.** None. A page refresh restores the defaults. The only URL state is the hash route.

### 4.3 Main data structures

| Type | Where | Role |
|---|---|---|
| `Site` | `src/types/site.ts:3` | One candidate site (Section 5) |
| `Weights`, `ScoreFactor` | `src/types/site.ts:4-5` | Five factor weights |
| `GateCheck`, `Feasibility` | `src/types/site.ts:8-9` | Gate results and reasons |
| `ScoreBreakdown`, `SiteResult` | `src/types/site.ts:11-12` | Engine output per site |
| `DashboardSettings` | `src/lib/dashboard.ts:13` | Mode, IT load, density cap, weights |
| `DashboardSnapshot`, `DashboardAction`, `ChatReply`, `ReplyBlock`, `ChatProvider` | `src/chat/types.ts` | Assistant contracts |
| `SimulationModel` | `src/simulation/model.ts:37-63` | Dataset + engine figures for the 3D page, plus an `illustrative` group |
| `StoryPlan`, `StoryScene`, `StoryBeat`, `StoryFact` | `src/simulation/story/script.ts:33-52` | Walkthrough script |
| `ImpactSummary`, `Benefit`, `Hotspot` | `src/simulation/impact/benefits.ts` | Community Impact content and status |

### 4.4 Scoring engine and decision agent

- **Engine.** `src/lib/scoring.ts` (factor scores, normalisation, composite, ranking), `src/lib/feasibility.ts` (gates) and `src/lib/analysis.ts` (covered hours, factor extremes, Decision Agent text). All are pure functions with no I/O. Formulas are in Section 6.
- **Single source.** The assistant, the 3D model, the Community Impact module and the walkthrough all call this engine. Tests guard against re-implementations:
  - `src/chat/assistant.test.ts:257-261` scans the chat module for gate and score formula patterns;
  - `src/simulation/simulation.test.ts:74` does the same for the simulation module.

### 4.5 External network requests and integrations

The app has no APIs, analytics, telemetry or AI services. The only external requests are:

| Request | Host(s) | Source |
|---|---|---|
| Map tiles | `a/b/c.tile.opentopomap.org` (`{s}` subdomains) | `src/main.tsx:40` |
| Web font CSS | `fonts.googleapis.com` | `src/styles.css:1` |
| Web font files | `fonts.gstatic.com` (loaded by the Google Fonts CSS) | indirect |

The e2e script blocks every non-local request (`e2e/dashboard.e2e.mjs:30`). At the end it asserts that the blocked hosts match only `tile.opentopomap.org` or `fonts.googleapis.com`/`fonts.gstatic.com` (`e2e/dashboard.e2e.mjs:424-425`).

Other assets stay local:
- Leaflet CSS is bundled from `node_modules` (`src/main.tsx:1`);
- markers are `divIcon`s, so no marker images are requested;
- the favicon is an inline `data:` URI (`index.html`).

### 4.6 Testing architecture

| Layer | What | Where |
|---|---|---|
| Unit (Vitest) | 7 files, 79 tests, all passing when run on 2026-12-17 (61 at `c0fa242`; the 18 new tests cover narration and export) | `src/lib/scoring.test.ts` (10), `src/chat/assistant.test.ts` (29, including generated cases), `src/simulation/simulation.test.ts` (7), `src/simulation/impact/impact.test.ts` (7), `src/simulation/story/story.test.ts` (8), `src/simulation/audio/audio.test.ts` (12), `src/simulation/export/export.test.ts` (6) |
| Grounding tests | Every number in an assistant answer must come from data, engine output, settings or documented constants (`allowedNumbers`) | `src/chat/assistant.test.ts:34-56` |
| Regression values | Default scores for both lenses are pinned | `src/chat/assistant.test.ts:66-70` |
| Browser (playwright-core) | One script, 138 `check(...)` call sites (some inside viewport loops), giving 176 checks; all 176 passed on 2026-12-17 (154 at `c0fa242`; the 22 new checks cover sound, captions and the export dialog). It builds, serves with `vite preview` on 127.0.0.1, drives Chrome or Chromium, and covers the dashboard, assistant at four sizes, 3D simulation, Community Impact, walkthrough with sound and captions, the export dialog (including a short recording that is cancelled) and the no-WebGL fallback | `e2e/dashboard.e2e.mjs` |
| Accessibility (axe-core) | WCAG 2.0/2.1 A and AA scans: the assistant panel at four sizes (plus best-practice), the whole simulation page, the page with Community Impact open, the page during the walkthrough (with the sound controls and captions showing) and the export dialog. **The dashboard outside the assistant panel is not scanned.** | `e2e/dashboard.e2e.mjs:41-45`, `:227`, `:316`, `:430`, `:466` |
| Full-length export (ffprobe/ffmpeg) | Records whole videos in Chrome and inspects the files; about 4 minutes per run, real time | `e2e/export.e2e.mjs` (`npm run test:export`) |

### 4.7 Folder structure (tracked files at `c0fa242`)

```
GridSight/
├── index.html                 entry HTML (loads /src/main-entry.tsx)
├── package.json / package-lock.json
├── vite.config.ts             React plugin only
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── README.md
├── docs/                      this handover and the MVP feature backlog
├── scripts/narration/         offline narration generator (Kokoro-82M via kokoro-onnx; not shipped)
├── e2e/
│   ├── dashboard.e2e.mjs      browser + axe checks (npm run test:e2e)
│   ├── export.e2e.mjs         full-length video export check with ffprobe (npm run test:export)
│   └── export-timeline.ts     expected video timeline for that check
└── src/
    ├── main-entry.tsx         createRoot + StrictMode
    ├── main.tsx               App: dashboard composition, state, map, cards, route switch
    ├── styles.css             dashboard styles, font import
    ├── types/site.ts          domain types
    ├── data/sites.ts          6 sites + 3 shared hourly profiles
    ├── lib/
    │   ├── scoring.ts         PUE, factor scores, normalisation, composite, ranking
    │   ├── feasibility.ts     hard gates
    │   ├── analysis.ts        covered hours, factor extremes, Decision Agent text
    │   ├── dashboard.ts       labels, slider limits, defaults, marker rules
    │   └── scoring.test.ts
    ├── components/
    │   └── SiteDetailDrawer.tsx  details, chart, Decision Agent
    ├── chat/                  Ask GridSight (local, deterministic)
    │   ├── types.ts  intents.ts  knowledge.ts  replies.ts  commands.ts
    │   ├── localProvider.ts  actions.ts  format.ts
    │   ├── ChatAssistant.tsx  chat.css
    │   └── assistant.test.ts
    └── simulation/            3D page at #/simulation (lazy chunk)
        ├── SimulationPage.tsx  SimulationControls.tsx  SimulationMetrics.tsx  SimulationLegend.tsx
        ├── EnergyInfrastructureScene.tsx  model.ts  route.ts  palette.ts  simulation.css
        ├── simulation.test.ts
        ├── impact/            benefits.ts  CommunityImpact.tsx  impactLayer.ts  icons.ts  impact.css  impact.test.ts
        ├── story/             script.ts  StoryOverlay.tsx  clock.ts  story.css  story.test.ts
        ├── audio/             voiceover.ts  audioEngine.ts  music.ts  ambience.ts  useStoryAudio.ts  AudioControls.tsx
        │                      StoryCaptions.tsx  narrationData.ts  audio.css  audio.test.ts  narration/ (53 MP3 + manifest.json)
        ├── export/            useVideoExport.ts  compositor.ts  mediaFormats.ts  webmDuration.ts  ExportDialog.tsx  export.css  export.test.ts
        └── scene/             createEnergyScene.ts  storyDirector.ts  analysisOverlays.ts  terrain.ts
                               vegetation.ts  generation.ts  gridInfrastructure.ts  facilities.ts
                               communityBuildings.ts  people.ts  storyProps.ts  energyFlow.ts
                               kit.ts  labels.ts  layout.ts
```

### 4.8 Important files and responsibilities

| File | Responsibility |
|---|---|
| `src/data/sites.ts` | The whole dataset: 6 `Site` records and the `profiles` object (hydro, solar, geo) |
| `src/types/site.ts` | Domain types and the `Confidence` union |
| `src/lib/scoring.ts` | `PUE`, `facilityDemand`, `normaliseWeights`, `spatialScore`, `scoreSite`, `rankSites` |
| `src/lib/feasibility.ts` | `MAX_SLOPE_DEG`, `evaluateFeasibility` |
| `src/lib/analysis.ts` | `coveredHours`, `factorExtremes`, `runDecisionAgent` |
| `src/lib/dashboard.ts` | `DEFAULT_SETTINGS`, slider controls, labels, `markerStatus`, `snapToControl` |
| `src/main.tsx` | Dashboard UI and state, map, cards, route switch, assistant wiring |
| `src/components/SiteDetailDrawer.tsx` | Selected-site panel, Recharts chart, Decision Agent output |
| `src/chat/intents.ts` | Regex message parsing: topics, commands, what-ifs, glossary, refusals |
| `src/chat/knowledge.ts` | Engine-backed "tools": simulate, gate fixes, score report, measures |
| `src/chat/replies.ts` | Plain-language answer composition |
| `src/chat/localProvider.ts` | Routing, conversation memory, undo |
| `src/chat/ChatAssistant.tsx` | Accessible chat UI |
| `src/simulation/model.ts` | `buildSimulation`: dataset and engine figures for the 3D page |
| `src/simulation/impact/benefits.ts` | Community Impact content, tiers, engine-linked status |
| `src/simulation/story/script.ts` | Walkthrough script, branching and timing |
| `src/simulation/scene/createEnergyScene.ts` | three.js scene lifecycle, quality degradation, disposal |
| `src/simulation/scene/storyDirector.ts` | Camera shots, construction stages and overlays per beat |
| `e2e/dashboard.e2e.mjs` | Browser, no-network and axe checks |

### 4.9 Architecture diagram (prototype)

```mermaid
flowchart TD
  subgraph Browser["Browser: single-page app, no backend"]
    Entry["index.html and main-entry.tsx"] --> App["App in main.tsx: React state for mode, IT load, density cap, weights, selection"]
    Data["data/sites.ts: 6 sites and 3 shared profiles"] --> Engine["lib engine: rankSites, scoreSite, evaluateFeasibility, coveredHours"]
    App --> Engine
    Engine --> Ranked["Ranked SiteResult list"]
    Ranked --> Cards["Candidate cards"]
    Ranked --> MapView["Leaflet map"]
    Ranked --> Drawer["Site detail drawer: chart and Decision Agent"]
    Ranked --> Snapshot["DashboardSnapshot"]
    Snapshot --> Chat["Ask GridSight: local rule-based provider"]
    Chat -->|DashboardAction through setters| App
    App -->|hash route simulation| Sim["SimulationPage, lazy-loaded chunk"]
    Sim --> Model["buildSimulation in model.ts"]
    Model --> Engine
    Model --> Scene["three.js scene"]
    Model --> Impact["Community Impact module"]
    Model --> Story["Walkthrough script"]
    Story --> Audio["Audio engine: narration, music, effects, captions"]
    Scene --> Export["Video export: compositor and MediaRecorder"]
    Audio --> Export
  end
  MapView -.->|tile requests| OTM["OpenTopoMap tile servers"]
  App -.->|CSS import| Fonts["Google Fonts"]
```

### 4.10 Audio

- **Technology:**
  - The Web Audio API, with no audio library.
  - Narration clips are MP3s generated at build time by an offline open-weight TTS model (Kokoro-82M, Apache-2.0). They are bundled through Vite `import.meta.glob(..., { query:'?inline' })` into a separate lazy chunk, `narrationData-*.js` (about 2 MB).
  - Music and effects are synthesised at runtime (oscillators, filtered noise, a generated convolution reverb).
- **Graph** (`src/simulation/audio/audioEngine.ts`):
  - The voice bus feeds the mix directly. Music and effects each pass through a duck stage first.
  - The mix then goes through a fade stage, a `DynamicsCompressor` (threshold −14 dB, ratio 3.5) and a −2.5 dB master trim (`MASTER_TRIM`). The trim offsets the compressor's automatic make-up gain: without it, exported videos measured −13.5 LUFS with a −0.2 dBTP true peak.
  - The trimmed output splits into two paths:
    - the monitor (`volume^1.6`, mute) to the speakers;
    - an optional `MediaStreamAudioDestinationNode` for recording.
  - Levels: voice 1.0, music 0.2, effects 0.32. Ducking takes music to 0.42 and effects to 0.55.
- **State and React:**
  - `useAudioPrefs` holds the persisted preferences.
  - `useStoryAudio` owns the engine (created lazily inside a user gesture) and subscribes to the existing `StoryClock` (no second timer). It speaks `spokenBeat(...)` at `t − beat.at − VOICE_LEAD`, and pauses or resumes the `AudioContext` with the walkthrough. While recording, it also schedules each line ahead on the audio clock (`lookahead`), so the line starts on its beat even when frames are far apart.
  - `SimulationPage` applies `fitPlanToVoice` to the `StoryPlan` when the voice is audible or being recorded.
  - Captions come from `captionAt(plan, model, index, t)`, a pure function shared by the page, the video compositor and the WebVTT export.
- **Files:** `voiceover.ts` (script, variants, timing, captions, VTT), `audioEngine.ts`, `music.ts`, `ambience.ts`, `useStoryAudio.ts`, `AudioControls.tsx`, `StoryCaptions.tsx`, `audio.css`, `narrationData.ts`, `narration/` (53 MP3s and `manifest.json`), `audio.test.ts`. The generator is in `scripts/narration/` (`export-lines.ts`, `generate.py`, `README.md`).

### 4.11 Video export

- **Technology:**
  - `HTMLCanvasElement.captureStream` captures the compositor canvas, not the WebGL canvas directly. That is necessary because labels and captions are HTML, so they are absent from the WebGL canvas.
  - Web Audio supplies the sound through `MediaStreamAudioDestinationNode`.
  - `MediaRecorder` encodes, at 6 Mbps for 1080p or 3.5 Mbps for 720p, with 160 kbps audio and 1 s chunks.
  - A small EBML patcher writes the WebM duration.
- **Scene hook.** `EnergyScene.setRecording({ width, inset, onFrame, storyTime })` and `surface()` were added to `createEnergyScene.ts` and exposed through `SceneHandle` (`EnergyInfrastructureScene.tsx`). In recording mode:
  - `resize()` sets the pixel ratio to `width / containerWidth`;
  - `sampleFrame` (adaptive quality) is skipped;
  - story time is taken from `storyTime(index)` (the recording's clock minus the scene's start) instead of adding capped frame steps, so no time is lost however slowly frames arrive;
  - `insetFraction()` returns the caption-band share (0.27);
  - `onFrame` runs after `renderer.render` and the label render, while the drawing buffer is still valid.

  With the hook absent, behaviour is identical to before.
- **Layout.** The `.sim-stage.is-recording` CSS takes the stage out of the page layout at a fixed 896×504 behind a modal studio overlay. Every other stage child, including the story card and the on-page captions, is hidden, so the camera framing is deterministic.
- **Timing.** A single recording clock (`videoTime()` in `useVideoExport.ts`: elapsed time minus time with the tab hidden) drives everything. The title card and end card last exactly 4 s and 5 s of it, and scene `i` is at `videoTime − 4 − start(i)`. Narration is scheduled ahead: after each frame, `useStoryAudio.lookahead` starts the next line on the Web Audio clock if it begins within about 1.6 frame intervals (`lineOnsets` in `voiceover.ts`), and the engine plays it sample-accurately, ducking the music at the same moment. A frame shows the walkthrough as it was when the frame started drawing, so on a slow device a frame can trail its timestamp by its own drawing time (about 30 ms on a GPU at 30 fps).
- **Files:** `useVideoExport.ts` (state machine: preparing, then title, story, end, finishing; plus visibility pause, watchdog, download, probe), `compositor.ts`, `mediaFormats.ts`, `webmDuration.ts`, `ExportDialog.tsx`, `export.css`, `export.test.ts`. The end-to-end check is `e2e/export.e2e.mjs` and `e2e/export-timeline.ts`.

```mermaid
flowchart LR
  Clock["StoryClock: index and t"] --> Director["storyDirector + three.js render"]
  RecClock["Recording clock: seconds of video so far"] --> Clock
  RecClock --> Voice
  Clock --> Voice["useStoryAudio: schedule each line on the audio clock"]
  Director -->|onFrame after each render| Comp["Compositor 1920x1080: WebGL frame, labels, captions, facts"]
  Voice --> Mix["Web Audio mix and compressor"]
  Comp -->|captureStream 30 fps| Rec["MediaRecorder"]
  Mix -->|MediaStreamAudioDestination| Rec
  Mix --> Speakers["Speakers: volume and mute"]
  Rec --> File["WebM VP9/Opus, or MP4 H.264 with AAC or Opus; duration patched; auto-download"]
```

---

## 5. Data Model

### 5.1 Confidence labels in the code

`Confidence = 'Confirmed' | 'Modelled' | 'Pending verification' | 'Illustrative'` (`src/types/site.ts:1`). The assistant explains them as follows (`src/chat/replies.ts:19-24`):

- **Confirmed**: "independently supported";
- **Modelled**: "a prototype calculation, not a commercial commitment";
- **Pending verification**: "still needs source validation";
- **Illustrative**: "demonstration-only input".

The label applies to the **whole site record**. There are no per-field labels.

**No site is labelled Confirmed.** No value in the prototype is verified.

### 5.2 The six sites

| id | Name | County (as stored) | Lat, Lng | Confidence | Profile shape |
|---|---|---|---|---|---|
| `gitugu` | Gitugu Mini-Grid | Mathioya, Murang'a | -0.768, 36.95 | **Modelled** | hydro |
| `ruiru` | Ruiru Peri-Urban Hub | Kiambu | -1.147, 36.96 | **Illustrative** | solar |
| `nanyuki` | Nanyuki Highland Micro-Grid | Laikipia | 0.01, 37.07 | **Illustrative** | solar |
| `lodwar` | Lodwar KOSAP Solar Hub | Turkana | 3.12, 35.6 | **Pending verification** | solar |
| `kericho` | Kericho Small-Hydro & Tea Belt | Kericho | -0.37, 35.28 | **Illustrative** | hydro |
| `olkaria` | Olkaria Geothermal Edge Zone | Nakuru | -0.91, 36.31 | **Illustrative** | geo |

Distribution: 0 Confirmed, 1 Modelled, 1 Pending verification, 4 Illustrative.

The README says the Gitugu inputs are "team-supplied prototype references". They are: 533 kW hydro capacity, 105 kW solar capacity "pending confirmation", 420 kW "modelled off-peak surplus", about 1,680 m elevation, 6° slope and 4.5 km "modelled fibre distance" (`README.md:130`). `generation_kw` for Gitugu is 638, which equals 533 + 105. Its hourly profile is the hydro shape only.

**Numeric values per site** (`src/data/sites.ts:9-14`):

| Site | generation_kw | surplus_kw | community_demand_kw | renewable_pct | population_density_km2 | elevation_m | slope_deg | fibre_km | local_jobs_potential | unserved_grid_score | rationing_frequency_score | untapped_resource_score | modeFit surplus / investment |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| gitugu | 638 | 420 | 190 | 96 | 410 | 1680 | 6 | 4.5 | 79 | 68 | 60 | 72 | 96 / 72 |
| ruiru | 800 | 270 | 510 | 62 | 3800 | 1510 | 4 | 1.2 | 92 | 42 | 35 | 48 | 67 / 88 |
| nanyuki | 740 | 510 | 210 | 88 | 140 | 1940 | 7 | 6.8 | 73 | 71 | 66 | 70 | 88 / 84 |
| lodwar | 1200 | 680 | 190 | 98 | 45 | 520 | 3 | 22 | 86 | 92 | 90 | 91 | 91 / 91 |
| kericho | 980 | 610 | 320 | 90 | 370 | 2020 | 10 | 8.4 | 83 | 62 | 52 | 65 | 85 / 76 |
| olkaria | 3000 | 1400 | 600 | 99 | 210 | 2050 | 14 | 9.1 | 88 | 40 | 30 | 75 | 82 / 94 |

### 5.3 Field by field

The **Classification** column reflects the record-level confidence label and how each value was produced. Because no site is Confirmed, no field is classified Verified.

| Field | Meaning | Unit | Where used | Classification |
|---|---|---|---|---|
| `id` | Stable key | — | Everywhere; assistant aliases | Identifier |
| `name` | Display name | — | UI, assistant aliases | Illustrative labels for real place names; no source recorded |
| `county` | Location text; Gitugu stores sub-county and county | — | Cards, drawer, assistant aliases, walkthrough | Illustrative / unsourced |
| `lat`, `lng` | Marker position | decimal degrees | Map only (`src/main.tsx:40`) | Illustrative: approximate (2–3 decimals), no source, not used in any calculation |
| `generation_kw` | Shown as "Renewable capacity" | kW | Drawer, assistant, 3D model (capacity bar, not-counted kW, scene intensities). **Not used in the score or gates.** | Modelled (Gitugu, team estimate with solar part pending) / Pending verification (Lodwar) / Illustrative (others) |
| `surplus_kw` | "Estimated usable surplus" / "potential surplus" | kW, a single number with no time dimension | Power gate (`src/lib/feasibility.ts:8`), renewable score (`src/lib/scoring.ts:32`), 3D remaining kW, assistant | Modelled (Gitugu) / Pending verification (Lodwar) / Illustrative (others). Not derivable from other fields (5.4) |
| `community_demand_kw` | Community demand, served first | kW, flat across hours | Covered hours (`src/lib/analysis.ts:6`), chart, 3D, Community Impact | Same as above |
| `renewable_pct` | Renewable share of the site's supply | % | Renewable score (`src/lib/scoring.ts:32`), assistant, 3D | Assumption: the basis of the percentage is not recorded |
| Compute-load compatibility | **No single field.** Derived from `surplus_kw` against the IT load (power gate), `surplus_kw / (IT load × PUE)` (renewable score), `profile` against community demand + IT load (covered hours), and slider searches for the largest passing load (`src/chat/knowledge.ts:61`, `src/simulation/story/script.ts:123`) | kW / hours | Gate, score, Decision Agent, assistant, walkthrough | Modelled (derived from Modelled or Illustrative inputs) |
| `population_density_km2` | Density used for the density gate and spatial score | people/km² | Gate (`src/lib/feasibility.ts:10`), spatial score (`src/lib/scoring.ts:21-25`), cards, 3D settlement size | Modelled / Pending verification / Illustrative by site. The area or buffer it refers to is not recorded |
| `elevation_m` | Site elevation | m | Spatial score (`src/lib/scoring.ts:19`), 3D palette (arid below 1,000 m) | As above |
| `slope_deg` | Terrain slope | degrees | Slope gate (`src/lib/feasibility.ts:9`), spatial score (`src/lib/scoring.ts:20`) | As above. The method (point, average or maximum) is not recorded |
| `fibre_km` | Distance to nearest fibre | km | Infrastructure score (`src/lib/scoring.ts:34`), 3D, assistant | Modelled for Gitugu ("modelled fibre distance", `README.md:130`); otherwise Illustrative or Pending verification. **Unverified** |
| Infrastructure information | Only `fibre_km`. There is **no grid, substation or road field**, although the factor is labelled "Fibre & grid infrastructure" (`src/lib/dashboard.ts:6`) | — | — | Gap |
| `profile` | 24 hourly generation values; one of three shared arrays | kW per hour (0–23) | Chart, covered hours, 3D hourly kW, battery state, source detection (`src/simulation/model.ts:16`) | Modelled shape, Illustrative in magnitude: shared across sites, not scaled to `generation_kw` |
| `confidence` | Record-level confidence label | enum | Drawer, assistant, 3D tags, walkthrough tags, Decision Agent risks text | Metadata |
| `modeFit.surplus`, `modeFit.investment` | Lens fit percentages that multiply the score | % | `src/lib/scoring.ts:39`, `src/lib/scoring.ts:45` | Assumption: hand-set, no derivation recorded |
| `local_jobs_potential` | "Jobs & community co-benefits" index, used directly as the jobs factor score | 0–100 index, not a job count | Composite score (`src/lib/scoring.ts:37`), Community Impact, walkthrough | Assumption |
| `unserved_grid_score` | Unmet electricity need index | 0–100 | Energy-need score (`src/lib/scoring.ts:33`), Community Impact | Assumption |
| `rationing_frequency_score` | Supply-cut frequency index | 0–100 | Energy-need score, Community Impact | Assumption |
| `untapped_resource_score` | Unused local resource index | 0–100 | Energy-need score | Assumption |

### 5.4 Internal consistency of the energy fields

The code does not derive `surplus_kw` from other fields, and the stored values do not match the obvious derivations:

| Site | generation_kw − community_demand_kw | surplus_kw | profile peak (shared shape) | profile peak − community demand |
|---|---|---|---|---|
| gitugu | 448 | 420 | 530 | 340 |
| ruiru | 290 | 270 | 570 | 60 |
| nanyuki | 530 | 510 | 570 | 360 |
| lodwar | 1010 | 680 | 570 | 380 |
| kericho | 660 | 610 | 530 | 210 |
| olkaria | 2400 | 1400 | 760 | 160 |

Consequences:

- The power gate (flat `surplus_kw`) and the covered-hours calculation (shared profile) can disagree. At 300 kW, Kericho and Olkaria have no covered hours; Olkaria fails only the slope gate. The two figures come from inconsistent inputs, and it is **unclear** which one the team intended to be authoritative.
- Solar sites have zero modelled generation at night, but their surplus is treated as available at every hour.

---

## 6. Scoring and Feasibility Logic

All code below is copied from `c0fa242`. No formula has been changed.

### 6.1 Overview

```mermaid
flowchart TD
  Inputs["Site record and dashboard settings"] --> Gates["evaluateFeasibility: power, slope, density"]
  Inputs --> Factors["Five factor scores, each 0 to 100"]
  Weights["Weight sliders"] --> Norm["normaliseWeights: shares sum to 1"]
  Factors --> Blend["Blended = sum of factor x share"]
  Norm --> Blend
  Blend --> Lens["Score = blended x modeFit.surplus / 100, rounded to 1 dp"]
  Lens --> Mode{"Lens is investment?"}
  Mode -->|yes| Inv["Score x modeFit.investment / modeFit.surplus, rounded to 1 dp"]
  Mode -->|no| Rank
  Inv --> Rank["Sort: passing sites first, then score descending"]
  Gates --> Rank
```

### 6.2 Constants

| Constant | Value | Location |
|---|---|---|
| `PUE` | `1.3` | `src/lib/scoring.ts:4` |
| `ELEVATION_FULL_MARKS_M` | `1500` | `src/lib/scoring.ts:9` |
| `DENSITY_BANDS` | `{ sparseBelow:30, idealMin:100, idealMax:1200, congestedAbove:2500 }` | `src/lib/scoring.ts:10` |
| `MAX_SLOPE_DEG` | `12` | `src/lib/feasibility.ts:4` |
| `TARGET_LOAD_CONTROL` | `{ min:100, max:5000, step:100 }` | `src/lib/dashboard.ts:9` |
| `DENSITY_CAP_CONTROL` | `{ min:500, max:6000, step:100 }` | `src/lib/dashboard.ts:10` |
| `WEIGHT_CONTROL` | `{ min:0, max:100, step:1 }` | `src/lib/dashboard.ts:11` |
| `DEFAULT_SETTINGS` | `{ mode:'surplus', targetLoadKw:300, maxPopDensity:3500, weights:{ renewable:25, neglect:30, jobs:15, infrastructure:15, topography:15 } }` | `src/lib/dashboard.ts:14` |
| `DEFAULT_SELECTED_SITE` | `'gitugu'` | `src/lib/dashboard.ts:15` |
| `MARKER_GREEN_ABOVE` | `70` | `src/lib/dashboard.ts:19` |

`clamp` limits a value to 0–100: `const clamp = (value:number) => Math.max(0, Math.min(100, value))` (`src/lib/scoring.ts:11`).

### 6.3 Hard gates (`src/lib/feasibility.ts:8-10`, `:21`)

```ts
const failsPower = site.surplus_kw < targetLoadKw
const failsSlope = site.slope_deg > MAX_SLOPE_DEG
const failsDensity = site.population_density_km2 > maxPopDensity
// passedGates: !failsPower && !failsSlope && !failsDensity
```

- Power passes when the surplus is **at least** the IT load; equality passes.
- Slope passes at 12° and below.
- Density passes at the cap and below.
- The power gate uses the **IT load, not facility demand** (IT load × 1.3).
- There are exactly three gates. There is no fibre, grid or elevation gate.

### 6.4 Facility demand (`src/lib/scoring.ts:5`)

```ts
export const facilityDemand = (target:number) => Math.max(0, target) * PUE
```

### 6.5 Factor scores (`src/lib/scoring.ts:32-37`)

```ts
const renewable=clamp(site.renewable_pct*.6+(facility ? site.surplus_kw/facility*20 : 0))            // :32
const neglect=clamp(site.unserved_grid_score*.4+site.rationing_frequency_score*.3+site.untapped_resource_score*.3)  // :33
const infrastructure=clamp(100-site.fibre_km*4)                                                     // :34
// jobs factor = site.local_jobs_potential (used as-is, not clamped)                                // :37
// topography factor = spatialScore(site).score                                                     // :35
```

| Factor (slider label) | Formula | Notes |
|---|---|---|
| Renewable ("Renewable surplus & clean mix") | `clamp(renewable_pct × 0.6 + surplus_kw / (IT load × 1.3) × 20)` | The share term contributes at most 60. The surplus term rewards headroom over *facility* demand. |
| Energy need / neglect ("Energy need & rationing") | `clamp(0.4 × unserved + 0.3 × rationing + 0.3 × untapped)` | Three hand-set indices |
| Jobs ("Jobs & community co-benefits") | `local_jobs_potential` | Not clamped; current data is within 0–100 |
| Infrastructure ("Fibre & grid infrastructure") | `clamp(100 − 4 × fibre_km)` | Zero at 25 km or more. Uses fibre only, despite the "grid" label. |
| Topography / spatial ("Terrain, cooling & density") | `spatialScore` (6.6) | "Cooling" is represented only by elevation |

### 6.6 Spatial (topography) score (`src/lib/scoring.ts:16-27`)

```ts
const elevation = site.elevation_m > ELEVATION_FULL_MARKS_M ? 100 : clamp((site.elevation_m / ELEVATION_FULL_MARKS_M) * 85)   // :19
const slope = clamp(100 - site.slope_deg * 5)                                                                                 // :20
const density = people < sparseBelow ? clamp(45 - (sparseBelow - people) * 1.5)                                               // :21
  : people < idealMin ? 55 + ((people - sparseBelow) / (idealMin - sparseBelow)) * 45                                         // :22
  : people <= idealMax ? 100                                                                                                  // :23
  : people <= congestedAbove ? 100 - ((people - idealMax) / (congestedAbove - idealMax)) * 40                                 // :24
  : clamp(60 - (people - congestedAbove) * .03)                                                                               // :25
return { score: Number((elevation*.35 + slope*.35 + density*.3).toFixed(1)), density: Number(density.toFixed(1)) }           // :26
```

| Density (people/km²) | Density sub-score |
|---|---|
| below 30 | `clamp(45 − (30 − d) × 1.5)` |
| 30 to under 100 | `55 + (d − 30) / 70 × 45` |
| 100 to 1,200 | `100` |
| above 1,200 to 2,500 | `100 − (d − 1200) / 1300 × 40` |
| above 2,500 | `clamp(60 − (d − 2500) × 0.03)` |

Discontinuities:
- elevation jumps from 85 at 1,500 m to 100 just above 1,500 m;
- density jumps from 43.5 at 29 people/km² to 55 at 30 people/km².

### 6.7 Weight normalisation (`src/lib/scoring.ts:13`)

```ts
export const normaliseWeights = (w:Weights):Weights => { const total=Object.values(w).reduce((a,b)=>a+Math.max(0,b),0); return total ? {renewable:Math.max(0,w.renewable)/total,neglect:Math.max(0,w.neglect)/total,jobs:Math.max(0,w.jobs)/total,infrastructure:Math.max(0,w.infrastructure)/total,topography:Math.max(0,w.topography)/total} : {renewable:.25,neglect:.3,jobs:.15,infrastructure:.15,topography:.15} }
```

- Negative weights count as 0. Each share is the weight divided by the sum of the weights.
- If every weight is 0, the fallback shares are 0.25 / 0.30 / 0.15 / 0.15 / 0.15.
- The sliders can only produce 0–100, so negative values arise only through code.

### 6.8 Composite score and lens (`src/lib/scoring.ts:37-39`, `:45`)

```ts
const contributions:Weights={renewable:renewable*w.renewable,neglect:neglect*w.neglect,jobs:site.local_jobs_potential*w.jobs,infrastructure:infrastructure*w.infrastructure,topography:spatial.score*w.topography}  // :37
const score=contributions.renewable+contributions.neglect+contributions.jobs+contributions.infrastructure+contributions.topography  // :38
// returned score: Number((score*(site.modeFit.surplus/100)).toFixed(1))                                                           // :39
// investment lens (:45): score: Number((result.score*(site.modeFit.investment/site.modeFit.surplus)).toFixed(1))
```

- **Blended** = Σ factor × share, on a 0–100 scale.
- **Surplus lens**: score = round₁(blended × `modeFit.surplus` / 100).
- **Investment lens**: score = round₁(surplus-lens score × `modeFit.investment` / `modeFit.surplus`). The input is already rounded, so there are two roundings.
- `breakdown.blended` stores the blended value. `breakdown.lensFit` stores the fit percentage.
- The lens fit is always below 100 in current data, so no site can reach 100.

### 6.9 Ranking, tie-breaks and runner-up

- **Ranking** (`src/lib/scoring.ts:46`): `.sort((a,b)=>Number(b.feasible)-Number(a.feasible)||b.score-a.score)`. Passing sites come first, then by score, highest first. Ties keep the order of `sites` in `src/data/sites.ts`, because the sort is stable.
- **Marker colour** (`src/lib/dashboard.ts:21`): `!result.feasible ? 'fail' : result.score > MARKER_GREEN_ABOVE ? 'pass' : 'tradeoff'`.
- **Runner-up** is chosen in three places:
  - the dashboard: `const runnerUpSite=ranked[1]` (`src/main.tsx:27`), passed to the drawer and the Decision Agent;
  - the assistant: `runnerUpResult` uses the snapshot's `runnerUpSiteId`, falling back to `ranked[1]` (`src/chat/knowledge.ts:18`); `simulate` resets it to the new `ranked[1]` (`src/chat/knowledge.ts:28`);
  - the walkthrough: for a blocked site, the "suggestion" is the first *passing* site other than the selected one (`src/simulation/story/script.ts:124`).

  On the dashboard the runner-up can be the selected site itself (3.10).
- **Gate fixes** (`src/chat/knowledge.ts:47-58`):
  - power: the highest slider step below the current IT load that passes;
  - density: the lowest cap step above the current cap that passes;
  - slope: no fix, because slope is fixed per site.
- **Covered hours** (`src/lib/analysis.ts:6`): hours `h` where `profile[h] >= community_demand_kw + targetLoadKw`. They are informational only and do not affect the score or the gates.

### 6.10 Worked example: Gitugu at `DEFAULT_SETTINGS`

Settings: surplus lens, IT load 300 kW, density cap 3,500, weights 25/30/15/15/15.

| Step | Calculation | Result |
|---|---|---|
| Facility demand | 300 × 1.3 | 390 kW |
| Power gate | 420 ≥ 300 | pass |
| Slope gate | 6 ≤ 12 | pass |
| Density gate | 410 ≤ 3,500 | pass |
| Renewable | 96 × 0.6 + 420 / 390 × 20 = 57.6 + 21.538 | 79.138 |
| Energy need | 0.4 × 68 + 0.3 × 60 + 0.3 × 72 = 27.2 + 18 + 21.6 | 66.8 |
| Jobs | `local_jobs_potential` | 79 |
| Infrastructure | 100 − 4 × 4.5 | 82 |
| Spatial: elevation | 1,680 > 1,500 | 100 |
| Spatial: slope | 100 − 6 × 5 | 70 |
| Spatial: density | 410 is within 100–1,200 | 100 |
| Spatial score | 100 × 0.35 + 70 × 0.35 + 100 × 0.3 = 35 + 24.5 + 30 | 89.5 |
| Shares | 25, 30, 15, 15, 15 out of 100 | 0.25, 0.30, 0.15, 0.15, 0.15 |
| Contributions | 79.138 × 0.25; 66.8 × 0.30; 79 × 0.15; 82 × 0.15; 89.5 × 0.15 | 19.785; 20.04; 11.85; 12.3; 13.425 |
| Blended | sum | 77.3996 |
| Surplus lens | 77.3996 × 96 / 100 = 74.3036 | **74.3** |
| Investment lens | 74.3 × 72 / 96 = 55.725 | **55.7** |
| Marker | passes and 74.3 > 70 | green, "Passes screen" |
| Covered hours | hydro profile ≥ 190 + 300 = 490 kW | 08:00 to 15:00 (hours 8–15) |

These values match the pinned test values (`src/chat/assistant.test.ts:68-69`, `:81`) and a `vite-node` run (Appendix C).

**All sites at the defaults (surplus lens)**, computed with the engine:

| Rank | Site | Gates | Renewable | Need | Jobs | Infra | Spatial | Density sub-score | Blended | Lens fit | Score | Marker | Covered hours at 300 kW |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Gitugu | pass | 79.1 | 66.8 | 79 | 82.0 | 89.5 | 100 | 77.40 | 96 | 74.3 | green | 8–15 |
| 2 | Lodwar | pass | 93.7 | 91.1 | 86 | 12.0 | 59.5 | 64.6 | 74.37 | 91 | 67.7 | amber | 10–13 |
| 3 | Nanyuki | pass | 79.0 | 69.2 | 73 | 72.8 | 87.8 | 100 | 75.54 | 88 | 66.5 | amber | 11–13 |
| 4 | Kericho | pass | 85.3 | 59.9 | 83 | 66.4 | 82.5 | 100 | 74.08 | 85 | 63.0 | amber | none |
| 5 | Olkaria | fails slope (14°) | 100 | 47.5 | 88 | 63.6 | 75.5 | 100 | 73.32 | 82 | 60.1 | red | none |
| 6 | Ruiru | fails power (270 < 300) and density (3,800 > 3,500) | 51.0 | 41.7 | 92 | 95.2 | 69.3 | 21.0 | 63.75 | 67 | 42.7 | red | none |

**Investment lens at the defaults:**
1. Lodwar 67.7
2. Nanyuki 63.5
3. Kericho 56.3
4. Gitugu 55.7
5. Olkaria 68.9 (fails)
6. Ruiru 56.1 (fails)

Olkaria has the highest investment score but ranks below every passing site because it fails the slope gate.

### 6.11 Limitations of the scoring model

1. **The power gate ignores PUE.** It compares surplus with the IT load. A site with surplus between the IT load and facility demand passes. For example, Gitugu at 400 kW: 420 ≥ 400 passes, but facility demand is 520 kW.
2. **Surplus has no time dimension.** It is one kW number, while generation varies by hour. The gate and covered hours use inconsistent inputs (5.4).
3. **Profiles are shared and unscaled.** Three shapes serve six sites, so the chart and covered hours do not reflect each site's capacity.
4. **The lens multipliers are opaque.** `modeFit` values are hand-set and change rankings directly. "New Investment Sites" models no investment variable.
5. **The indices are unsourced.** Jobs, unserved-grid, rationing and untapped-resource indices have no recorded method.
6. **Infrastructure means fibre distance only.** There is no grid or substation distance, capacity, road access, or fibre capacity or ownership.
7. **The constants are arbitrary.** Factors of 0.6, 20, 4 and 5, the density bands, the 1,500 m elevation threshold and the 35/35/30 split have no recorded rationale.
8. **The curves have discontinuities** (elevation at 1,500 m, density at 30 people/km²) and asymmetric caps (the renewable-share term is limited to 60).
9. **Rounding happens twice** in the investment lens, so small differences can flip near-ties.
10. **Ties fall back to dataset order**, an arbitrary tie-break.
11. **Weights are global and unversioned.** There is no record of which weights produced a result, no per-organisation methodology and no governance.
12. **There is no uncertainty.** Scores are point values. A site labelled Illustrative scores in the same way as one labelled Confirmed would.
13. **There are no hard exclusions** for protected areas, flood risk, land tenure, water availability or security. The assistant refuses these topics because the data does not exist.
14. **The density gate refers to an undefined area.** The radius or buffer that `population_density_km2` describes is not recorded.
15. **It is not a recommendation engine.** The output is a relative screening signal. The code and copy say so (`src/chat/replies.ts:388`).

---

## 7. User Journeys

These journeys use only features that exist in the prototype. Steps marked *(MVP)* show what the MVP would add.

### 7.1 Energy producer (mini-grid operator)

1. Opens the dashboard. Gitugu is selected by default and the gate banner shows all three gates passing.
2. Reads "Target / surplus" (300 / 420 kW) and the 24-hour chart in the drawer.
3. Drags "Target AI compute load" upwards. At 500 kW Gitugu fails the power gate and its marker turns red.
4. Asks the assistant, "What's the most compute Gitugu can support?" The compute answer reports the largest passing IT load on the slider (400 kW). It also warns that 520 kW of facility demand would exceed the 420 kW surplus, which the gate does not check.
5. Opens **3D Simulation** and moves "Time of day" to see when modelled generation covers community demand plus the load.
6. Plays **See GridSight in Action** to explain the idea to stakeholders. "Community demand is served first" is shown explicitly.
7. *(MVP)* Uploads metered generation and demand data under a data-sharing agreement, then saves and exports an assessment.

### 7.2 Data centre / edge compute developer

1. Sets the IT load to the planned facility size, for example "set the load to 600 kW". At 600 kW only Lodwar and Kericho pass.
2. Reviews the cards and the map colours.
3. Asks "Compare Lodwar and Kericho". The answer is a table of rank, score, gates, surplus, capacity, elevation and slope, density, fibre and confidence.
4. Asks "Why is Lodwar ranked first?" and "How is Lodwar's score calculated?" for the factor build-up.
5. Notes that Lodwar's fibre distance is 22 km (infrastructure score 12) and its data is "Pending verification".
6. Asks "What should we verify before investing?". The assistant returns the Decision Agent's risk checklist.
7. *(MVP)* Saves the shortlist as an assessment and exports a report with provenance.

### 7.3 Infrastructure investor

1. Switches between **Surplus Energy Sites** and **New Investment Sites** to see how the lens changes the order.
2. Adjusts the weights, for example raising "Fibre & grid infrastructure". The weights are auto-normalised.
3. Uses "what if" questions such as "What if the density cap was 4000?" to test sensitivity without changing the dashboard.
4. Runs the **Deterministic Decision Agent** for the selected site.
5. Checks **Data confidence**. Because no site is Confirmed, the outputs are only screening signals.
6. *(MVP)* Reviews the methodology version and data sources for each field in the exported report.

### 7.4 Government or county planner

1. Looks at the energy-need factor and asks "Which site has the highest energy need?"
2. Opens **3D Simulation → Community Impact** to see the six benefit areas and what is not promised.
3. Uses the walkthrough to brief non-specialists. For a failing site, the story shows "Implementation on hold" and projects no benefits.
4. *(MVP)* Screens all sites in a county, using validated population and infrastructure layers.

### 7.5 Non-technical consultant

1. Opens **Ask GridSight** and asks "Is Gitugu suitable?" The answer is a plain-language verdict, the three gate checks, the strongest and weakest factors and the confidence note.
2. Asks "What is PUE?" and "What does facility demand mean?" (glossary).
3. Gives commands, "select Ruiru" then "why does it fail?", and reads which gates fail and the nearest slider values that would pass, with buttons.
4. Uses **Undo** to restore the dashboard.

**How the assistant complements the dashboard.** It removes the need to understand the sliders, gates and the score formula before getting an answer. It explains why sites are ordered as they are, finds gate fixes by re-running the engine, runs "what if" scenarios safely, and navigates to the right panel. It does **not** add knowledge: it cannot answer questions about cost, climate, land, permits, hazards or job counts. It cannot evaluate places outside the six sites, and it gives no recommendations.

---

## 8. Community Impact Model

### 8.1 What the code implements

`src/simulation/impact/benefits.ts` defines three tiers (`:13-18`):

| Tier | Code meaning | Current behaviour |
|---|---|---|
| Direct | "Backed by a signed agreement or verified project commitment." | Always empty: `counts.direct: 0` (`:215`). The panel shows "Direct benefits: none on record". |
| Potential | "Could arise if a project is implemented responsibly. Not promised." | All six benefits are Potential while `result.feasible`. Otherwise all six are "On hold" (`:171-177`). |
| Illustrative | "Drawn in the scene to show the idea. Not a forecast." | Five scene items: technicians and security, maintenance crews, students, vendors and shoppers, a matatu and a delivery truck (`:127-133`) |

The energy benefit (C) has a specific on-hold note when the power gate fails: "GridSight never makes up the difference from community demand." (`:175`).

### 8.2 Benefits regrouped for MVP planning

The code does **not** implement the grouping below. It reorganises the content of `BENEFITS` and `HOTSPOTS` into the four categories requested for planning, quoting the code's own wording.

**A. Direct project opportunities.** These would arise from the project's own activity if it were built. The code calls them "Potential" because no project exists.

| Opportunity | Source |
|---|---|
| Construction and installation work while the site is built | `BENEFITS.employment.points` (`:39`) |
| Electrical and technical maintenance; security and day-to-day facility operations | `:39` |
| Local contractors winning construction and maintenance work | `BENEFITS.business.points` (`:45`) |
| The data centre as an additional paying customer for potential surplus | `BENEFITS.energy.points` (`:51`) |

**B. Potential indirect benefits.** Spill-over effects whose size is unknown.

| Benefit | Source |
|---|---|
| More trade for shops, guest houses and food vendors; transport businesses (boda-bodas, matatus, delivery vans) | `:45` |
| More demand for local goods and services; wages and contracts spent locally | `BENEFITS.economy.points` (`:69`) |
| Steadier energy-project revenue helping maintenance and viability | `:51` |
| A fibre route bringing a connection point closer to town | `BENEFITS.infrastructure.points` (`:57`) |

**C. Benefits requiring agreements.** None of these happens without a commitment, and GridSight holds none.

| Benefit | Agreement needed (code wording) |
|---|---|
| Energy revenue | "Any revenue depends on a power-purchase agreement and tariff that GridSight does not hold." (`:52`) |
| Shared grid upgrades and fibre access | "Shared use needs agreements, spare capacity and the relevant approvals." (`:57`); "Data-centre infrastructure stays private unless an agreement says otherwise." (`:58`) |
| Training, apprenticeships, digital skills | "Training happens only if a partner commits to it." (`:64`) |
| Local procurement and hiring | "Depends on the project choosing local suppliers." (`:46`); "Hiring locally depends on the project's own commitments." (`:40`) |
| New household connections; better supply to clinics | "separate agreements could fund new connections" (`:87`); "would depend on separate agreements, funding and grid capacity" (`:103`) |

**D. Benefits needing validation.** GridSight holds no data on these, or only modelled data.

| Item | Status in code |
|---|---|
| Job numbers | "GridSight does not estimate job numbers." (`:40`). Only a 0–100 index. |
| Economic impact | "GridSight does not model economic impact." (`:70`); "Not held". |
| Available surplus | "The surplus is modelled, not contracted or guaranteed." (`:52`) |
| Household connection and reliability data; facility-level supply data | "Not held" (`:205`, `:207`) |
| Procurement commitments; training partnerships | "Not held" (`:198`, `:201`) |
| Community consent and priorities | Not represented in data. Mentioned only in the Decision Agent risks text (`src/lib/analysis.ts:21`). |

### 8.3 What the model explicitly does not promise

The panel never promises free or cheaper electricity, jobs for everyone, universal fibre access or guaranteed infrastructure improvements. It never shows the data centre taking power from homes or supplying them (`README.md:97`, `src/simulation/impact/benefits.ts:88`, `:112`). `src/simulation/impact/impact.test.ts:65` tests these rules.

### 8.4 MVP implications

- Add an **agreements register**: type, parties, status, evidence and expiry. A benefit should become "Direct" only when an agreement is recorded and verified.
- Replace the indices with sourced indicators and a recorded method.
- Treat community engagement as a process requirement, not a data field (Section 13).

---

## 9. Prototype Limitations

| Area | Limitation specific to this code |
|---|---|
| Data | Six hard-coded records in `src/data/sites.ts`. No Confirmed data: 1 Modelled, 1 Pending verification, 4 Illustrative. No sources, dates or methods are recorded. Confidence is per record, not per field. |
| Modelled surplus | `surplus_kw` is a single static number with no time dimension. It is not derivable from `generation_kw`, `community_demand_kw` or `profile` (5.4). |
| Profiles | Three shared shapes, not scaled to site capacity. Demand is flat across hours. No seasonality. |
| Fibre | `fibre_km` is unverified ("modelled fibre distance" for Gitugu). Nothing is recorded about route, capacity, operator or point of presence. |
| Grid | No grid capacity, substation, interconnection or dispatch data. The "Fibre & grid" factor uses fibre only. No grid-capacity verification. |
| Live feeds | None. No API integrations. Everything is static and bundled. |
| Commercial | No power-purchase agreements, tariffs, costs, revenues or agreements of any kind. The assistant refuses financial questions. |
| Regulatory | No permits, licensing, land tenure, environmental or zoning data. No regulatory validation of any kind. |
| Security and data governance | No authentication, authorisation, audit log or backend. Everything is client-side, so data and logic ship to every visitor. No privacy policy or terms. Tiles and fonts are fetched from third parties, which can see visitor IP addresses. |
| Persistence | No saved assessments, history or export. A refresh loses everything, including the chat. |
| Scalability | The engine is O(n) per change and fine for 6 sites. Rendering every site as a marker and card does not scale to thousands without clustering, paging and server-side queries. The bundled dataset approach does not scale. Public OpenTopoMap tiles are not suitable for commercial traffic without checking their usage policy. |
| AI and decision support | The "Decision Agent" fills templates, and its recommendation is fixed text. The assistant is regex-based, English only, single-level undo, and knows nothing beyond the snapshot. Neither validates data quality. |
| Scoring | See 6.11, in particular the gate that ignores PUE and the opaque lens multipliers. |
| 3D simulation | Conceptual only: not to scale, no power-flow model, battery and modules illustrative. It needs WebGL for the scene and the walkthrough. |
| Engineering | `src/main.tsx` composes the whole dashboard in one long JSX line, which is hard to maintain. There is no CI, linter or Node version pin. The dashboard as a whole is not axe-scanned. The e2e suite is a single script. |
| Accessibility | Good coverage for the assistant and the 3D page (axe, keyboard, reduced motion). The dashboard outside the assistant is not axe-scanned. Keyboard access to map markers relies on Leaflet's defaults and is untested; the candidate cards are keyboard-operable buttons and offer an alternative. |

---

## 10. Actual MVP Definition

**MVP goal.** A secure, multi-user web product that lets paying or pilot customers screen and assess real candidate sites in Kenya on **sourced** data. Every figure must carry visible provenance and confidence. Scoring must be explainable and versioned, and results must be saveable and exportable.

### 10.1 Core MVP (essential)

| # | Capability | What "done" means | Backlog IDs |
|---|---|---|---|
| 1 | Reliable site data ingestion | Sites and their attributes enter through validated pipelines or an admin console, never through code edits; invalid data is rejected or quarantined | MVP-M-01, MVP-M-02, MVP-M-04 |
| 2 | Geospatial site discovery | Map with licensed tiles, site markers that scale beyond six sites, filters and search | MVP-M-10 |
| 3 | Generation and demand modelling | Site-specific hourly (and ideally seasonal) generation and demand profiles; surplus derived by a documented method, with time dimension | MVP-M-11 |
| 4 | Population density and spatial constraints | Density, slope and elevation derived from named datasets with a defined buffer and method | MVP-M-12 |
| 5 | Infrastructure suitability | Fibre and grid proximity from sourced data, with the factor label matching what is measured | MVP-M-13 |
| 6 | Explainable scoring | Engine ported server-side; gates, factor scores, shares, lens and version visible for every result | MVP-M-08, MVP-M-09 |
| 7 | Site comparison | Side-by-side comparison of 2–4 sites on identical settings and engine version | MVP-M-14 |
| 8 | Site assessment reports | Exportable report (PDF and CSV) with figures, provenance, methodology version, settings and disclaimers | MVP-M-16 |
| 9 | User accounts and saved assessments | Sign-in, organisations and roles; saved assessments that reproduce exactly | MVP-M-05, MVP-M-06, MVP-M-15 |
| 10 | Data provenance and confidence labels | Per-field source, date, method, licence and confidence, shown in the UI, reports and assistant | MVP-M-03 |
| Enablers | Audit logging; security baseline; accessibility (WCAG 2.1 AA); CI and tests; monitoring | Required to sell to investors and public bodies | MVP-M-07, MVP-M-17, MVP-M-18, MVP-M-19, MVP-M-20 |

### 10.2 Should have for MVP (strengthen it, but are not launch blockers)

- An assistant grounded on structured data, with tool calls into the scoring service (MVP-S-01).
- Presentation video export carried over from the prototype (MVP-S-02).
- The 3D simulation and walkthrough connected to MVP data (MVP-S-03).
- Community Impact with an agreements register (MVP-S-04).
- Scenario and sensitivity analysis (MVP-S-05).
- Data freshness monitoring (MVP-S-06).
- A methodology and weight-set management UI (MVP-S-07).
- Privacy-preserving product analytics (MVP-S-08).

### 10.3 Subsequent features (roadmap, not MVP)

| Feature | Backlog ID |
|---|---|
| Verified energy-provider integrations | MVP-F-01 |
| Live or regularly updated energy data | MVP-F-02 |
| Advanced investor reporting (financial inputs, scenarios) | MVP-F-03 |
| Collaboration (comments, shared workspaces) | MVP-F-04 |
| Commercial matchmaking between producers and compute developers | MVP-F-05 |
| Enterprise access (SSO, SLAs, private deployment) | MVP-F-06 |
| Wider African coverage (multi-country) | MVP-F-07 |

**Out of scope for the MVP:** any claim of engineering approval, power availability or regulatory compliance; financial return estimates; automated investment recommendations.

---

## 11. Recommended Product Architecture for the MVP

### 11.1 Target architecture

```mermaid
flowchart LR
  Users["Users: producers, developers, investors, planners, consultants"] --> FE["Web frontend: React and TypeScript, map, charts"]
  FE --> API["Backend API service"]
  API --> IdP["Identity provider: OIDC sign-in"]
  API --> Scoring["Scoring and feasibility service: deterministic, versioned"]
  API --> Reports["Report and export service"]
  API --> Assistant["Assistant service: LLM with tool calls"]
  Assistant --> Scoring
  Assistant --> API
  Scoring --> DB[("PostgreSQL with PostGIS")]
  API --> DB
  API --> Audit[("Audit log")]
  Reports --> Store[("Object storage")]
  Sources["External data providers and partner data"] --> Ingest["Ingestion pipelines: validation and provenance"]
  Ingest --> Geo["Geospatial processing jobs"]
  Geo --> DB
  Ingest --> DB
  Admin["Admin data console"] --> API
  Monitor["Monitoring, logs, alerts"] -.-> API
  Monitor -.-> Ingest
```

### 11.2 Components, recommendations and trade-offs

| Component | Recommendation | Trade-offs |
|---|---|---|
| Frontend | Keep React + TypeScript + Vite. Split `src/main.tsx` into components. Add a router and a server-state library such as TanStack Query. Reuse the drawer, chart, assistant UI and simulation modules. | Server-side rendering frameworks would help public marketing pages but add complexity. The SPA is enough for an authenticated tool. |
| Backend | A TypeScript (Node) API service, so the existing engine and its tests can be reused directly. Python batch jobs for geospatial processing. | Two languages to maintain versus the best ecosystem for each job. An all-Python alternative would need a parity-tested port of the engine. |
| Database | PostgreSQL with PostGIS for sites, geometries, derived metrics, assessments and audit. Time series for hourly profiles in partitioned tables, or a time-series extension if volumes grow. | PostGIS is mature and widely understood. A separate time-series store is not needed at MVP scale. |
| Authentication and authorisation | A managed OIDC identity provider, or self-hosted Keycloak. Organisation-scoped roles: viewer, analyst, org admin, data steward, platform admin. Row-level security per organisation. | Managed means faster and less to operate, but adds vendor cost and data-location questions. Self-hosted means more control and more operations. |
| Ingestion pipelines | Scheduled, containerised jobs. Schema validation, unit and range checks, duplicate detection, a quarantine queue, and provenance recorded per field: source, licence, retrieval date, method, confidence. Start with simple scheduled jobs; adopt an orchestrator (Airflow, Dagster or Prefect) when the number of sources grows. | An orchestrator brings retries and lineage but costs operating effort early on. |
| External data providers | **Categories:** partner energy data (metered generation and demand, under agreement); utility and regulator publications; population; elevation; solar and wind resource; roads and settlements; fibre routes (from operators, commercial); administrative boundaries. **Well-known public datasets to evaluate:** OpenStreetMap; WorldPop; JRC Global Human Settlement Layer; SRTM and Copernicus DEM; Global Solar Atlas; Global Wind Atlas; national census and boundary publications. **Verify licence and attribution terms for every dataset before use, especially for commercial use.** | Public data is broad but coarse and sometimes dated. Partner data is precise but needs agreements. Fibre data is commercially sensitive. |
| Map tiles | A commercial tile provider, or self-hosted vector tiles built from OSM data. **Verify the usage policy** before any production use of OpenTopoMap or similar public tiles. | Self-hosting costs operations effort; a commercial provider costs money and adds a privacy review. |
| Geospatial processing | Derive slope and elevation from a DEM, density within a defined buffer from population rasters, and distances to fibre and grid from vector layers. Store each derived metric with its method version. | Precomputation keeps queries fast but needs recomputation when the method or data changes. |
| Scoring and decision service | Extract `src/lib` into a versioned engine package. Keep it **deterministic and explainable**. Move constants and weights into versioned "methodology" records. Persist results with engine version, weight-set ID and input snapshot. Golden tests must reproduce the prototype's pinned scores (e.g. Gitugu 74.3) before any change. Decide openly on gate semantics (13.2). | Running on the server makes results authoritative and auditable. The same package can run in the browser for instant slider previews, provided the version is checked. |
| AI assistant | A server-side LLM provider behind the API. Answers come only through tool calls into the scoring service (rank, breakdown, gates, gate fixes, what-ifs) and the data API (facts with provenance). It quotes tool output and refuses when data is missing. Keep the deterministic local provider as a fallback, and reuse the `ChatProvider` seam (`src/chat/types.ts:62`). Turn the grounding test (`allowedNumbers`) into an evaluation harness. | Better language coverage, at the cost of model spend, latency, data-handling review and the risk of hallucination. Tool-only grounding and evaluations reduce that risk. |
| Reporting and export | A server-side report service: an HTML report rendered to PDF with a headless browser, plus CSV/JSON exports. Every report carries provenance, methodology version, settings, timestamp and disclaimers. Presentation video export is carried over from the prototype (see 3.17). | Headless rendering is simple and consistent but heavy at scale; use a queue. |
| Deployment | Containers on a managed platform. Managed PostgreSQL with PostGIS. Object storage. A CDN for the frontend. Infrastructure as code. Separate staging and production environments. Hosting region decided with data-residency input (Section 13). | A managed platform is faster to run but has lock-in and regional limits. |
| Monitoring | Structured logs, metrics, tracing, error tracking, uptime checks, data-freshness alerts and LLM cost and latency dashboards. | Low cost if adopted from the start. |
| Security | TLS everywhere. RBAC plus row-level security. A secrets manager. Dependency and container scanning. Rate limiting. Backups with tested restores. An audit log of data changes, scoring runs and exports. Threat model and penetration test before the pilot. Data-protection review for personal data and partner data under applicable law [legal review needed]. Self-host fonts so no third-party requests are made. | Up-front effort, but needed for investor and public-sector customers. |

### 11.3 What should NOT carry over from the prototype

| Prototype element | Why not | Replacement |
|---|---|---|
| Hard-coded `src/data/sites.ts` | No provenance, no updates without a release | Database + ingestion + admin console |
| Shared, unscaled profiles and flat demand | Misrepresent site energy | Site-specific time series |
| Static `surplus_kw` | Not derivable from the other fields; no time dimension | Surplus derived from profiles and commitments, with a documented method |
| Hand-set `modeFit` lens multipliers | Opaque; they change rankings | Lens defined as explicit weight sets or criteria, or removed |
| Record-level confidence only | Too coarse | Per-field provenance and confidence |
| Client-only state and logic | No security, no persistence, no audit | Authoritative server-side engine and storage |
| Weights and constants in code | Unversioned | Versioned methodology records |
| Regex intent parser as the main natural-language layer | Brittle, English only | LLM with tool calls; keep the regex provider as an offline fallback |
| "Decision Agent" naming and fixed recommendation | Overstates capability | "Assessment summary" generated from engine output (naming decision in Section 13) |
| Public OpenTopoMap tiles and the Google Fonts `@import` | Usage-policy and privacy concerns | Licensed or self-hosted tiles; self-hosted fonts |
| `ranked[1]` as runner-up | Can equal the selected site | Runner-up defined relative to the selection |
| One-line `main.tsx` composition and monolithic e2e script | Hard to maintain | Component structure; organised test suites in CI |

**What should carry over:** the engine's purity and per-gate `checks` and `breakdown` structures; the provenance tagging in the 3D page ("Dataset · confidence", "Engine", "Derived", "Simulated"); the honesty rules in the Community Impact and story scripts; the grounding and no-network tests; and the accessibility patterns.

---

## 12. Development Roadmap

No durations are given; the team should set them after Phase 1.

| Phase | Deliverables | Acceptance criteria |
|---|---|---|
| **1. Prototype stabilisation** | Tag a prototype release. Add CI that runs `npm run check`, `npm test` and `npm run test:e2e` with Chromium. Add an axe scan for the whole dashboard. Split `src/main.tsx` into components with no behaviour change. Record the known quirks (runner-up, gate vs PUE, surplus inconsistency) as decisions to take. | CI is green on every pull request. The pinned default scores (`src/chat/assistant.test.ts:66-70`) are unchanged. The dashboard axe scan finds no WCAG 2.1 A/AA violations. The e2e host allowlist still passes. |
| **2. Data validation** | A data dictionary for every field: definition, unit, method, buffer. A confidence rubric per field. Source research for the existing six sites. Site-specific profiles for at least one partner site. A licence register for every dataset. | Each field of each pilot site has a source record, licence status and per-field confidence. Each Illustrative value is either replaced or kept explicitly labelled. The team signs off the rubric. |
| **3. MVP architecture** | Architecture decision records for the backend language, identity provider, hosting region and tiles. Database schema. API contracts. Engine package extracted, with golden tests. Staging environment. Threat model. | Golden tests reproduce every pinned prototype score for both lenses. Staging is deployed by infrastructure as code. The threat model is reviewed. |
| **4. Core MVP implementation** | All "Must have" backlog items (MVP-M-01 to MVP-M-20). | Every Must item's acceptance criteria pass in CI or a recorded manual test. WCAG 2.1 AA scans are clean. Penetration-test findings rated high or critical are fixed. |
| **5. Pilot with real energy and infrastructure partners** | Data-sharing agreements signed. Partner data ingested. Assessments run with each persona. A feedback log. Should-have items prioritised from the feedback. | Pilot sites carry verified data per the rubric. Pilot users complete the core journeys (Section 7) without help. Issues are triaged. No data incidents. |
| **6. Commercial validation** | Pricing hypotheses tested. Customer interviews and letters of intent, recorded qualitatively. Support and onboarding process. Legal review of terms, liability wording and data processing. | Decisions recorded on pricing model, target customer and commercial responsibility (Section 13), with explicit go or no-go criteria agreed before the phase starts. |
| **7. Expansion** | More Kenyan counties. A multi-country data model. Provider integrations (MVP-F-01, MVP-F-02). Collaboration, enterprise features and matchmaking, as justified by Phase 6. | Each new country has a licence register and a validated data dictionary. Engine methodology is versioned per region. Integrations have monitoring and data-freshness alerts. |

---

## 13. Open Questions and Decisions

These are framed as questions with options. None is decided.

### 13.1 Business and governance

| Question | Options |
|---|---|
| Who owns the product and its roadmap? | A single product owner among the founders; shared ownership with a decision log; an external product lead |
| What is the pricing model? | Subscription per organisation or seat; pay per assessment or report; data licensing; success fee on matchmaking; free tier for public-sector planners |
| Who is the first paying customer? | Compute developers; renewable producers; investors and funds; development finance or donor programmes; county governments |
| What is GridSight's commercial responsibility? | Pure screening tool with a disclaimer; adviser with professional liability; broker or matchmaker taking part in deals |
| How fast should geographic expansion happen? | Kenya depth first; East Africa next; pan-African coverage on public data only |
| What are the operational requirements? | Business-hours support versus an uptime target; data refresh cadence (monthly, quarterly, event-driven) |
| Open source or proprietary? | Open engine with a proprietary data service; fully proprietary; open methodology documentation only |

### 13.2 Data, methodology and regulation

| Question | Options |
|---|---|
| Data licensing: can each dataset be used commercially and redistributed in reports? | Licence register with legal review per dataset; restrict to partner data where unclear |
| Energy partnership agreements: what data, under what terms? | Data-sharing agreements; reciprocal value (free assessments); paid data access |
| Which regulatory requirements apply to electricity sale to a co-located facility, to data centre siting and to data processing? | Engage specialist counsel and relevant authorities [legal review needed]; document per project. This document draws no conclusion. |
| Should the power gate compare surplus with the IT load (current) or with facility demand (IT load × PUE)? | Keep the IT load; switch to facility demand; offer both with a stated default |
| Should surplus be hourly rather than a single kW figure? | Single figure plus covered hours; hourly matching with a minimum coverage threshold; probabilistic availability |
| What should the "New Investment Sites" lens mean? | Remove it; define it as a separate weight set; define it from investment data such as greenfield capacity potential |
| Who sets and approves the default weights and thresholds? | Internal methodology board; customer-specific weight sets; external advisory review |
| Hosting region and data residency? | Kenyan or regional hosting; global cloud region with a contractual review [legal review needed] |
| Community engagement: what is GridSight's role? | Out of scope with a clear disclaimer; record consultation status as a data field; partner with community-engagement organisations |

### 13.3 Product and technology

| Question | Options |
|---|---|
| Should the "Deterministic Decision Agent" be renamed? | Keep it; rename it "Assessment summary"; replace it with an assistant-generated summary built on the engine |
| Which LLM provider for the assistant, and what data may it see? | Any provider behind a backend with data-processing terms; self-hosted open model; deterministic provider only for the MVP |
| What is the role of the 3D simulation? | Sales and storytelling tool only; product feature for each assessment; retire it after the pilot |
| Which languages? | English only; English and Swahili; more later |
| Backend language? | TypeScript throughout; TypeScript API with Python geospatial jobs; Python throughout |
| Should the MVP support offline or low-bandwidth use? | Not at the MVP; a cached read-only mode; full offline mode |

---

## Appendix A: Glossary

| Term | Meaning in GridSight |
|---|---|
| AI inference | Running a trained AI model to answer requests; distinct from training a model |
| IT load | Power drawn by computing equipment. The "Target AI compute load" slider. |
| PUE (power usage effectiveness) | Total facility power ÷ IT power. Prototype assumption: 1.3 (`src/lib/scoring.ts:4`). |
| Facility demand | IT load × PUE; shown for context and used in the renewable score |
| Community demand | `community_demand_kw`; always counted before any surplus |
| Surplus (estimated usable / potential) | `surplus_kw`: modelled power left after community needs. Not contracted and not guaranteed. |
| Hard gate | A must-pass screen: power, slope or density. Failing sites rank below all passing ones. |
| Density cap / land-buffer constraint | The "Max Population Density" slider used by the density gate |
| Lens / mode | "Surplus Energy Sites" or "New Investment Sites"; scales scores by `modeFit` |
| Lens fit (`modeFit`) | Hand-set percentage per site and lens |
| Factor score | One of five 0–100 scores: renewable, energy need, jobs, infrastructure, spatial |
| Blended score | Weighted sum of factor scores before the lens |
| Composite score | Blended score × lens fit, rounded to one decimal place |
| Normalised weights | Slider weights converted to shares that sum to 1 |
| Spatial (topography) score | 35% elevation, 35% slope, 30% density suitability |
| Energy need ("neglect") | 0.4 unserved + 0.3 rationing + 0.3 untapped resource indices |
| Covered hours | Hours where modelled generation ≥ community demand + IT load |
| Runner-up | The #2 site in the current ranking (`ranked[1]`) |
| Confidence label | Confirmed, Modelled, Pending verification or Illustrative, per site record |
| Marker status | Green "Passes screen" (passes and score above 70), amber "Trade-offs", red "Fails gate" |
| Scenario (3D) | Engine re-run with the site's own generation source switched off |
| Direct / Potential / Illustrative benefit | Community Impact tiers (Section 8) |
| Beat / scene | Units of the "See GridSight in Action" walkthrough |
| PPA (power-purchase agreement) | Contract to buy electricity; none is held for any site |
| Mini-grid | Local generation and distribution network serving a community, on or off the main grid |
| PostGIS | Geospatial extension for PostgreSQL |
| OIDC | OpenID Connect, a standard sign-in protocol |
| RBAC | Role-based access control |
| Golden test | A test that pins known outputs so a port or refactor cannot change results unnoticed |

## Appendix B: How to run the project

Requirements: Node.js and npm. The Node version is **not pinned** (no `engines` field or `.nvmrc`); confirm the team's version. Version 24 was used while preparing this document. `npm run test:e2e` also needs Google Chrome, or set `CHROME_PATH`, or run `npx playwright-core install chromium` (`README.md:15`).

| Command | Script (`package.json`) | What it does |
|---|---|---|
| `npm install` | — | Install dependencies |
| `npm run dev` | `vite` | Development server |
| `npm test` | `vitest run` | Unit tests (79; 61 at `c0fa242`) |
| `npm run check` | `tsc -b --pretty false` | Type-check |
| `npm run build` | `tsc -b && vite build` | Type-check and production build to `dist/` |
| `npm run test:e2e` | `npm run build && node e2e/dashboard.e2e.mjs` | Build, then browser and axe checks with external requests blocked |
| `npm run test:export` | `npm run build && node e2e/export.e2e.mjs` | Build, record the full narrated video in Chrome, inspect it with ffprobe/ffmpeg (needs ffmpeg on the PATH; about 10 minutes) |

No API keys or environment variables are required (`README.md:17`).

## Appendix C: How the figures in this document were checked

- `npx vitest run` on 2026-12-16 passed: 5 files, 61 tests (before audio and export). On 2026-12-17, after them: 7 files, 79 tests.
- The worked example and the all-sites tables (6.10) were computed by hand from the code. They were confirmed with a throwaway `vite-node` script, kept outside the repository, that imports `rankSites`, `scoreSite`, `spatialScore`, `coveredHours` and `runDecisionAgent` and prints results at `DEFAULT_SETTINGS`. They match the pinned values in `src/chat/assistant.test.ts:68-69`.
- Walkthrough durations (3.14) came from a second throwaway script calling `buildSimulation` and `buildStory` at 12:00 with all sources on.
- `npm run test:e2e` on 2026-12-17 and again on 2026-12-18 (after the final changes): 176/176 browser checks passed.
- `EXPORT_RUNS=full,voice,mp4 npm run test:export` on 2026-12-18, in headless Chrome 158 on Linux with software WebGL (0.6–0.7 fps): 22/22 checks passed.
  - Full video (WebM VP9/Opus, 1920×1080): 232.6 s against 231.5 s expected; progress line within 1.1 s of each frame's timestamp (frames here take about 1.5 s to draw); −15.9 LUFS integrated, true peak −2.8 dBTP, music 15.4 LU under the first narration line.
  - Narration only (720p): 31 of 32 lines started within 0.35 s of their beat; mean offset 0.093 s.
  - MP4 (720p): this Chrome offers H.264 + Opus (no AAC encoder on Linux); the file had exactly those codecs, and the finished dialog warned about Opus.
  - On a machine with a GPU, frames arrive about 50× faster, so the per-frame lag shrinks to about 30 ms. That was not measured here.
