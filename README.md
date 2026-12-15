# GridSight AI

GridSight AI is a prototype geospatial decision-support dashboard for identifying Kenyan locations that may suit distributed, renewable-powered AI inference facilities. It helps renewable developers, investors and planners compare energy, community, fibre and terrain signals without claiming power availability or engineering approval.

## Run it

```bash
npm install
npm run dev
npm test
npm run build
```

No API keys or environment variables are required. The Decision Agent is an explicitly labelled deterministic offline analysis: it explains the current screening calculations and never invents measurements.

## Stack and structure

React, TypeScript, Vite, Leaflet/React-Leaflet, OpenTopoMap, Recharts and Lucide icons.

```
src/data/sites.ts       prototype site inputs and 24-hour profiles
src/types/site.ts       typed domain model
src/lib/scoring.ts      deterministic screen and weighted rankings
src/lib/analysis.ts     structured offline decision analysis
src/main.tsx            responsive dashboard composition
```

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
