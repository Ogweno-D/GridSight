# GridSight AI

GridSight AI is a prototype geospatial decision-support dashboard for identifying Kenyan locations that may suit distributed, renewable-powered AI inference facilities. It helps renewable developers, investors and planners compare energy, community, fibre and terrain signals without claiming power availability or engineering approval.

## Run it

```bash
npm install
npm run dev
npm test
npm run build
npm run test:e2e   # builds, then runs browser checks (dashboard, assistant, 3D simulation; incl. axe-core accessibility scans)
npm run test:export  # builds, records the full narrated video in Chrome and inspects the file with ffprobe (~10 min)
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
e2e/export.e2e.mjs      full-length video export check run by `npm run test:export`
scripts/narration/      offline narration generator (Kokoro-82M; not used at runtime)
docs/                   prototype & MVP handover and the MVP feature backlog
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

### See GridSight in Action

A guided walkthrough, played inside the same 3D scene, showing how GridSight could be implemented for the selected site. Start it with **See GridSight in Action** at the top left of the scene. It runs on its own, with a short caption, spoken narration and subtitles for each step (see *Sound, narration and captions* below):

1. **Meet the community**: wide view of homes, shops, the school, clinic, market and the existing power plant, with people going about their day.
2. **Where the energy comes from**: generation flows from the plant to the substation, community demand is served first, and an energy column splits the capacity into community demand, capacity not counted as surplus, and potential surplus. The surplus waits at a possible connection point; nothing is supplied to a data centre yet.
3. **GridSight at work**: the seven checks drawn on the landscape: energy and demand, the power gate (the requested IT load stands beside the surplus; any shortfall shows in red), population density (hex shading over the settlement against the cap), slope (a slab tilted to the measured angle under the limit), fibre and grid connection, compute fit (a 24-hour ring of covered hours around a blueprint of the facility), and the engine's verdict.
4. **Building it: a proposed scenario**: site preparation, prefabricated modules lifted in by crane, battery, power connection, fibre and cooling, labelled *Proposed · illustrative*.
5. **How it runs**: power in, racks switching on (the module count follows the compute demand), cooling and fibre traffic.
6. **What could change for the community**: potential jobs, local suppliers (a matatu, a food vendor, a contractor's delivery), training, shared fibre or grid upgrades only where agreed, possible energy revenue for the renewable project, and more local trade.
7. **The complete picture**: a wide view and a summary of the site's figures; for a passing site, **Show before / Show after** compares the landscape with and without the project.

**Controls:** play/pause, previous and next scene, scene dots, replay from the start, a narration-text toggle and **Explore freely**, which returns to the normal view. Dragging the scene or using the zoom/rotate buttons takes over the camera until the next scene; the reset-camera button returns to the story's shot. The card also lets you change the site and compute demand mid-story. The walkthrough follows the engine immediately.

**A failing site is never shown as a deployment.** The engine's verdict picks the story. If the site fails a hard gate, scene 4 becomes *Implementation on hold*: only a red blueprint, the failing gate's overlay, and an engine-backed way forward (**Replay at 400 kW** if a lower load on the slider would pass, **Replay with …** for the best-ranked passing site). Scene 5 explains why nothing can run, for example "420 kW of potential surplus can't power 500 kW". Scene 6 shows the community unchanged and projects no benefits.

What is real and what is not:

- **From the data and engine:** every figure in the captions and summary, the energy column's proportions, the density shading ratio, the slope angles, the covered hours, the verdict, rank and score, the highest passing load and the suggested site (`buildSimulation`, `rankSites`). The script only branches on the engine's result; it never computes a gate.
- **Illustrative or potential** (tagged in the scene and on the card): construction, buildings and their sizes, module count, people, vehicles, the kiosk and training tent, fibre extensions, energy payments and every benefit. The copy says "could", never "will"; jobs, prices, free electricity and infrastructure are never promised.

Each beat lasts long enough to read its narration aloud (about 165 words a minute). A passing site's walkthrough takes about 3½ minutes; a failing site's is under 3. With reduced motion, beats change in steps with no camera flights or animation. The controls work with keyboard and touch, the current step is announced to screen readers, and on phones the card scrolls while the controls stay pinned. The Community Impact pins and panel step aside during the walkthrough. It adds no dependencies and makes no network requests (the narration chunk is part of the app and is fetched when the 3D page opens).

Module layout: `story/script.ts` (pure script: scenes, beats, timing, branches; no three.js), `story/StoryOverlay.tsx` + `story.css` (card and controls), `story/clock.ts`, `story/story.test.ts`; `scene/storyDirector.ts` (camera shots, construction progress, overlays, people and labels for each beat), `scene/analysisOverlays.ts`, `scene/people.ts` and `scene/storyProps.ts`. The existing scene objects gained small hooks: staged construction in `facilities.ts`, `kit.riser`, `EnergyFlow.reveal` and `terrain.setSlopeOverlay`. At full build, explore mode looks unchanged.

### Sound, narration and captions

The walkthrough is narrated. The click on **See GridSight in Action** is the gesture browsers require before audio can start, so sound begins with the story and never before.

- **Narration** explains each beat in plain English. It follows the engine's verdict: lines that state an outcome (each gate, the verdict, why nothing is built, the way forward) have a variant per outcome, picked from the same `SimulationModel` and `StoryPlan` the card uses. The voice never reads out figures; the card and captions show them with their provenance tags. Benefit lines always say "could" and name what is not on record ("None are guaranteed", "No such agreement exists yet"). Script: `audio/voiceover.ts`.
- **Voice**: 53 clips generated offline with the open-weight [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) model (Apache-2.0, voice `af_heart`) through `kokoro-onnx` (MIT), loudness-normalised to −18 LUFS. There is no runtime TTS, API or key. The clips are bundled into a lazily loaded app chunk that is decoded locally, so playing them makes no request of its own. To change a line, edit `VOICE_LINES` and regenerate (`scripts/narration/README.md`); a unit test fails if a clip's text no longer matches the script. A recorded human voice can replace the files one for one.
- **Music and effects** are original and synthesised live with Web Audio (`audio/music.ts`, `audio/ambience.ts`), with no audio files and no licensing questions. A slow D-major pad changes layers by scene. Effects are subtle: wind, water near a hydro plant, a low hum and fans around the facility, construction taps, soft pass/fail tones as each check completes, and a whoosh between scenes. Music sits about 14 dB under the voice and ducks further while it speaks. Everything fades in and out, through a gentle compressor.
- **Sync**: the story clock is the single source of time. Each tick starts the current beat's line at the matching offset, so pause, resume, unmute mid-beat and scene jumps stay in step. While the voice is audible, a beat whose line is longer than the beat is stretched, shifting later beats (`fitPlanToVoice`); default pacing is unchanged when muted or narration is off.
- **Controls** (top left during the walkthrough): mute/unmute with a live status (*Narrating*, *Sound on*, *Muted*, *Paused*, *Loading narration…*), **captions** on/off, and **Sound settings**: volume, narration, background music, sound effects, captions and *Replay "…" with narration* (restarts the current scene so picture and voice stay together). Preferences are remembered.
- **Captions** show the spoken words, timed by the story clock, above the story card. They keep running when muted, so the walkthrough stays understandable without sound. The card's *Narration text* toggle still shows the detailed written narration.

### Download 3D Presentation

**Download 3D Presentation** (in the header) records the same walkthrough as a video for slides, pitches and meetings. It does not use a second animation: it captures the existing scene, story director, engine figures and audio.

- **How it works**: during recording the scene renders at a fixed 16:9 size (896×504 CSS px, with the pixel ratio scaled to the output width, so nothing is stretched), keeps full quality, and calls back after every frame. A compositor (`export/compositor.ts`) draws that WebGL frame onto a 1920×1080 canvas, together with the stage background, the HTML labels redrawn from their on-screen boxes and a caption band. The band shows the scene, the caption, the spoken subtitles and the beat's facts with the same provenance tags as the card (*Dataset · Modelled*, *Engine*, *Illustrative*, *Potential*). Title and end cards carry the honesty notes. `canvas.captureStream(30)` provides the video and the Web Audio engine's `MediaStreamAudioDestinationNode` the sound (tapped before the page's volume and mute, which don't affect the file). `MediaRecorder` encodes both.
- **Formats** are chosen from what the browser can actually record: WebM VP9+Opus, then VP8+Opus, then one MP4 option labelled with its real codecs: H.264+AAC where the browser can encode AAC, otherwise H.264+Opus (Chrome on Linux has no AAC encoder). Firefox offers only WebM. PowerPoint and Keynote work best with H.264+AAC MP4; if an MP4's codecs are ones slide software often can't play, the finished dialog says so. WebM files get their duration written into the header after recording (`export/webmDuration.ts`), because MediaRecorder leaves it out and some players can't seek without it. If a browser can't record at all, the dialog explains why and offers the captions file and a screen-recording route instead.
- **While recording**: a live preview of the exact frames, the current scene, percentage, time remaining and **Cancel**. Recording is real time (about 4 minutes for a passing site). If the tab is hidden, recording and story pause together and resume on return. A watchdog stops cleanly if the 3D view stops drawing. The title card, walkthrough and end card all follow one recording clock, and each narration line is scheduled on the audio clock, so picture and voice stay together even on a slow device (where the video simply has fewer frames per second).
- **When done**: the file downloads automatically as `GridSight-AI-3D-Product-Demo_<Site>_<load>kW_<date>.webm|mp4`. The dialog lists what the browser reads back from the file (resolution, length, video ✓ / audio ✓, size), with **Download again** and **Captions (.vtt)** (WebVTT aligned to the video, also downloadable before recording). Temporary object URLs are revoked.
- **Options**: format, 1920×1080 or 1280×720, narration, music, effects and burned-in captions. The video always includes camera movement, even if the device prefers reduced motion; the page itself still honours it.

`npm run test:export` records the full video in Chrome and checks the file with ffprobe/ffmpeg: codecs, resolution, duration, frame rate and loudness balance. It also checks sync: the burned-in progress line is compared with frame timestamps, and the speech onsets with the walkthrough's beat schedule.

Module layout: `audio/` (`voiceover.ts` script, variants, timing and captions; `audioEngine.ts` Web Audio graph; `music.ts`, `ambience.ts`; `useStoryAudio.ts`; `AudioControls.tsx`, `StoryCaptions.tsx`; `narration/` clips and manifest), `export/` (`useVideoExport.ts`, `compositor.ts`, `mediaFormats.ts`, `webmDuration.ts`, `ExportDialog.tsx`). The scene gained one optional hook, `setRecording` / `surface` in `createEnergyScene.ts`; without it, explore mode and the walkthrough behave exactly as before.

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
