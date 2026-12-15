# GridSight AI

GridSight AI is a prototype geospatial decision-support dashboard for identifying Kenyan locations that may suit distributed, renewable-powered AI inference facilities. It helps renewable developers, investors and planners compare energy, community, fibre and terrain signals without claiming power availability or engineering approval.

## Run it

```bash
npm install
npm run dev
npm test
npm run build
npm run test:e2e   # builds, then runs browser checks (dashboard + assistant, incl. axe-core accessibility scan)
```

`test:e2e` drives an installed Google Chrome. Set `CHROME_PATH` to use another Chromium binary, or run `npx playwright-core install chromium`. It blocks map tiles and web fonts during the run, so results are deterministic and no data leaves the machine.

No API keys or environment variables are required. The Decision Agent and the Ask GridSight assistant run entirely in the browser. The Decision Agent is an explicitly labelled deterministic offline analysis: it explains the current screening calculations and never invents measurements.

## Stack and structure

React, TypeScript, Vite, Leaflet/React-Leaflet, OpenTopoMap, Recharts and Lucide icons.

```
src/data/sites.ts       prototype site inputs and 24-hour profiles
src/types/site.ts       typed domain model
src/lib/scoring.ts      deterministic screen and weighted rankings
src/lib/feasibility.ts  hard gates (power, slope, density)
src/lib/analysis.ts     structured offline decision analysis
src/lib/dashboard.ts    shared labels, slider limits, defaults and map-marker rules
src/chat/               "Ask GridSight" assistant (see below)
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
