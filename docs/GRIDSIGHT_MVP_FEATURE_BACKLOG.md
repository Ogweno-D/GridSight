# GridSight AI: MVP Feature Backlog

| | |
|---|---|
| **Purpose** | The team's implementation checklist for the MVP defined in Section 10 of [GRIDSIGHT_PROTOTYPE_AND_MVP_HANDOVER.md](GRIDSIGHT_PROTOTYPE_AND_MVP_HANDOVER.md) |
| **Status** | Draft for founding-team review |
| **Date** | 2026-12-16 |
| **Branch** | `feat/3d-simulation`, prototype at commit `c0fa242` |

**How to use this backlog**

- **Priorities:**
  - **Must have**: required for the MVP launch (Handover 10.1);
  - **Should have**: strengthens the MVP, not a launch blocker (Handover 10.2);
  - **Could have**: low-cost improvements if capacity allows;
  - **Future**: post-MVP roadmap (Handover 10.3).
- **IDs:** `MVP-M-nn` (Must), `MVP-S-nn` (Should), `MVP-C-nn` (Could), `MVP-F-nn` (Future).
- **Done** means every acceptance criterion is shown by an automated test or by a recorded manual test.
- References such as "Handover 6.10" point to sections of the handover document.
- **[source needed]** and **[legal review needed]** mark items that need outside input. No criterion depends on an invented figure.

---

## Summary

| ID | Feature | Priority | Depends on | Roadmap phase |
|---|---|---|---|---|
| MVP-M-01 | Site data model and geospatial database | Must | — | 3–4 |
| MVP-M-02 | Data ingestion with validation | Must | M-01, M-03 | 4 |
| MVP-M-03 | Data provenance and confidence labelling | Must | M-01 | 2–4 |
| MVP-M-04 | Admin data management console | Must | M-01, M-02, M-03, M-06, M-07 | 4 |
| MVP-M-05 | Authentication (user accounts) | Must | — | 3–4 |
| MVP-M-06 | Authorisation: organisations and roles | Must | M-05, M-01 | 4 |
| MVP-M-07 | Audit logging | Must | M-05, M-06 | 4 |
| MVP-M-08 | Scoring and feasibility service | Must | M-01, M-03 | 3–4 |
| MVP-M-09 | Explainable scoring and assessment summary | Must | M-08, M-03 | 4 |
| MVP-M-10 | Geospatial site discovery map | Must | M-01, M-08 | 4 |
| MVP-M-11 | Generation and demand modelling | Must | M-01, M-02, M-03 | 2–4 |
| MVP-M-12 | Population density and spatial constraints | Must | M-01, M-02, M-03 | 2–4 |
| MVP-M-13 | Infrastructure suitability | Must | M-01, M-02, M-03 | 2–4 |
| MVP-M-14 | Site comparison | Must | M-08, M-09 | 4 |
| MVP-M-15 | Saved assessments | Must | M-05, M-06, M-08 | 4 |
| MVP-M-16 | Site assessment reports and data export | Must | M-09, M-15, M-03 | 4 |
| MVP-M-17 | Accessibility (WCAG 2.1 AA) | Must | — (applies to every UI item) | 1–4 |
| MVP-M-18 | Security baseline and data governance | Must | M-05, M-06 | 3–4 |
| MVP-M-19 | Monitoring and operations basics | Must | M-01 | 3–4 |
| MVP-M-20 | CI, test suites and quality gates | Must | — | 1–4 |
| MVP-S-01 | Assistant grounded on structured data | Should | M-08, M-09, M-03, M-07, M-18 | 4–5 |
| MVP-S-02 | Presentation video export | Should | M-16, M-15, S-03 | 4–5 |
| MVP-S-03 | 3D simulation and walkthrough on MVP data | Should | M-08, M-11, M-03 | 4–5 |
| MVP-S-04 | Community Impact with agreements register | Should | S-03, M-04, M-03 | 5 |
| MVP-S-05 | Scenario and sensitivity analysis | Should | M-08, M-15 | 4–5 |
| MVP-S-06 | Data freshness monitoring | Should | M-02, M-03, M-19 | 5 |
| MVP-S-07 | Methodology and weight-set management | Should | M-08, M-04, M-07 | 5 |
| MVP-S-08 | Privacy-preserving product analytics | Should | M-18 | 5 |
| MVP-C-01 | Swahili localisation | Could | M-17 | 5–6 |
| MVP-C-02 | Low-bandwidth, cached read-only mode | Could | M-10, M-15 | 6 |
| MVP-C-03 | Self-service bulk data upload for partners | Could | M-02, M-04 | 5–6 |
| MVP-C-04 | Report templates and organisation branding | Could | M-16 | 6 |
| MVP-C-05 | Read-only partner API | Could | M-06, M-08, M-18 | 6 |
| MVP-F-01 | Verified energy-provider integrations | Future | M-02, M-11, S-06 | 7 |
| MVP-F-02 | Live or regularly updated energy data | Future | F-01, S-06 | 7 |
| MVP-F-03 | Advanced investor reporting | Future | M-16, S-05 | 7 |
| MVP-F-04 | Collaboration | Future | M-15, M-06, M-07 | 7 |
| MVP-F-05 | Commercial matchmaking | Future | F-01, M-15, M-06 | 7 |
| MVP-F-06 | Enterprise access | Future | M-05, M-06, M-18 | 7 |
| MVP-F-07 | Wider African coverage | Future | M-01, M-02, M-12, M-13, S-07 | 7 |

## Dependency note

The critical path for the MVP:

1. **Data foundation.** M-01 → M-03 → M-02, then the three data-derivation items: M-11, M-12 and M-13. Phase 2 (data validation) can start on M-11, M-12 and M-13 as research and specification before M-01 exists.
2. **Identity.** M-05 → M-06 → M-07. This runs in parallel with the data foundation.
3. **Engine.** M-08 needs M-01 and M-03 for authoritative inputs. Its golden tests can start immediately against the prototype dataset.
4. **User-facing value.** M-09, M-10 and M-14 need M-08. M-15 needs identity plus M-08. M-16 needs M-09, M-15 and M-03.
5. **Cross-cutting.** M-17, M-18, M-19 and M-20 apply from the first commit and are not "last-mile" tasks.

```mermaid
flowchart LR
  M01["M-01 Data model"] --> M03["M-03 Provenance"]
  M03 --> M02["M-02 Ingestion"]
  M02 --> M11["M-11 Energy profiles"]
  M02 --> M12["M-12 Density and terrain"]
  M02 --> M13["M-13 Infrastructure"]
  M01 --> M08["M-08 Scoring service"]
  M03 --> M08
  M08 --> M09["M-09 Explainable scoring"]
  M08 --> M10["M-10 Map"]
  M09 --> M14["M-14 Comparison"]
  M05["M-05 Authentication"] --> M06["M-06 Roles"]
  M06 --> M07["M-07 Audit log"]
  M06 --> M15["M-15 Saved assessments"]
  M08 --> M15
  M15 --> M16["M-16 Reports"]
  M09 --> M16
  M07 --> M04["M-04 Admin console"]
  M02 --> M04
```

---

## Must have

### MVP-M-01: Site data model and geospatial database

- **Description.** Replace the hard-coded `src/data/sites.ts` with a PostgreSQL + PostGIS schema covering:
  - sites (point or polygon geometry);
  - site attributes;
  - hourly time series;
  - data sources;
  - derived metrics;
  - methodology versions;
  - assessments.

  The schema must represent every field of the prototype `Site` type (Handover 5.3), plus grid infrastructure, which the prototype lacks.
- **User problem.** Users cannot trust or update data that lives in code. Six sites are not enough to screen a region.
- **Business value.** The foundation for every commercial feature: real data, updates without a release, scale beyond six sites.
- **Technical dependencies.** None. This is the root item.
- **Acceptance criteria:**
  - Migrations create the schema from scratch and can be re-run safely in CI.
  - A seed script loads the six prototype sites with their current values and record-level confidence labels. Values match `src/data/sites.ts:9-14` exactly.
  - Every prototype `Site` field has a mapped column or table, recorded in the data dictionary.
  - Site geometry is stored with an explicit coordinate reference system, and spatial indexes exist.
  - Hourly profiles are stored per site, not shared by reference.
  - A query returns all sites within a bounding box in under an agreed time budget for an agreed dataset size (both set in Phase 3).
- **Priority.** Must.

### MVP-M-02: Data ingestion with validation

- **Description.** Pipelines that load data from files, partner exports and public datasets into M-01, with validation and quarantine.
- **User problem.** Hand-entered data is error-prone, and the prototype has no checks.
- **Business value.** Reliable, repeatable data supply. This underpins the claim that GridSight's data can be trusted.
- **Technical dependencies.** M-01, M-03.
- **Acceptance criteria:**
  - Each pipeline has a declared schema with types, units and allowed ranges, for example slope 0–90°, density ≥ 0, kW ≥ 0, hourly series of exactly 24 values per day.
  - Records that fail validation go to a quarantine table with the reason. They are not written to live tables. A test with a deliberately invalid file proves this.
  - Each loaded value gets a provenance record (M-03). Loads without a source reference are rejected.
  - Re-running a pipeline on the same input is idempotent: no duplicate records.
  - A load report lists accepted, rejected and changed records, and is retained.
  - Unit conversions such as MW to kW are explicit and tested.
- **Priority.** Must.

### MVP-M-03: Data provenance and confidence labelling

- **Description.** Per-field provenance (source, licence, retrieval or measurement date, method, responsible party) and a per-field confidence label using an agreed rubric. Labels are shown wherever a value appears: UI, reports, assistant answers, 3D page.
- **User problem.** In the prototype, confidence is per site only, and no site is Confirmed. Users cannot tell which numbers are verified.
- **Business value.** Investor and public-sector credibility. It is the main honesty guarantee and a differentiator.
- **Technical dependencies.** M-01.
- **Acceptance criteria:**
  - The rubric is written down and signed off. It defines when a value is Confirmed, Modelled, Pending verification or Illustrative.
  - Every displayed figure has a visible confidence indicator, and a provenance popover with source and date.
  - A value can be labelled Confirmed only if it has a source record and verification evidence. The database enforces this with a constraint.
  - A site's overall label is derived by a documented rule from its field labels, for example its weakest critical field.
  - Reports (M-16) and assistant answers (S-01) include the label for every figure they quote. Tests check this.
  - The "Verified" UI tag appears only for Confirmed values. This preserves the prototype rule in `src/simulation/SimulationMetrics.tsx:58`.
- **Priority.** Must.

### MVP-M-04: Admin data management console

- **Description.** An authenticated console for data stewards to:
  - create, edit and retire sites and attributes;
  - review quarantined records;
  - attach sources and evidence;
  - change confidence labels.
- **User problem.** Without it, every data change needs an engineer.
- **Business value.** Lower operating cost; faster onboarding of partner data.
- **Technical dependencies.** M-01, M-02, M-03, M-06, M-07.
- **Acceptance criteria:**
  - Only users with the data-steward or platform-admin role can open the console. Tests cover a denied access.
  - Edits run the same validation as M-02.
  - Every create, update or retire action writes an audit entry (M-07) with before and after values.
  - A steward can approve or reject a quarantined record, and the decision is recorded.
  - Retiring a site hides it from discovery but keeps it in saved assessments that reference it.
  - The console meets M-17.
- **Priority.** Must.

### MVP-M-05: Authentication (user accounts)

- **Description.** Sign-in through an OIDC identity provider. Email verification, password reset or passwordless sign-in, and multi-factor authentication for admin roles.
- **User problem.** The prototype has no accounts, so nothing can be saved or protected.
- **Business value.** Enables saved work, paid plans and access control.
- **Technical dependencies.** None. Choosing the provider is an Architecture Decision Record (ADR) in Phase 3.
- **Acceptance criteria:**
  - Users can sign up, sign in, sign out and reset access.
  - Sessions expire after a configured period. Tokens are validated server-side on every API call.
  - Multi-factor authentication is enforced for data-steward and platform-admin roles.
  - No secrets or tokens are stored in local storage in clear text, and no client bundle contains API keys. The prototype's no-secrets test (`src/chat/assistant.test.ts:253`) is extended to the new frontend.
  - Failed sign-in attempts are rate-limited.
- **Priority.** Must.

### MVP-M-06: Authorisation: organisations and roles

- **Description.** Organisation-scoped role-based access control (RBAC): viewer, analyst, org admin, data steward, platform admin. Row-level security on organisation-owned data.
- **User problem.** Partners will not share data, and customers will not save assessments, without isolation.
- **Business value.** A precondition for data-sharing agreements and multi-customer use.
- **Technical dependencies.** M-05, M-01.
- **Acceptance criteria:**
  - A user in organisation A cannot read or modify organisation B's assessments or private data. Automated API tests prove this for every endpoint.
  - Every role's permissions are listed in a matrix and covered by tests.
  - Org admins can invite and remove members and change their roles.
  - Partner-restricted data is visible only to permitted organisations. Public data is visible to all signed-in users.
- **Priority.** Must.

### MVP-M-07: Audit logging

- **Description.** An append-only log of security- and data-relevant events, with a viewer for admins. Events include sign-ins, role changes, data edits, label changes, scoring runs saved, exports and assistant actions that change state.
- **User problem.** Investors and public bodies need to know who changed what, and which data an assessment used.
- **Business value.** Supports diligence, compliance reviews and incident response.
- **Technical dependencies.** M-05, M-06.
- **Acceptance criteria:**
  - Each event records actor, organisation, action, target, timestamp (UTC) and before/after values where relevant.
  - The application role cannot update or delete log entries. A test demonstrates this.
  - Admins can filter the log by actor, target and date range.
  - Retention and access to the log are defined in the data-governance policy (M-18).
- **Priority.** Must.

### MVP-M-08: Scoring and feasibility service

- **Description.** Extract the prototype engine (`src/lib/scoring.ts`, `src/lib/feasibility.ts`, `src/lib/analysis.ts`) into a versioned, deterministic package used server-side. Move constants, thresholds and weights into versioned methodology records. Persist results with engine version, methodology ID and input snapshot.
- **User problem.** Results must be reproducible and auditable. Today they live only in the browser.
- **Business value.** Authoritative, defensible scores. Methodology changes are controlled.
- **Technical dependencies.** M-01, M-03.
- **Acceptance criteria:**
  - **Golden tests:** on the prototype dataset at the prototype defaults (IT load 300 kW, density cap 3,500, weights 25/30/15/15/15), the service returns:
    - surplus lens: gitugu 74.3, lodwar 67.7, nanyuki 66.5, kericho 63, olkaria 60.1, ruiru 42.7;
    - investment lens: lodwar 67.7, nanyuki 63.5, kericho 56.3, gitugu 55.7, olkaria 68.9, ruiru 56.1;
    - the same order: passing sites first, then by score (Handover 6.10).
  - The per-gate `checks` and `breakdown` structures are preserved. Contributions sum to the blended score within 1e-10. This mirrors `src/chat/assistant.test.ts:71-77`.
  - The same inputs and methodology version always give identical outputs; a property test covers this.
  - Any change to the methodology creates a new version. Old assessments keep their original version and reproduce exactly.
  - The following open decisions (Handover 13.2) are each settled in a recorded ADR, and the methodology version reflects the outcome:
    - power gate against IT load or facility demand;
    - hourly versus flat surplus;
    - lens semantics.
  - No formula is reimplemented outside the package. The prototype's source-scan tests are carried over.
- **Priority.** Must.

### MVP-M-09: Explainable scoring and assessment summary

- **Description.** For every site result, show:
  - the gate checks (measured value, limit, rule, pass/fail);
  - factor scores, normalised shares and points;
  - the lens effect;
  - covered hours;
  - methodology version;
  - the provenance of each input.

  Replace the prototype's "Deterministic Decision Agent" with an assessment summary generated from engine output. Its naming is decided in Handover 13.3.
- **User problem.** Users need to know why a site passes, fails or ranks where it does.
- **Business value.** Trust. This is the main difference from black-box tools.
- **Technical dependencies.** M-08, M-03.
- **Acceptance criteria:**
  - For any result, the UI shows a breakdown table whose points sum to the blended score shown (tolerance ±0.05 for display rounding).
  - Each failing gate shows the measured value, the limit, and the nearest settings change that would pass, if one exists. This uses the engine, as the prototype's `gateFix` does (`src/chat/knowledge.ts:47`).
  - The summary contains no fixed recommendation text. Every sentence is generated from engine output or labelled data.
  - The summary states the confidence label of every input it cites.
  - Runner-up logic is defined relative to the selected site and never returns the selected site itself (prototype quirk, Handover 3.10).
- **Priority.** Must.

### MVP-M-10: Geospatial site discovery map

- **Description.** An interactive map with licensed or self-hosted tiles. It needs:
  - marker clustering;
  - filters: gate status, confidence, county, capacity range;
  - search by site or place name;
  - optional layers: population, fibre, grid, where licensed;
  - keyboard-accessible selection.
- **User problem.** Users need to find candidate sites across a region, not pick from six.
- **Business value.** The primary discovery workflow; demonstrates coverage.
- **Technical dependencies.** M-01, M-08.
- **Acceptance criteria:**
  - The tile source has a recorded licence or usage-policy review, with the attribution displayed.
  - With the agreed target dataset size (set in Phase 3), the map stays responsive. Clustering is enabled and the agreed interaction-latency budget is met.
  - Filters update the map and list together. A test asserts that both show the same set.
  - Every map action (select site, filter, open details) can also be done by keyboard or through a list view (M-17).
  - Marker colours follow the documented status rules, with a legend.
  - No third-party requests are made other than those listed in an allowlist. The prototype's e2e host-allowlist check is extended.
- **Priority.** Must.

### MVP-M-11: Generation and demand modelling

- **Description.** Site-specific hourly generation and demand profiles, ideally with seasonal variants. Surplus is derived by a documented method: generation minus community demand minus existing commitments. This replaces the static `surplus_kw` and the shared profiles.
- **User problem.** Prototype profiles are three shared, unscaled shapes. Surplus is a single number that is not consistent with them (Handover 5.4).
- **Business value.** Credible energy figures, the core of the value proposition.
- **Technical dependencies.** M-01, M-02, M-03.
- **Acceptance criteria:**
  - Each site has its own profile or profiles. No two sites share a profile by reference.
  - Surplus is computed by a versioned function, and a test proves it matches the documented method on fixtures.
  - The UI shows hourly surplus alongside the IT load and facility demand, as decided in M-08.
  - Each profile records whether it is metered, modelled or illustrative, plus its source and period (M-03).
  - Covered hours and the power gate use consistent inputs, and a test asserts this.
- **Priority.** Must.

### MVP-M-12: Population density and spatial constraints

- **Description.** Derive population density for a defined buffer around each site from a named population dataset. Derive elevation and slope from a named DEM with a stated method (point, mean or maximum within the buffer).
- **User problem.** Prototype density, slope and elevation are unsourced, and the area they describe is undefined.
- **Business value.** Defensible spatial screening, comparable across sites.
- **Technical dependencies.** M-01, M-02, M-03.
- **Acceptance criteria:**
  - The buffer radius and statistic are configurable, recorded in the methodology version, and shown in the UI.
  - The dataset name, version and licence status are stored for every derived value. The licence must be verified before commercial use.
  - Recomputation is reproducible: the same inputs and method give the same values.
  - A validation report compares derived values with any independently known values for pilot sites, and lists differences above an agreed tolerance.
- **Priority.** Must.

### MVP-M-13: Infrastructure suitability

- **Description.** Distance to fibre and distance to grid (substation or line) from sourced vector data, with optional capacity and ownership attributes where available. The factor label must match what is measured.
- **User problem.** The prototype's "Fibre & grid infrastructure" factor uses fibre distance only, and that value is unverified.
- **Business value.** Grid and fibre access are central to developer and investor decisions.
- **Technical dependencies.** M-01, M-02, M-03.
- **Acceptance criteria:**
  - Fibre and grid distances are computed from stored geometries with a documented method, for example straight-line or route-based.
  - Each distance carries provenance and confidence. Commercially restricted fibre data is visible only to permitted organisations (M-06).
  - The infrastructure factor formula is versioned in the methodology (M-08), and the UI label lists exactly the inputs used.
  - Sites missing infrastructure data are flagged "data missing". They are never scored as if the distance were zero.
- **Priority.** Must.

### MVP-M-14: Site comparison

- **Description.** Compare 2–4 sites side by side under identical settings and methodology version. Show gates, factor scores, key inputs and confidence.
- **User problem.** Developers and investors decide between alternatives.
- **Business value.** Supports shortlisting, a core paid workflow.
- **Technical dependencies.** M-08, M-09.
- **Acceptance criteria:**
  - Users can select between 2 and 4 sites and see a comparison table with the same rows as the prototype assistant's comparison (rank, score, gates, surplus, capacity, elevation and slope, density, fibre, confidence), plus grid distance.
  - All columns use the same methodology version and settings, shown in the header.
  - The comparison can be saved as part of an assessment (M-15) and exported (M-16).
  - The table is readable by screen readers, with proper header associations (M-17).
- **Priority.** Must.

### MVP-M-15: Saved assessments

- **Description.** Save a named assessment containing:
  - the selected sites;
  - settings (IT load, density cap, weights, lens);
  - methodology version;
  - a snapshot of the input values and engine results.

  Users can reopen, duplicate and archive assessments.
- **User problem.** In the prototype, a refresh loses all work.
- **Business value.** Retention; the basis for reports and billing.
- **Technical dependencies.** M-05, M-06, M-08.
- **Acceptance criteria:**
  - Reopening a saved assessment reproduces exactly the scores and gate results shown when it was saved, even after data or methodology changes. A test performs this regression.
  - If newer data or a newer methodology exists, the user sees "newer data available" and can re-run into a new version; the original stays unchanged.
  - Assessments belong to an organisation and respect role permissions (M-06).
  - Save, re-run and delete actions are audited (M-07).
- **Priority.** Must.

### MVP-M-16: Site assessment reports and data export

- **Description.** Export an assessment as a PDF report and as CSV/JSON data. The report includes:
  - site figures with provenance and confidence;
  - the gate checks and score breakdown;
  - settings and methodology version;
  - a timestamp and the screening disclaimers.

  Presentation video export is tracked separately as MVP-S-02.
- **User problem.** Users must share results with colleagues, boards and partners.
- **Business value.** A tangible deliverable; candidate for per-report pricing.
- **Technical dependencies.** M-09, M-15, M-03.
- **Acceptance criteria:**
  - Every number in the PDF has a confidence label, and the PDF has a sources appendix. A test parses the generated report and checks that each figure has a label.
  - The PDF and CSV values match the saved assessment exactly.
  - The report states the methodology version, settings and generation date. It carries the disclaimer that it is a screening result, not engineering, commercial or regulatory approval.
  - Exports are audited (M-07). Access follows M-06.
  - The generated PDF has tags and a reading order (M-17).
- **Priority.** Must.

### MVP-M-17: Accessibility (WCAG 2.1 AA)

- **Description.** Every MVP screen meets WCAG 2.1 AA. The prototype's patterns are kept: keyboard operation, focus management, live regions, reduced motion, forced-colours support. They are extended to the dashboard and map, which the prototype's axe checks do not cover outside the assistant panel.
- **User problem.** Public-sector and institutional users need accessible tools. Some users rely on keyboards or screen readers.
- **Business value.** Procurement eligibility; wider reach.
- **Technical dependencies.** None. Applies to every UI item.
- **Acceptance criteria:**
  - An axe-core scan of every page and major state (dashboard, map, drawer, comparison, assessment list, admin console, report preview) reports no WCAG 2.1 A/AA violations in CI.
  - Every task in the Handover Section 7 journeys can be completed by keyboard only; a recorded manual test covers this.
  - A screen reader test on one desktop and one mobile pairing completes the core journey.
  - Charts have text alternatives (data table or summary).
  - Motion respects `prefers-reduced-motion`.
- **Priority.** Must.

### MVP-M-18: Security baseline and data governance

- **Description.** TLS; secrets management; dependency and container scanning; rate limiting; backups with tested restores; a data classification and retention policy; a threat model; and a penetration test before the pilot. Fonts are self-hosted, and there are no unnecessary third-party requests. Data-protection obligations are reviewed [legal review needed].
- **User problem.** Partners will not share data without assurance.
- **Business value.** A precondition for pilots and enterprise sales.
- **Technical dependencies.** M-05, M-06.
- **Acceptance criteria:**
  - The threat model is documented and reviewed. Every high-risk item has a mitigation or an accepted-risk record.
  - Penetration-test findings rated high or critical are fixed before the pilot.
  - A restore from backup is performed and timed in staging at least once before the pilot.
  - CI fails on known critical vulnerabilities in dependencies.
  - The data classification policy covers partner data, personal data and public data. Each table is tagged with its class.
  - No external request reaches a host outside the documented allowlist. A browser test checks this, extending the prototype's check at `e2e/dashboard.e2e.mjs:424-425`.
- **Priority.** Must.

### MVP-M-19: Monitoring and operations basics

- **Description.** Structured logging, metrics, error tracking, uptime checks, alerting and a basic incident runbook.
- **User problem.** Outages and silent data errors erode trust.
- **Business value.** Reliability for pilot partners; lower support cost.
- **Technical dependencies.** M-01.
- **Acceptance criteria:**
  - API errors and frontend exceptions are captured with request correlation IDs.
  - An uptime check alerts the on-call contact within an agreed time.
  - Dashboards show request rate, error rate, latency and pipeline run status.
  - An incident runbook exists and has been exercised once in staging.
- **Priority.** Must.

### MVP-M-20: CI, test suites and quality gates

- **Description.** CI that runs type checks, linting, unit tests, golden engine tests, API tests, browser end-to-end tests with axe, and the no-network allowlist check, on every pull request. Pin the Node version.
- **User problem.** Regressions in scoring or accessibility would undermine trust. The prototype has no CI.
- **Business value.** Faster, safer delivery.
- **Technical dependencies.** None. Start in Phase 1 with the prototype's existing tests.
- **Acceptance criteria:**
  - Every pull request runs the full pipeline, and merging is blocked on failure.
  - The prototype suites (79 Vitest tests, the browser script and the full-length export check) run in CI from Phase 1.
  - The Node version is pinned (`engines` and `.nvmrc`) and used by CI.
  - A linter and formatter are configured and enforced.
  - The end-to-end tests are split into named suites with readable reports.
- **Priority.** Must.

---

## Should have

### MVP-S-01: Assistant grounded on structured data

- **Description.** Port "Ask GridSight" to the MVP. A server-side language model answers **only** through tool calls into the scoring service (M-08) and the data API (facts with provenance, M-03). The prototype's deterministic local provider is kept as a fallback, using the `ChatProvider` interface in `src/chat/types.ts:62`. Dashboard changes remain explicit, reversible actions, as in the prototype.
- **User problem.** Non-technical users need plain-language answers without geospatial expertise. The prototype's regex parser is brittle and English-only.
- **Business value.** Lowers the skill barrier; a differentiator for consultants and planners.
- **Technical dependencies.** M-08, M-09, M-03, M-07, M-18.
- **Acceptance criteria:**
  - **Grounding evaluation:** on a fixed question set, every number in every answer comes from tool output, settings or documented constants. The prototype's `allowedNumbers` test (`src/chat/assistant.test.ts:34-56`) becomes an evaluation harness, and the pass rate must reach an agreed threshold before release.
  - Questions about data GridSight does not hold get a "not held" answer, never an estimate. The eight prototype refusal categories (`src/chat/intents.ts:146-155`) are the minimum test set.
  - The assistant never gives an investment recommendation. A test set covers this.
  - Every figure quoted carries its confidence label.
  - State-changing actions require explicit user confirmation or an explicit command, are undoable, and are audited (M-07).
  - No model API key is present in the frontend bundle. Requests go only through the backend.
  - If the model service is unavailable, the deterministic provider answers and the UI says so.
  - The data sent to the model provider is documented and approved under M-18.
- **Priority.** Should.

### MVP-S-02: Presentation video export

- **Description.** Carry over the prototype's presentation video export ("Download 3D Presentation", Handover 3.17 and 4.11: canvas compositor + Web Audio + MediaRecorder, WebM/MP4, narrated and captioned). Video exports should become part of an assessment's exports: rendered from a saved assessment, labelled with confidence and disclaimers, and stored with the assessment.
- **User problem.** Users want to present a site story to boards, communities and partners without running the app live.
- **Business value.** A sales and communication asset; supports stakeholder engagement.
- **Technical dependencies.** M-16, M-15, S-03 (if the export renders the 3D walkthrough; confirm against the prototype implementation).
- **Acceptance criteria:**
  - A video can be generated from a saved assessment. Its figures match the assessment exactly.
  - Every figure shown in the video carries its tag (dataset/confidence, engine, input, derived, illustrative or potential), matching the on-screen walkthrough rules.
  - A failing site's video never shows construction, operation or benefits. This preserves the prototype rule tested in `src/simulation/story/story.test.ts:33`.
  - The video includes the screening disclaimer, methodology version and generation date.
  - Captions or a transcript are available for every narrated segment (M-17).
  - Video exports are audited (M-07).
- **Priority.** Should.

### MVP-S-03: 3D simulation and walkthrough on MVP data

- **Description.** Port the three.js simulation and "See GridSight in Action" walkthrough. They read site figures and engine results from the MVP APIs instead of the bundled dataset. Keep the prototype's honesty rules:
  - figures come only from data or the engine;
  - the story branches only on the engine verdict;
  - invented content is labelled Illustrative or Potential.
- **User problem.** Many stakeholders understand a site better visually than through tables.
- **Business value.** A demonstrable storytelling tool for sales, pilots and community briefings.
- **Technical dependencies.** M-08, M-11, M-03.
- **Acceptance criteria:**
  - The prototype's simulation, impact and story tests (`src/simulation/**/*.test.ts`) pass against MVP data fixtures.
  - The 3D page makes no scoring or gate calculation of its own. The source-scan test is carried over.
  - Figures carry confidence labels from M-03. "Verified" appears only for Confirmed values.
  - With hourly surplus (M-11), the time-of-day view shows hourly surplus from data.
  - The WebGL fallback and the reduced-motion mode still work, and the axe scans pass (M-17).
- **Priority.** Should.

### MVP-S-04: Community Impact with agreements register

- **Description.** Port the Community Impact module and add a register of agreements: type, parties, status, evidence, expiry. A benefit moves from "Potential" to "Direct" only when a verified agreement is recorded.
- **User problem.** Planners and communities need to see what is committed and what is merely possible.
- **Business value.** Responsible-investment positioning; supports engagement with public-sector and development partners.
- **Technical dependencies.** S-03, M-04, M-03.
- **Acceptance criteria:**
  - With no agreement recorded, the Direct count is 0 and the panel says so. This preserves the prototype behaviour (`src/simulation/impact/benefits.ts:215`).
  - A data steward can record an agreement with evidence. The benefit then shows as Direct, with a link to its record.
  - Benefits remain "On hold" while the site fails the engine screen, regardless of agreements.
  - Copy is reviewed so that it never promises free or cheaper electricity, jobs for everyone, universal fibre or guaranteed improvements. The prototype's wording tests are kept.
  - Agreement changes are audited (M-07).
- **Priority.** Should.

### MVP-S-05: Scenario and sensitivity analysis

- **Description.** Run "what if" scenarios: IT load, density cap, weights, lens, and data uncertainty ranges. Show how ranks and gate results change, without overwriting the saved assessment.
- **User problem.** Investors need to know how robust a ranking is.
- **Business value.** Deeper diligence support; a premium feature candidate.
- **Technical dependencies.** M-08, M-15.
- **Acceptance criteria:**
  - A scenario re-runs the engine on a copy, and the original assessment is unchanged. Mirrors the prototype's `simulate` (`src/chat/knowledge.ts:25`).
  - The UI lists sites that newly pass or fail and changes at the top. Mirrors `outcomeLines` (`src/chat/commands.ts:35`).
  - A weight-sensitivity view shows the weight range over which the top site stays first.
  - Scenarios can be saved into the assessment and exported (M-16).
- **Priority.** Should.

### MVP-S-06: Data freshness monitoring

- **Description.** Track the age of each dataset and value against an expected refresh interval. Alert stewards and show "stale" indicators to users.
- **User problem.** Users cannot tell whether data is out of date.
- **Business value.** Trust; reduces silent decay of data quality.
- **Technical dependencies.** M-02, M-03, M-19.
- **Acceptance criteria:**
  - Each data source has an expected refresh interval in its metadata.
  - Values older than their interval show a "stale" indicator in the UI and in reports.
  - Stewards receive an alert when a scheduled load fails or a source goes stale.
- **Priority.** Should.

### MVP-S-07: Methodology and weight-set management

- **Description.** Admin UI to draft, review and publish methodology versions: thresholds, factor formulas' constants, default weights, lens definitions. Changes are reviewed by a second person.
- **User problem.** Methodology changes today require code edits and leave no record.
- **Business value.** Governance that customers and investors can inspect.
- **Technical dependencies.** M-08, M-04, M-07.
- **Acceptance criteria:**
  - Publishing a methodology version requires approval from a second authorised user.
  - Published versions are immutable. Edits create a new draft.
  - A methodology change log is visible to customers, with dates and rationale.
  - The golden tests (M-08) for the original prototype methodology still pass after other versions are published.
- **Priority.** Should.

### MVP-S-08: Privacy-preserving product analytics

- **Description.** Minimal, consented usage analytics covering feature use and funnel steps, to inform the pilot and commercial validation.
- **User problem.** The team needs evidence of which features create value.
- **Business value.** Input to Phase 6 pricing and prioritisation decisions.
- **Technical dependencies.** M-18.
- **Acceptance criteria:**
  - Analytics collect no personal data beyond what the policy allows, and respect consent settings.
  - Event names and fields are documented.
  - Analytics can be disabled per organisation.
- **Priority.** Should.

---

## Could have

### MVP-C-01: Swahili localisation

- **Description.** Translate the UI, reports and assistant replies into Swahili.
- **User problem.** Some planners and community stakeholders prefer Swahili.
- **Business value.** Reach and inclusion. The prototype already recognises a few Swahili greetings and thanks (`src/chat/intents.ts:101-102`).
- **Technical dependencies.** M-17; S-01 if the assistant is in scope.
- **Acceptance criteria:**
  - All UI strings are externalised, and the Swahili translation is reviewed by a fluent speaker.
  - Language is switchable, and the choice persists per user.
  - Reports can be generated in either language with identical figures.
- **Priority.** Could.

### MVP-C-02: Low-bandwidth, cached read-only mode

- **Description.** Let users view saved assessments with minimal data use, or offline, after the first load.
- **User problem.** Field users may have poor connectivity.
- **Business value.** Usability in rural pilots.
- **Technical dependencies.** M-10, M-15.
- **Acceptance criteria:**
  - A saved assessment previously opened can be viewed without a network connection.
  - Cached data shows its last-synced time, and cannot be edited offline.
- **Priority.** Could.

### MVP-C-03: Self-service bulk data upload for partners

- **Description.** Partners upload CSV or time-series files through a guided form. The files go through the M-02 validation pipeline.
- **User problem.** Partners otherwise have to send files to the team by hand.
- **Business value.** Faster partner onboarding.
- **Technical dependencies.** M-02, M-04.
- **Acceptance criteria:**
  - Uploads are validated with the M-02 rules, and partners see row-level errors.
  - Uploaded data stays "Pending verification" until a steward approves it.
  - Each upload is audited (M-07).
- **Priority.** Could.

### MVP-C-04: Report templates and organisation branding

- **Description.** Organisations choose a report template and add their logo.
- **User problem.** Consultants want branded deliverables.
- **Business value.** Supports a premium plan.
- **Technical dependencies.** M-16.
- **Acceptance criteria:**
  - An org admin can upload a logo and choose a template.
  - Branding never removes the provenance labels, methodology version or disclaimers. A test checks this.
- **Priority.** Could.

### MVP-C-05: Read-only partner API

- **Description.** Authenticated, rate-limited read-only API access to an organisation's sites, assessments and results.
- **User problem.** Some partners want results in their own systems.
- **Business value.** Integration stickiness; a possible paid add-on.
- **Technical dependencies.** M-06, M-08, M-18.
- **Acceptance criteria:**
  - API keys are scoped per organisation, can be revoked, and are audited.
  - Responses include provenance, confidence and methodology version for every figure.
  - Rate limits and documentation are published.
- **Priority.** Could.

---

## Future

### MVP-F-01: Verified energy-provider integrations

- **Description.** Direct integrations with energy producers' metering or SCADA exports, or their data platforms, under agreement.
- **User problem.** Manual data loads are slow and can introduce errors.
- **Business value.** Verified data at scale; a defensible data advantage.
- **Technical dependencies.** M-02, M-11, S-06.
- **Acceptance criteria:**
  - A signed data-sharing agreement exists for each integration.
  - Integrated data is labelled with its source system and verification status.
  - Integration failures alert stewards within the agreed time.
- **Priority.** Future.

### MVP-F-02: Live or regularly updated energy data

- **Description.** Scheduled or streaming updates of generation and demand, with recalculated surplus.
- **User problem.** Static data goes stale.
- **Business value.** Ongoing subscription value.
- **Technical dependencies.** F-01, S-06.
- **Acceptance criteria:**
  - Update cadence is defined per source, and freshness is visible.
  - Saved assessments remain reproducible on their original data snapshot (M-15).
- **Priority.** Future.

### MVP-F-03: Advanced investor reporting

- **Description.** Financial inputs and scenarios (capex, opex, tariffs), sensitivity analysis and portfolio views. All of it is clearly separated from the screening score.
- **User problem.** Investors need financial context. The prototype explicitly holds none.
- **Business value.** A premium tier.
- **Technical dependencies.** M-16, S-05.
- **Acceptance criteria:**
  - Every financial input has a source and confidence label.
  - Financial outputs are labelled as estimates and never presented as returns guarantees.
  - The methodology for any financial calculation is versioned (S-07).
- **Priority.** Future.

### MVP-F-04: Collaboration

- **Description.** Shared workspaces, comments on assessments, mentions and review workflows.
- **User problem.** Teams assess sites together.
- **Business value.** Seat expansion within customers.
- **Technical dependencies.** M-15, M-06, M-07.
- **Acceptance criteria:**
  - Comments are attached to an assessment version and respect permissions.
  - Collaboration actions are audited.
- **Priority.** Future.

### MVP-F-05: Commercial matchmaking

- **Description.** Introductions between energy producers with potential surplus and compute developers seeking sites, based on opt-in profiles.
- **User problem.** Parties cannot easily find each other.
- **Business value.** A possible transaction-based revenue line. Requires the decision on commercial responsibility in Handover 13.1.
- **Technical dependencies.** F-01, M-15, M-06.
- **Acceptance criteria:**
  - Both sides opt in, and no data is shared without explicit consent.
  - Legal review of the matchmaking terms is complete [legal review needed].
  - Every introduction is audited.
- **Priority.** Future.

### MVP-F-06: Enterprise access

- **Description.** Single sign-on (SAML or OIDC federation), SCIM provisioning, service-level agreements and private deployment options.
- **User problem.** Large organisations require central identity and assurances.
- **Business value.** Enterprise contracts.
- **Technical dependencies.** M-05, M-06, M-18.
- **Acceptance criteria:**
  - SSO works with at least one customer identity provider.
  - Users are provisioned and deprovisioned automatically.
  - SLA metrics are monitored and reported.
- **Priority.** Future.

### MVP-F-07: Wider African coverage

- **Description.** A multi-country data model, country-specific datasets and methodologies, and localisation.
- **User problem.** Developers and investors operate across countries.
- **Business value.** Market expansion. Any market-size figure for this needs sourcing [source needed].
- **Technical dependencies.** M-01, M-02, M-12, M-13, S-07.
- **Acceptance criteria:**
  - The country is a first-class attribute. Methodologies can differ by country and are versioned.
  - Each new country has a licence register and a validated data dictionary before launch.
  - Regulatory questions for each country are logged and reviewed [legal review needed].
- **Priority.** Future.
