# GridSight AI

GridSight AI is a prototype geospatial decision-support dashboard for identifying Kenyan locations that may suit distributed, renewable-powered AI inference facilities. It helps renewable developers, investors and planners compare energy, community, fibre and terrain signals without claiming power availability or engineering approval.

## Run it

```bash
npm install
npm run dev
npm test
npm run build
npm run test:e2e   # builds, then runs browser checks (dashboard, assistant, 3D simulation; incl. axe-core accessibility scans)
```

`test:e2e` drives an installed Google Chrome. Set `CHROME_PATH` to use another Chromium binary, or run `npx playwright-core install chromium`. It blocks map tiles and web fonts during the run, so results are deterministic and no data leaves the machine.

No API keys or environment variables are required. The Decision Agent and the Ask GridSight assistant run entirely in the browser. The Decision Agent is an explicitly labelled deterministic offline analysis: it explains the current screening calculations and never invents measurements.

## Stack and structure

React, TypeScript, Vite, Leaflet/React-Leaflet, OpenTopoMap, Recharts, Lucide icons and three.js (3D simulation only, loaded on demand).

```
src/data/sites.ts       prototype site inputs and 24-hour profiles
src/types/site.ts       typed domain model
src/lib/scoring.ts      deterministic screen and weighted rankings
src/lib/feasibility.ts  hard gates (power, slope, density)
src/lib/analysis.ts     structured offline decision analysis
src/lib/dashboard.ts    shared labels, slider limits, defaults and map-marker rules
src/chat/               "Ask GridSight" assistant (see below)
src/simulation/         3D energy-infrastructure simulation at #/simulation (see below)
src/main.tsx            responsive dashboard composition
e2e/dashboard.e2e.mjs   browser checks run by `npm run test:e2e`
```

## Ask GridSight assistant

A plain-language assistant that sits alongside the dashboard. Open it with the **Ask GridSight** button (bottom of the map column on desktop, bottom-right on tablets, a round button on phones) or with **Ask GridSight about …** at the bottom of the site details.

It explains suitability, scores and each hard gate; answers questions about energy surplus, compute load (IT load × PUE), population density, terrain and fibre; compares sites; runs "what if" settings through the engine without changing the dashboard; and, when asked ("select Lodwar", "set the load to 600 kW", "switch to new investment sites", "reset weights"), changes the dashboard through its own controls, with **Undo**.

Guarantees:

- **Fully local and deterministic.** No external AI service, network call, SDK or API key.
- **No invented figures.** Every number comes from the site data, the engine output the dashboard renders, or the current settings. Questions about data GridSight does not hold (costs, temperature, latency, unknown places) get "GridSight doesn't hold that" rather than a guess.
- **No duplicated logic.** Scores, gates, covered hours and marker colours come from `src/lib`; the engine exposes per-gate `checks` and a score `breakdown` for explanation. Gate fixes such as "would pass at 200 kW" are found by re-running `evaluateFeasibility` at each slider step.
- **Not a recommender.** It reports the current screening rank and repeats the existing Decision Agent guidance.

Module layout (`src/chat/`):

```
types.ts          DashboardSnapshot, reply blocks, DashboardAction, ChatProvider interface
knowledge.ts      deterministic "tools" over the snapshot and engine (gate fixes, what-ifs, score build-up…)
intents.ts        rule-based message understanding (sites, topics, commands, what-ifs)
replies.ts        plain-language answers built from knowledge.ts facts
commands.ts       explains/plans dashboard changes and their undo
localProvider.ts  ChatProvider that wires the above together
actions.ts        applies actions via the dashboard's own state setters; section navigation
ChatAssistant.tsx accessible, responsive, non-modal chat UI; chat.css holds its prefixed styles
```

### Adding a language model later (if approved)

Implement `ChatProvider` (in `types.ts`) and pass it as `<ChatAssistant provider={…}/>`. The provider should call **your own backend endpoint**; keep model API keys server-side, never in this frontend bundle. Give the model the `DashboardSnapshot` and the `knowledge.ts` functions as tools. Have it return `ChatReply` blocks quoting tool output, and keep dashboard changes as `DashboardAction`s so they still go through the same setters and undo flow. The local provider remains the offline fallback.

## 3D simulation

Open it with **3D Simulation** in the dashboard header (or go to `#/simulation`). It is a conceptual, isometric diorama of a renewable-powered AI inference site in Kenya: solar farm, hydro plant (reservoir, dam, penstocks, powerhouse), a geothermal plant for geothermal sites, substation, battery storage, a modular data centre with cooling, a fibre link, and a community with homes, shops, a school, a clinic and a market. Animated flows show generation, community demand (served first), potential surplus (dashed: not guaranteed), compute supply, battery charge/discharge and fibre traffic; a legend explains each.

It opens with the dashboard's selected site and settings and never changes them. Controls: site, compute demand (IT load), time of day, solar/hydro (and geothermal) generation, battery and community layers, labels, **Reset simulation**, and camera zoom/rotate/reset (drag to orbit, scroll or pinch to zoom, right-drag to pan; arrow keys and +/- when the scene has focus).

What is real and what is not:

- **Site figures** (capacity, community demand, potential surplus, fibre distance) are the dataset values, tagged with the site's confidence label.
- **Feasibility, rank, score, facility demand and covered hours** come from the existing engine (`rankSites`, `evaluateFeasibility`, `facilityDemand`, `coveredHours`). Nothing is re-implemented; `src/simulation/simulation.test.ts` checks this and scans the module for gate/score formulas.
- **Switching off a site's own source** (the source behind its hourly profile) re-runs the engine with no generation and is labelled *Scenario*: the data model has no per-source split. Other sources in the scene are illustrative and change no figures.
- **Illustrative only** (labelled *Simulated*): geometry, distances, routes, flow animation speed, the battery (GridSight holds no storage data), the number of data-centre pods, and landscape/settlement styling. Flow bead density is scaled from the site's kW figures, but the animation itself is illustrative.

Module layout (`src/simulation/`): `model.ts` (pure data layer over the engine), `SimulationPage.tsx`, `SimulationControls.tsx`, `SimulationMetrics.tsx`, `SimulationLegend.tsx`, `EnergyInfrastructureScene.tsx` (WebGL host with fallback), `route.ts` (hash route) and `scene/` (terrain, vegetation, generation, grid infrastructure, facilities, community buildings, energy flows).

The scene caps pixel ratio, merges static geometry, and steps quality down on slow devices (lower resolution, then no shadows, then on-demand drawing). It releases all GPU resources when you leave the page. Without WebGL it shows a message and the figures still work.

### Community Impact

Explains, in everyday language, how a community could benefit if a renewable-powered AI inference site were built responsibly nearby, and what is *not* promised.

- **In the scene:** pins mark homes, local shops, the market, the school, the health centre, the renewable energy facility, the substation and storage, the data centre and the fibre route. Click a pin, or the building itself, to open its explanation; the camera glides it into view beside the panel. Illustrative technicians, a security guard, trainees, vendors, shoppers and road traffic show the kinds of activity described.
- **Community Impact panel** (minimised to a pill by default, so it never hides the scene): six benefit areas: A local employment, B local businesses, C better use of renewable energy, D infrastructure, E skills and technology, F local economic activity. Each lists possible opportunities, the GridSight figures that apply to the site, and "what this does not promise".
- **Controls and metrics:** a **Community Impact** switch shows or hides the panel, pins and people. The live figures include a **Community impact opportunities** count.

How the benefits are labelled:

- **Direct**: backed by a signed agreement or verified project commitment. GridSight holds none for any site, so this list is always empty and the panel says so.
- **Potential**: could arise if a project is implemented responsibly. These count only while GridSight's engine passes the site at the chosen compute load. Otherwise they show as **On hold** (for example, Gitugu above 420 kW).
- **Illustrative**: the people, vehicles and pins drawn in the scene. They are not forecasts.

Community demand is always shown as served first; the data centre is only considered for the modelled potential surplus and is never shown taking power from homes. The panel never promises free or cheaper electricity, jobs for everyone, universal fibre access or guaranteed infrastructure improvements. Site figures come from the dataset and the engine (community demand, surplus, compute load, facility demand, jobs score, fibre distance, energy-need scores); where GridSight holds no data (job numbers, procurement, training partnerships, economic impact), the panel says "Not held".

Module layout (`src/simulation/impact/`): `benefits.ts` (plain-language content, tiers, engine-linked status, click zones; no three.js), `CommunityImpact.tsx` + `impact.css` (panel), `impactLayer.ts` (pins, click picking, highlight ring, illustrative people and traffic), `icons.ts` (pin icons), `impact.test.ts`.

## Screening model

Facility demand is `target IT load × PUE`; PUE is visibly set to the prototype assumption of **1.3**. The hard power screen compares estimated surplus to the selected IT load, alongside a 12° maximum slope and the user-controlled population-density land-buffer cap (default **3,500 people/km²**). Passing sites always rank ahead of failed sites. Renewable, energy-need, jobs, infrastructure and spatial scores are calculated deterministically and combined using the adjustable, automatically normalised weights. The spatial score rewards elevation above 1,500 m and density between 100–1,200 people/km², while penalising slope, congestion above 2,500 people/km², and very sparse communities below 30 people/km².

Gitugu inputs are team-supplied prototype references: 533 kW hydro capacity, 105 kW solar capacity pending confirmation, 420 kW modelled off-peak surplus, ~1,680 m elevation, 6° slope and 4.5 km modelled fibre distance. Other site values are deliberately marked **Illustrative** or **Pending verification**.

## Confidence and limitations

- **Confirmed**: independently supported in a future data pipeline.
- **Modelled**: a prototype calculation, not a commercial commitment.
- **Pending verification**: needs source validation.
- **Illustrative**: demonstration-only input.

Generation profiles and surplus are modelled. Installed capacity, hourly generation, and generation minus community demand do not establish commercially available power or 24/7 service. Before investment, verify land, community consent, permits, dispatch rights, interconnection, fibre, resource data and commercial contracts.

Future work: authenticated source integrations, utility and regulatory workflows, secure backend LLM assistance, exportable diligence packs and scenario persistence.
