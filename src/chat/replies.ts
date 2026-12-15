/**
 * Plain-language answers composed from `knowledge.ts` facts.
 * Wording lives here; every number is read from engine output or the dashboard snapshot.
 */
import { DEFAULT_SETTINGS, FACTOR_LABELS, MARKER_GREEN_ABOVE, MARKER_STYLES, MODE_LABELS, MODE_LENS_LABELS, TARGET_LOAD_CONTROL, markerStatus, type DashboardSettings } from '../lib/dashboard'
import { MAX_SLOPE_DEG } from '../lib/feasibility'
import { DENSITY_BANDS, ELEVATION_FULL_MARKS_M, PUE, SCORE_FACTORS, facilityDemand, normaliseWeights } from '../lib/scoring'
import type { Confidence, GateCheck, ScoreFactor, SiteResult } from '../types/site'
import { NAVIGATION_LABELS, facilityPhrase, outcomeLines, snapDensity, snapLoad, snapWeight } from './commands'
import { factorValue, hourRanges, kw, listNames, ordinal, people, percentShare, plural, points, scoreOutOf100, settingsSummary } from './format'
import type { GlossaryTerm } from './intents'
import {
  MEASURES, decisionAnalysis, energyReport, facilityDemandKw, failingChecks, findResult, gate, gateFix, largestPassingLoad,
  rankByMeasure, rankOf, runnerUpResult, scoreReport, selectedResult, shortName, simulate, type Measure
} from './knowledge'
import type { ActionButton, ChatReply, DashboardAction, DashboardSnapshot, NavigationTarget, ReplyBlock } from './types'

const SCREENING_NOTE = 'Screening only: power availability, land, permits and interconnection still need independent verification.'
export const CONFIDENCE_MEANING:Record<Confidence, string> = {
  Confirmed:'independently supported',
  Modelled:'a prototype calculation, not a commercial commitment',
  'Pending verification':'still needs source validation',
  Illustrative:'demonstration-only input'
}
const confidenceNote = (result:SiteResult) => `${result.site.name}'s inputs are labelled ${result.site.confidence}: ${CONFIDENCE_MEANING[result.site.confidence]}.`

const select = (result:SiteResult):ActionButton => ({ label:`Select ${shortName(result.site)}`, action:{ type:'selectSite', siteId:result.site.id } })
const openDetails:ActionButton = { label:'Open site details', action:{ type:'reveal', target:'details' } }
const siteActions = (snapshot:DashboardSnapshot, result:SiteResult):ActionButton[] => snapshot.selectedSiteId === result.site.id ? [openDetails] : [select(result)]
const reply = (snapshot:DashboardSnapshot, blocks:ReplyBlock[], extra:Omit<ChatReply, 'blocks'> = {}):ChatReply => ({ blocks, basis:snapshot.settings, ...extra })
const otherSite = (snapshot:DashboardSnapshot, result:SiteResult) => snapshot.ranked.find(candidate => candidate.site.id !== result.site.id)!
const gateNames = (checks:GateCheck[]) => listNames(checks.map(check => check.label.toLowerCase()))

/** One plain-language line per hard gate, using the engine's measured value and limit. */
export function gateDetail(check:GateCheck):string {
  const difference = Math.abs(check.measured - check.limit)
  switch (check.id) {
    case 'power': return check.passes
      ? `Estimated usable surplus of ${kw(check.measured)} covers your ${kw(check.limit)} IT load${difference ? ` with ${kw(difference)} to spare` : ' exactly'}.`
      : `Estimated usable surplus of ${kw(check.measured)} is ${kw(difference)} short of your ${kw(check.limit)} IT load.`
    case 'slope': return check.passes
      ? `Slope of ${check.measured}° is within the ${check.limit}° limit.`
      : `Slope of ${check.measured}° is steeper than the ${check.limit}° limit. Slope is a fixed feature of the land, so no dashboard setting changes this.`
    case 'density': return check.passes
      ? `${people(check.measured)} is within your ${people(check.limit)} cap.`
      : `${people(check.measured)} is above your ${people(check.limit)} cap (the land-buffer constraint).`
  }
}
const checksBlock = (result:SiteResult):ReplyBlock => ({ kind:'checks', items: result.feasibility.checks.map(check => ({ label:check.label, passes:check.passes, detail:gateDetail(check) })) })

function fixActions(snapshot:DashboardSnapshot, result:SiteResult):{ lines:string[]; actions:ActionButton[] } {
  const lines:string[] = []; const actions:ActionButton[] = []
  for (const check of failingChecks(result)) {
    const fix = gateFix(snapshot, result, check.id)
    if (fix?.setting === 'targetLoadKw') { lines.push(`Power: it would pass at an IT load of ${kw(fix.value)} or less.`); actions.push({ label:`Set IT load to ${kw(fix.value)}`, action:{ type:'setTargetLoad', kw:fix.value } }) }
    else if (fix?.setting === 'maxPopDensity') { lines.push(`Density: it would pass with the cap at ${people(fix.value)} or higher.`); actions.push({ label:`Set density cap to ${fix.value.toLocaleString()}`, action:{ type:'setMaxPopDensity', value:fix.value } }) }
    else if (check.id === 'slope') lines.push(`Slope: no setting can change this; the ${MAX_SLOPE_DEG}° limit is fixed in the prototype.`)
    else lines.push(`${check.label}: no slider value clears this gate.`)
  }
  return { lines, actions }
}

export function overviewReply(snapshot:DashboardSnapshot, result:SiteResult, lead?:string):ChatReply {
  const rank = rankOf(snapshot, result.site.id); const total = snapshot.ranked.length
  const failing = failingChecks(result)
  const report = scoreReport(result)
  const marker = MARKER_STYLES[markerStatus(result)]
  const above = snapshot.ranked[rank - 2]
  const verdict = failing.length
    ? `In plain terms: at your current settings it does not pass the screen because it fails the ${gateNames(failing)} ${failing.length === 1 ? 'gate' : 'gates'}. Sites that fail a gate always rank below sites that pass, whatever their score.`
    : `In plain terms: at your current settings it clears all three hard gates and ranks ${ordinal(rank)} of ${total}.${rank === 1 ? ' It is the current top-ranked site.' : above ? ` ${above.site.name} ranks above it (${scoreOutOf100(above.score)}).` : ''}`
  const blocks:ReplyBlock[] = [
    { kind:'heading', text:result.site.name, sub:`${result.site.county} · ${ordinal(rank)} of ${total} · ${MODE_LABELS[snapshot.settings.mode]}` },
    ...(lead ? [{ kind:'text', text:lead } as ReplyBlock] : []),
    { kind:'text', text:verdict },
    checksBlock(result),
    { kind:'bullets', items:[
      `Composite score ${scoreOutOf100(result.score)}. Strongest factor: ${FACTOR_LABELS[report.strongest]} (${factorValue(report.strongest, result[report.strongest])}); weakest: ${FACTOR_LABELS[report.weakest]} (${factorValue(report.weakest, result[report.weakest])}).`,
      `With your current weights, ${FACTOR_LABELS[report.biggest.factor].toLowerCase()} adds the most (+${points(report.biggest.points)} points).`,
      `Map marker: ${marker.colourName} (“${marker.label}”).`
    ] },
    { kind:'note', text:`${confidenceNote(result)} ${SCREENING_NOTE}` }
  ]
  const short = shortName(result.site)
  return reply(snapshot, blocks, {
    actions: siteActions(snapshot, result),
    suggestions: [`How is ${short}'s score calculated?`, failing.length ? `How could ${short} pass?` : `When could ${short} run ${kw(snapshot.settings.targetLoadKw)}?`, `Compare ${short} with ${shortName(otherSite(snapshot, result).site)}`]
  })
}

export function gatesReply(snapshot:DashboardSnapshot, result:SiteResult):ChatReply {
  const failing = failingChecks(result)
  const { lines, actions } = fixActions(snapshot, result)
  const short = shortName(result.site)
  const blocks:ReplyBlock[] = [
    { kind:'heading', text:`Hard gates: ${result.site.name}`, sub: failing.length ? `Fails ${plural(failing.length, 'gate')} of 3` : 'Passes all 3 gates' },
    { kind:'text', text:'Hard gates are must-pass screening rules. A site has to clear all three to rank among the passing sites.' },
    checksBlock(result)
  ]
  if (lines.length) blocks.push({ kind:'text', text:'What would change the result (checked with the engine at each slider step):' }, { kind:'bullets', items:lines })
  blocks.push({ kind:'note', text:'These are prototype screening rules, not engineering approval.' })
  return reply(snapshot, blocks, {
    actions:[...actions, ...siteActions(snapshot, result)],
    suggestions: failing.length ? [`Explain ${short} in plain language`, 'Which sites pass?'] : [`How is ${short}'s score calculated?`, 'Which sites fail and why?']
  })
}

export function gatesAllReply(snapshot:DashboardSnapshot):ChatReply {
  const passing = snapshot.ranked.filter(result => result.feasible)
  const failing = snapshot.ranked.filter(result => !result.feasible)
  const blocks:ReplyBlock[] = [
    { kind:'heading', text:`${passing.length} of ${snapshot.ranked.length} sites pass all hard gates`, sub:settingsSummary(snapshot.settings) },
    { kind:'checks', items:snapshot.ranked.map(result => ({ label:result.site.name, passes:result.feasible, detail: result.feasible ? `Passes power, slope and density (${scoreOutOf100(result.score)}).` : failingChecks(result).map(gateDetail).join(' ') })) }
  ]
  return reply(snapshot, blocks, { suggestions:[...failing.slice(0, 2).map(result => `How could ${shortName(result.site)} pass?`), 'What are the hard gates?'] })
}

export function scoreReply(snapshot:DashboardSnapshot, result:SiteResult):ChatReply {
  const report = scoreReport(result)
  const lens = MODE_LABELS[report.lens]
  const blocks:ReplyBlock[] = [
    { kind:'heading', text:`How ${result.site.name} scores ${scoreOutOf100(result.score)}` },
    { kind:'text', text:'The score blends five factor scores (each 0–100) using your weight sliders, which are automatically scaled to add up to 100%.' },
    { kind:'table', caption:`Score build-up for ${result.site.name}`, columns:['Score', 'Weight', 'Adds'], rows: report.rows.map(row => ({ label:row.label, values:[factorValue(row.factor, row.score), percentShare(row.share), `+${points(row.points)}`] })) },
    { kind:'text', text:`Together these make ${points(report.blended)}. The ${lens} lens then applies this site's ${report.lensFit}% fit for that lens, giving ${scoreOutOf100(result.score)}.` },
    { kind:'note', text: result.feasible ? 'Passing every hard gate matters more than the score: passing sites always rank above failing ones.' : `Because it fails ${gateNames(failingChecks(result))}, it ranks below every passing site regardless of this score.` }
  ]
  return reply(snapshot, blocks, {
    actions:[{ label:'Go to scoring weights', action:{ type:'reveal', target:'weights' } }],
    suggestions:[`Why is ${shortName(snapshot.ranked[0].site)} ranked first?`, `What does the ${FACTOR_LABELS[report.weakest].toLowerCase()} score mean for ${shortName(result.site)}?`]
  })
}

export function scoreGeneralReply(snapshot:DashboardSnapshot):ChatReply {
  const shares = normaliseWeights(snapshot.settings.weights)
  return reply(snapshot, [
    { kind:'heading', text:'How the composite score works' },
    { kind:'text', text:'Each site gets five factor scores from 0 to 100. Your weight sliders decide how much each one counts; they are auto-normalised so the shares always add up to 100%.' },
    { kind:'table', caption:'Current scoring weights', columns:['Slider', 'Share'], rows: SCORE_FACTORS.map(factor => ({ label:FACTOR_LABELS[factor], values:[`${snapshot.settings.weights[factor]}%`, percentShare(shares[factor])] })) },
    { kind:'bullets', items:[
      `The weighted blend is then scaled by each site's fit with the current lens (${MODE_LABELS[snapshot.settings.mode]}).`,
      'Ranking rule: sites that pass all three hard gates always rank above sites that fail any gate. Within each group, the higher score ranks first.'
    ] },
    { kind:'note', text:'Scores are relative screening signals built from prototype inputs, not financial returns or engineering approval.' }
  ], {
    actions:[{ label:'Go to scoring weights', action:{ type:'reveal', target:'weights' } }],
    suggestions:[`Explain ${shortName(selectedResult(snapshot).site)}'s score`, `Why is ${shortName(snapshot.ranked[0].site)} ranked first?`, 'What are the hard gates?']
  })
}

const FACTOR_EXPLAINERS:Record<ScoreFactor, (snapshot:DashboardSnapshot, result:SiteResult) => string> = {
  renewable:(snapshot, { site }) => `Reflects how clean the site's generation is (${site.renewable_pct}% renewable) and how its estimated surplus (${kw(site.surplus_kw)}) compares with your ${facilityPhrase(snapshot)}. More surplus relative to demand scores higher.`,
  neglect:(_, { site }) => `Reflects how underserved the area is, from three prototype indices: unserved grid (${site.unserved_grid_score}/100), rationing frequency (${site.rationing_frequency_score}/100) and untapped local resource (${site.untapped_resource_score}/100). Higher need scores higher.`,
  jobs:(_, { site }) => `The site's local jobs & community co-benefit potential index (${site.local_jobs_potential}/100). It is a prototype input, not a count of jobs.`,
  infrastructure:(_, { site }) => `Falls as the distance to fibre grows. This site is ${site.fibre_km} km from fibre (data: ${site.confidence}).`,
  topography:(_, result) => `Combines elevation (${result.site.elevation_m.toLocaleString()} m; full marks above ${ELEVATION_FULL_MARKS_M.toLocaleString()} m), slope (${result.site.slope_deg}°; flatter is better) and population-density suitability (${result.density}/100; best between ${DENSITY_BANDS.idealMin} and ${DENSITY_BANDS.idealMax.toLocaleString()} people/km²).`
}

export function factorReply(snapshot:DashboardSnapshot, result:SiteResult, factor:ScoreFactor):ChatReply {
  const report = scoreReport(result)
  const row = report.rows.find(candidate => candidate.factor === factor)!
  return reply(snapshot, [
    { kind:'heading', text:`${FACTOR_LABELS[factor]}: ${result.site.name}` },
    { kind:'facts', items:[{ label:'Factor score', value:`${factorValue(factor, row.score)}/100` }, { label:'Your weight', value:`${snapshot.settings.weights[factor]}% (share ${percentShare(row.share)})` }, { label:'Adds to blend', value:`+${points(row.points)} points` }, { label:'Rank on this factor', value:`${ordinal([...snapshot.ranked].sort((a, b) => b[factor] - a[factor]).findIndex(candidate => candidate.site.id === result.site.id) + 1)} of ${snapshot.ranked.length}` }] },
    { kind:'text', text:FACTOR_EXPLAINERS[factor](snapshot, result) }
  ], { actions:siteActions(snapshot, result), suggestions:[`How is ${shortName(result.site)}'s score calculated?`, 'Where can I change the weights?'] })
}

export function energyReply(snapshot:DashboardSnapshot, result:SiteResult):ChatReply {
  const energy = energyReport(snapshot, result)
  const facility = facilityDemandKw(snapshot)
  const short = shortName(result.site)
  const blocks:ReplyBlock[] = [
    { kind:'heading', text:`Energy at ${result.site.name}` },
    { kind:'facts', items:[
      { label:'Renewable capacity', value:kw(energy.capacityKw) },
      { label:'Estimated usable surplus', value:kw(energy.surplusKw) },
      { label:'Community demand', value:kw(energy.communityDemandKw) },
      { label:'Renewable share', value:`${energy.renewablePct}%` },
      { label:'Modelled 24-hour output', value:`${kw(energy.profileMinKw)} – ${kw(energy.profileMaxKw)}` },
      { label:'Hours covering demand + IT load', value:`${energy.coveredHours.length} of 24` }
    ] },
    { kind:'checks', items:[{ label:'Power gate', passes:energy.power.passes, detail:gateDetail(energy.power) }] },
    { kind:'text', text: energy.coveredHours.length
      ? `In the modelled 24-hour profile, generation covers community demand plus your ${kw(energy.targetLoadKw)} IT load during ${hourRanges(energy.coveredHours)}.`
      : `In the modelled 24-hour profile, no hour covers community demand plus your ${kw(energy.targetLoadKw)} IT load.` }
  ]
  if (energy.power.passes && facility > energy.surplusKw) blocks.push({ kind:'note', text:`Heads-up: the power gate compares surplus with the IT load only. Including cooling and overhead, the ${facilityPhrase(snapshot)} is more than the ${kw(energy.surplusKw)} estimated surplus.` })
  blocks.push({ kind:'note', text:'The surplus figure (used by the power gate) and the hourly profile are separate modelled inputs. Neither establishes commercially available power or 24/7 service.' })
  return reply(snapshot, blocks, { actions:siteActions(snapshot, result), suggestions:[`What's the most compute ${short} can support?`, 'Which site has the most surplus?', `When is power available at ${short}?`] })
}

export function energyAllReply(snapshot:DashboardSnapshot):ChatReply {
  return reply(snapshot, [
    { kind:'heading', text:'Energy across sites', sub:`IT load ${kw(snapshot.settings.targetLoadKw)} · dashboard order` },
    { kind:'table', caption:'Estimated surplus, capacity and power gate by site', columns:['Surplus', 'Capacity', 'Power gate'], rows: snapshot.ranked.map(result => ({ label:shortName(result.site), values:[kw(result.site.surplus_kw), kw(result.site.generation_kw), gate(result, 'power').passes ? 'Pass' : 'Fail'] })) },
    { kind:'note', text:'Surplus and generation are modelled prototype inputs, not commitments of available power.' }
  ], { suggestions:['Which site has the most surplus?', `What does ${kw(snapshot.settings.targetLoadKw)} of compute need?`] })
}

export function scheduleReply(snapshot:DashboardSnapshot, result:SiteResult):ChatReply {
  const energy = energyReport(snapshot, result)
  const analysis = decisionAnalysis(snapshot, result)
  return reply(snapshot, [
    { kind:'heading', text:`When power is modelled to be available: ${result.site.name}` },
    { kind:'facts', items:[
      { label:'Needed each hour', value:`${kw(energy.communityDemandKw)} community + ${kw(energy.targetLoadKw)} IT load` },
      { label:'Hours that cover it', value: energy.coveredHours.length ? `${hourRanges(energy.coveredHours)} (${energy.coveredHours.length} of 24)` : 'None' },
      { label:'Modelled peak', value:`${kw(energy.profileMaxKw)} around ${String(energy.peakHour).padStart(2, '0')}:00` },
      { label:'Modelled low', value:kw(energy.profileMinKw) }
    ] },
    { kind:'text', text:analysis.schedule },
    { kind:'note', text:'The 24-hour profile is modelled. It is the same profile as the chart in the site details.' }
  ], { actions:siteActions(snapshot, result), suggestions:[`What's the most compute ${shortName(result.site)} can support?`, `What if the load was ${kw(snapLoad(Math.max(TARGET_LOAD_CONTROL.min, snapshot.settings.targetLoadKw / 2)))}?`] })
}

export function computeReply(snapshot:DashboardSnapshot, result?:SiteResult):ChatReply {
  const { targetLoadKw } = snapshot.settings
  const blocks:ReplyBlock[] = [
    { kind:'heading', text: result ? `Compute at ${result.site.name}` : 'Compute requirements', sub:`Target IT load ${kw(targetLoadKw)}` },
    { kind:'facts', items:[{ label:'IT load (computing equipment)', value:kw(targetLoadKw) }, { label:'PUE (prototype assumption)', value:String(PUE) }, { label:'Facility demand (IT load × PUE)', value:kw(facilityDemandKw(snapshot)) }] },
    { kind:'text', text:`PUE is total facility power divided by IT power. At ${PUE}, every 100 kW of computing needs about ${kw(facilityDemand(100))} in total once cooling and other overhead are included. The power gate compares each site's estimated surplus with the IT load you selected, not the facility figure.` }
  ]
  if (result) {
    const largest = largestPassingLoad(snapshot, result.site)
    blocks.push({ kind:'checks', items:[{ label:'Power gate', passes:gate(result, 'power').passes, detail:gateDetail(gate(result, 'power')) }] })
    blocks.push({ kind:'text', text: largest === null ? `${result.site.name} does not pass the power gate at any slider value.` : `On the slider, ${result.site.name} passes the power gate up to ${kw(largest)} of IT load.` })
    if (gate(result, 'power').passes && facilityDemandKw(snapshot) > result.site.surplus_kw) blocks.push({ kind:'note', text:`Heads-up: the ${facilityPhrase(snapshot)} is more than the ${kw(result.site.surplus_kw)} estimated surplus. The prototype gate does not check this.` })
  } else {
    blocks.push({ kind:'table', caption:'Largest IT load passing the power gate', columns:['Surplus', 'Max IT load', 'Now'], rows: snapshot.ranked.map(candidate => { const largest = largestPassingLoad(snapshot, candidate.site); return { label:shortName(candidate.site), values:[kw(candidate.site.surplus_kw), largest === null ? 'None' : kw(largest), gate(candidate, 'power').passes ? 'Pass' : 'Fail'] } }) })
    blocks.push({ kind:'note', text:`Max IT load is the largest slider value (steps of ${TARGET_LOAD_CONTROL.step} kW) where the engine's power gate passes.` })
  }
  return reply(snapshot, blocks, { actions:[{ label:'Go to compute load slider', action:{ type:'reveal', target:'controls' } }], suggestions:[`What if the load was ${kw(snapLoad(targetLoadKw * 2))}?`, 'Which site has the most surplus?'] })
}

function densityBandText(result:SiteResult) {
  const value = result.site.population_density_km2
  if (result.density === 100) return `${people(value)} sits in the scoring sweet spot (${DENSITY_BANDS.idealMin}–${DENSITY_BANDS.idealMax.toLocaleString()} people/km²), so it gets full marks for density suitability.`
  if (value < DENSITY_BANDS.idealMin) return `${people(value)} is sparser than the scoring sweet spot (${DENSITY_BANDS.idealMin}–${DENSITY_BANDS.idealMax.toLocaleString()} people/km²), so density suitability is ${result.density}/100.${value < DENSITY_BANDS.sparseBelow ? ` Very sparse areas (below ${DENSITY_BANDS.sparseBelow}) are penalised most.` : ''}`
  return `${people(value)} is more crowded than the scoring sweet spot (${DENSITY_BANDS.idealMin}–${DENSITY_BANDS.idealMax.toLocaleString()} people/km²), so density suitability is ${result.density}/100.${value > DENSITY_BANDS.congestedAbove ? ` Congestion above ${DENSITY_BANDS.congestedAbove.toLocaleString()} people/km² is penalised most.` : ''}`
}

export function densityReply(snapshot:DashboardSnapshot, result:SiteResult):ChatReply {
  const check = gate(result, 'density')
  const { lines, actions } = fixActions(snapshot, { ...result, feasibility:{ ...result.feasibility, checks:[check] } })
  return reply(snapshot, [
    { kind:'heading', text:`Population density: ${result.site.name}` },
    { kind:'checks', items:[{ label:'Density gate', passes:check.passes, detail:gateDetail(check) }] },
    { kind:'text', text:densityBandText(result) },
    { kind:'text', text:'Density matters twice: the cap you set is a hard gate (the land-buffer constraint), and density suitability is one part of the terrain score.' },
    ...(check.passes ? [] : [{ kind:'bullets', items:lines } as ReplyBlock])
  ], { actions:[...actions, ...siteActions(snapshot, result)], suggestions:['Which site is least crowded?', 'What is the land-buffer constraint?'] })
}

export function densityAllReply(snapshot:DashboardSnapshot):ChatReply {
  return reply(snapshot, [
    { kind:'heading', text:'Population density across sites', sub:`Cap ${people(snapshot.settings.maxPopDensity)}` },
    { kind:'table', caption:'Population density, gate and suitability by site', columns:['People/km²', 'Gate', 'Suitability'], rows: snapshot.ranked.map(result => ({ label:shortName(result.site), values:[result.site.population_density_km2.toLocaleString(), gate(result, 'density').passes ? 'Pass' : 'Fail', `${result.density}/100`] })) },
    { kind:'note', text:`Suitability is highest between ${DENSITY_BANDS.idealMin} and ${DENSITY_BANDS.idealMax.toLocaleString()} people/km². The cap is the hard gate.` }
  ], { actions:[{ label:'Go to density cap slider', action:{ type:'reveal', target:'controls' } }], suggestions:['What is the land-buffer constraint?'] })
}

export function terrainReply(snapshot:DashboardSnapshot, result:SiteResult):ChatReply {
  const check = gate(result, 'slope')
  return reply(snapshot, [
    { kind:'heading', text:`Terrain: ${result.site.name}` },
    { kind:'facts', items:[{ label:'Elevation', value:`${result.site.elevation_m.toLocaleString()} m` }, { label:'Slope', value:`${result.site.slope_deg}°` }, { label:'Terrain (spatial) score', value:`${result.topography}/100` }, { label:'Density suitability', value:`${result.density}/100` }] },
    { kind:'checks', items:[{ label:'Slope gate', passes:check.passes, detail:gateDetail(check) }] },
    { kind:'bullets', items:[
      result.site.elevation_m > ELEVATION_FULL_MARKS_M ? `Elevation is above ${ELEVATION_FULL_MARKS_M.toLocaleString()} m, which gets full marks for elevation (the factor is labelled “Terrain, cooling & density”).` : `Elevation is below ${ELEVATION_FULL_MARKS_M.toLocaleString()} m, so it gets partial elevation marks; higher ground scores better.`,
      'Steeper slopes lower the terrain score, and anything steeper than the slope gate fails the screen.'
    ] }
  ], { actions:siteActions(snapshot, result), suggestions:['Which site is flattest?', 'Which site has the highest elevation?'] })
}

export function terrainAllReply(snapshot:DashboardSnapshot):ChatReply {
  return reply(snapshot, [
    { kind:'heading', text:'Terrain across sites', sub:`Slope limit ${MAX_SLOPE_DEG}°` },
    { kind:'table', caption:'Elevation, slope and terrain score by site', columns:['Elevation', 'Slope', 'Terrain'], rows: snapshot.ranked.map(result => ({ label:shortName(result.site), values:[`${result.site.elevation_m.toLocaleString()} m`, `${result.site.slope_deg}°${gate(result, 'slope').passes ? '' : ' (fails)'}`, `${result.topography}/100`] })) }
  ], { suggestions:['Which site is flattest?'] })
}

export function infrastructureReply(snapshot:DashboardSnapshot, result:SiteResult):ChatReply {
  const report = scoreReport(result).rows.find(row => row.factor === 'infrastructure')!
  return reply(snapshot, [
    { kind:'heading', text:`Fibre & infrastructure: ${result.site.name}` },
    { kind:'facts', items:[{ label:'Distance to fibre', value:`${result.site.fibre_km} km` }, { label:'Infrastructure score', value:`${factorValue('infrastructure', result.infrastructure)}/100` }, { label:'Weight share', value:percentShare(report.share) }, { label:'Adds to blend', value:`+${points(report.points)} points` }] },
    { kind:'text', text:FACTOR_EXPLAINERS.infrastructure(snapshot, result) },
    { kind:'note', text:'Fibre distance is a prototype value; the fibre route and grid interconnection still need confirming.' }
  ], { actions:siteActions(snapshot, result), suggestions:['Which site is closest to fibre?'] })
}

export function infrastructureAllReply(snapshot:DashboardSnapshot):ChatReply {
  return reply(snapshot, [
    { kind:'heading', text:'Fibre distance across sites' },
    { kind:'table', caption:'Fibre distance and infrastructure score by site', columns:['Fibre', 'Infra score'], rows: snapshot.ranked.map(result => ({ label:shortName(result.site), values:[`${result.site.fibre_km} km`, `${factorValue('infrastructure', result.infrastructure)}/100`] })) }
  ], { suggestions:['Which site is closest to fibre?'] })
}

export function confidenceReply(snapshot:DashboardSnapshot, result?:SiteResult):ChatReply {
  const analysis = result ? decisionAnalysis(snapshot, result) : undefined
  return reply(snapshot, [
    { kind:'heading', text: result ? `Data confidence: ${result.site.name}` : 'Data confidence labels' },
    ...(result ? [{ kind:'text', text:confidenceNote(result) } as ReplyBlock] : []),
    { kind:'table', caption:'Data confidence by site', columns:['Label'], rows: snapshot.ranked.map(candidate => ({ label:shortName(candidate.site), values:[candidate.site.confidence] })) },
    { kind:'bullets', items:(Object.keys(CONFIDENCE_MEANING) as Confidence[]).map(label => `${label}: ${CONFIDENCE_MEANING[label]}.`) },
    ...(analysis ? [{ kind:'note', text:analysis.risks } as ReplyBlock] : [])
  ], { suggestions:['What should we verify before investing?'] })
}

export function rankingReply(snapshot:DashboardSnapshot):ChatReply {
  return reply(snapshot, [
    { kind:'heading', text:'Current ranking', sub:settingsSummary(snapshot.settings) },
    { kind:'table', caption:'Dashboard ranking', columns:['Rank', 'Score', 'Gates'], rows: snapshot.ranked.map((result, index) => ({ label:shortName(result.site), values:[ordinal(index + 1), String(result.score), result.feasible ? 'Pass' : `Fails ${failingChecks(result).map(check => check.label.toLowerCase()).join(', ')}`] })) },
    { kind:'text', text:'Sites that pass every hard gate rank first; within each group, the higher score ranks higher.' }
  ], { actions: snapshot.ranked[0].site.id !== snapshot.selectedSiteId ? [select(snapshot.ranked[0])] : [], suggestions:[`Why is ${shortName(snapshot.ranked[0].site)} ranked first?`, 'Compare the top two sites'] })
}

export function measureReply(snapshot:DashboardSnapshot, measure:Measure, direction:'asc' | 'desc'):ChatReply {
  const info = MEASURES[measure]
  const sorted = rankByMeasure(snapshot, measure, direction)
  const leader = sorted[0]
  const word = direction === 'asc' ? 'lowest' : 'highest'
  return reply(snapshot, [
    { kind:'heading', text:`${info.label}: ${word} first` },
    { kind:'text', text:`${leader.site.name} has the ${word} ${info.label.toLowerCase()}: ${info.format(info.value(leader))}.` },
    { kind:'table', caption:`${info.label} by site`, columns:[info.label.replace(/ \(index\)$/, ''), 'Rank', 'Gates'], rows: sorted.map(result => ({ label:shortName(result.site), values:[info.format(info.value(result)), ordinal(rankOf(snapshot, result.site.id)), result.feasible ? 'Pass' : 'Fail'] })) },
    ...(measure === 'score' ? [{ kind:'note', text:'The dashboard ranking puts passing sites first, so its order can differ from pure score order.' } as ReplyBlock] : []),
    ...(measure === 'surplus' || measure === 'capacity' ? [{ kind:'note', text:'Surplus and capacity are modelled prototype inputs, not commitments of available power.' } as ReplyBlock] : [])
  ], { actions:siteActions(snapshot, leader), suggestions:[`Explain ${shortName(leader.site)} in plain language`] })
}

export function compareReply(snapshot:DashboardSnapshot, results:SiteResult[]):ChatReply {
  if (results.length > 3) return rankingReply(snapshot)
  const [first, second] = results
  const short = (result:SiteResult) => shortName(result.site)
  const rows = [
    { label:'Dashboard rank', values: results.map(result => ordinal(rankOf(snapshot, result.site.id))) },
    { label:'Composite score', values: results.map(result => String(result.score)) },
    { label:'Hard gates', values: results.map(result => result.feasible ? 'All pass' : `Fails ${failingChecks(result).map(check => check.label.toLowerCase()).join(', ')}`) },
    { label:'Est. usable surplus', values: results.map(result => kw(result.site.surplus_kw)) },
    { label:'Renewable capacity', values: results.map(result => kw(result.site.generation_kw)) },
    { label:'Elevation · slope', values: results.map(result => `${result.site.elevation_m.toLocaleString()} m · ${result.site.slope_deg}°`) },
    { label:'People/km²', values: results.map(result => result.site.population_density_km2.toLocaleString()) },
    { label:'Fibre distance', values: results.map(result => `${result.site.fibre_km} km`) },
    { label:'Data confidence', values: results.map(result => result.site.confidence) }
  ]
  const leads = (a:SiteResult, b:SiteResult) => SCORE_FACTORS.filter(factor => a[factor] > b[factor]).map(factor => FACTOR_LABELS[factor].toLowerCase())
  const summary:string[] = [rankExplanation(snapshot, first, second)]
  if (results.length === 2) {
    const firstLeads = leads(first, second), secondLeads = leads(second, first)
    if (firstLeads.length) summary.push(`${short(first)} scores higher on ${listNames(firstLeads)}.`)
    if (secondLeads.length) summary.push(`${short(second)} scores higher on ${listNames(secondLeads)}.`)
  }
  return reply(snapshot, [
    { kind:'heading', text:`Comparing ${listNames(results.map(short))}` },
    { kind:'table', caption:`Comparison of ${listNames(results.map(result => result.site.name))}`, columns: results.map(short), rows },
    { kind:'bullets', items:summary }
  ], { actions: results.filter(result => result.site.id !== snapshot.selectedSiteId).map(select), suggestions:[`How is ${short(first)}'s score calculated?`, `How is ${short(second)}'s score calculated?`] })
}

/** Explains the engine's ordering of two sites: gate status first, then score and lens fit. */
export function rankExplanation(snapshot:DashboardSnapshot, a:SiteResult, b:SiteResult):string {
  const [higher, lower] = rankOf(snapshot, a.site.id) < rankOf(snapshot, b.site.id) ? [a, b] : [b, a]
  const name = (result:SiteResult) => result.site.name
  if (higher.feasible && !lower.feasible) return `${name(higher)} ranks above ${name(lower)} because it passes every hard gate and ${name(lower)} fails ${gateNames(failingChecks(lower))}.${lower.score > higher.score ? ` That holds even though ${name(lower)} has the higher score (${lower.score} vs ${higher.score}).` : ''}`
  const status = higher.feasible ? 'Both pass every hard gate' : 'Neither passes every hard gate'
  const gaps = SCORE_FACTORS.map(factor => ({ factor, gap: higher.breakdown.contributions[factor] - lower.breakdown.contributions[factor] })).filter(item => item.gap > 0.05).sort((x, y) => y.gap - x.gap).slice(0, 2)
  const fit = higher.breakdown.lensFit !== lower.breakdown.lensFit ? ` Lens fit is ${higher.breakdown.lensFit}% vs ${lower.breakdown.lensFit}%.` : ''
  return `${status}, so the score decides: ${name(higher)} ${higher.score} vs ${name(lower)} ${lower.score}.${gaps.length ? ` The biggest weighted advantages for ${shortName(higher.site)}: ${listNames(gaps.map(item => `${FACTOR_LABELS[item.factor].toLowerCase()} (+${points(item.gap)})`))}.` : ''}${fit}`
}

export function rankReasonReply(snapshot:DashboardSnapshot, result:SiteResult, other?:SiteResult):ChatReply {
  const rank = rankOf(snapshot, result.site.id)
  const compareWith = other ?? (rank === 1 ? snapshot.ranked[1] : snapshot.ranked[rank - 2])
  const lines:string[] = []
  if (rank === 1) lines.push(result.feasible ? `${result.site.name} is ${ordinal(1)}: it passes every hard gate and has the highest score among passing sites (${result.score}).` : `${result.site.name} is ${ordinal(1)}, but no site passes every hard gate at these settings, so the ranking is by score alone.`)
  else lines.push(`${result.site.name} is ${ordinal(rank)} of ${snapshot.ranked.length}.`)
  if (compareWith) lines.push(rankExplanation(snapshot, result, compareWith))
  return reply(snapshot, [
    { kind:'heading', text:`Why ${result.site.name} is ${ordinal(rank)}` },
    { kind:'bullets', items:lines },
    { kind:'note', text:'Ranking rule: passing sites first, then by composite score.' }
  ], { actions:siteActions(snapshot, result), suggestions:[`How is ${shortName(result.site)}'s score calculated?`, ...(compareWith ? [`Compare ${shortName(result.site)} with ${shortName(compareWith.site)}`] : [])] })
}

export function recommendReply(snapshot:DashboardSnapshot, result?:SiteResult):ChatReply {
  const disclaimer = 'I can’t make an investment recommendation. GridSight is a screening tool built on prototype data. Here is what the dashboard currently shows.'
  if (result) return overviewReply(snapshot, result, disclaimer)
  const passing = snapshot.ranked.filter(candidate => candidate.feasible)
  const analysis = decisionAnalysis(snapshot, selectedResult(snapshot))
  return reply(snapshot, [
    { kind:'heading', text:'What the dashboard currently favours', sub:settingsSummary(snapshot.settings) },
    { kind:'text', text:disclaimer },
    { kind:'bullets', items: passing.length ? passing.slice(0, 3).map(candidate => `${ordinal(rankOf(snapshot, candidate.site.id))} ${candidate.site.name}: ${scoreOutOf100(candidate.score)}, passes all hard gates (data: ${candidate.site.confidence}).`) : ['No site passes every hard gate at the current settings.'] },
    { kind:'note', text:analysis.recommendation }
  ], { actions: passing[0] && passing[0].site.id !== snapshot.selectedSiteId ? [select(passing[0])] : [], suggestions:[...(passing[0] ? [`Explain ${shortName(passing[0].site)} in plain language`] : []), 'Compare the top two sites', 'What should we verify before investing?'] })
}

export function settingsReply(snapshot:DashboardSnapshot):ChatReply {
  const shares = normaliseWeights(snapshot.settings.weights)
  const selected = selectedResult(snapshot)
  const runnerUp = runnerUpResult(snapshot)
  const isDefault = JSON.stringify(snapshot.settings) === JSON.stringify(DEFAULT_SETTINGS)
  return reply(snapshot, [
    { kind:'heading', text:'Current dashboard settings' },
    { kind:'facts', items:[
      { label:'Lens', value:`${MODE_LABELS[snapshot.settings.mode]} (${MODE_LENS_LABELS[snapshot.settings.mode]} lens)` },
      { label:'Target IT load', value:kw(snapshot.settings.targetLoadKw) },
      { label:'Facility demand', value:`${kw(facilityDemandKw(snapshot))} (× PUE ${PUE})` },
      { label:'Density cap', value:people(snapshot.settings.maxPopDensity) },
      { label:'Selected site', value:`${selected.site.name} (${ordinal(rankOf(snapshot, selected.site.id))})` },
      { label:'Runner-up (#2 in ranking)', value: runnerUp?.site.name ?? 'None' }
    ] },
    { kind:'table', caption:'Scoring weights', columns:['Slider', 'Share'], rows: SCORE_FACTORS.map(factor => ({ label:FACTOR_LABELS[factor], values:[`${snapshot.settings.weights[factor]}%`, percentShare(shares[factor])] })) }
  ], { actions:[...(isDefault ? [] : [{ label:'Reset all settings', action:{ type:'applySettings', settings:DEFAULT_SETTINGS, reason:'reset' } as DashboardAction }]), { label:'Go to controls', action:{ type:'reveal', target:'controls' } }], suggestions:['Which sites pass?', 'How is the score calculated?'] })
}

export function analysisReply(snapshot:DashboardSnapshot, result:SiteResult):ChatReply {
  const analysis = decisionAnalysis(snapshot, result)
  return reply(snapshot, [
    { kind:'heading', text:`Decision Agent analysis: ${result.site.name}`, sub:'Same deterministic analysis as the “Run Deterministic Decision Agent” button' },
    { kind:'facts', items:[
      { label:'Reasoning', value:analysis.reasoning }, { label:'Comparison', value:analysis.comparison }, { label:'Energy scheduling', value:analysis.schedule },
      { label:'Spatial analysis', value:analysis.spatial }, { label:'Risks', value:analysis.risks }, { label:'Recommendation', value:analysis.recommendation }
    ].filter(item => item.value) }
  ], { actions:siteActions(snapshot, result), suggestions:[`Explain ${shortName(result.site)} in plain language`] })
}

const NAV_HELP:Record<NavigationTarget | 'lens' | 'agent', string> = {
  controls:'The target compute load, density cap and weight sliders are in the “Site analysis” panel on the left (at the top on phones).',
  weights:'The five scoring-weight sliders are under “Scoring weights” in the Site analysis panel. They are auto-normalised, so they do not need to add up to 100.',
  candidates:'The candidate cards are at the bottom of the Site analysis panel, in ranked order. Click a card to select that site.',
  map:'The Kenya opportunity map is in the centre (below the controls on phones). Click a marker to select a site. Green passes the screen, amber passes with trade-offs, red fails a gate.',
  details:'Details for the selected site are in the right-hand panel (below the map on smaller screens): gates, metrics, the 24-hour energy chart and the Decision Agent.',
  lens:'Switch between “Surplus Energy Sites” and “New Investment Sites” with the toggle at the top of the page.',
  agent:'“Run Deterministic Decision Agent” is at the bottom of the site details. You can also ask me for a “full analysis”.'
}
export function navigateReply(snapshot:DashboardSnapshot, target?:NavigationTarget | 'lens' | 'agent'):ChatReply {
  if (!target) return reply(snapshot, [{ kind:'heading', text:'Finding your way around' }, { kind:'bullets', items:Object.values(NAV_HELP) }, { kind:'text', text:'You can also ask me to do it, for example “select Lodwar”, “set the load to 600 kW”, “switch to new investment sites” or “reset weights”.' }])
  const actions:ActionButton[] = target === 'lens'
    ? [{ label:`Switch to ${MODE_LABELS[snapshot.settings.mode === 'surplus' ? 'investment' : 'surplus']}`, action:{ type:'setMode', mode: snapshot.settings.mode === 'surplus' ? 'investment' : 'surplus' } }]
    : [{ label:`Go to ${NAVIGATION_LABELS[target === 'agent' ? 'details' : target]}`, action:{ type:'reveal', target: target === 'agent' ? 'details' : target } }]
  return reply(snapshot, [{ kind:'text', text:NAV_HELP[target] }], { actions })
}

export function markerReply(snapshot:DashboardSnapshot, result?:SiteResult):ChatReply {
  const legend = (['pass', 'tradeoff', 'fail'] as const).map(status => `${MARKER_STYLES[status].colourName[0].toUpperCase()}${MARKER_STYLES[status].colourName.slice(1)} (“${MARKER_STYLES[status].label}”): ${status === 'fail' ? 'fails at least one hard gate' : status === 'pass' ? `passes all gates and scores above ${MARKER_GREEN_ABOVE}` : `passes all gates but scores ${MARKER_GREEN_ABOVE} or below`}. Now: ${snapshot.ranked.filter(candidate => markerStatus(candidate) === status).map(candidate => shortName(candidate.site)).join(', ') || 'none'}.`)
  if (!result) return reply(snapshot, [{ kind:'heading', text:'Map marker colours' }, { kind:'bullets', items:legend }])
  const status = markerStatus(result)
  const why = status === 'fail' ? `it fails ${gateNames(failingChecks(result))}` : status === 'pass' ? `it passes every hard gate and scores ${result.score}, above ${MARKER_GREEN_ABOVE}` : `it passes every hard gate but scores ${result.score}, which is ${MARKER_GREEN_ABOVE} or below`
  return reply(snapshot, [{ kind:'text', text:`${result.site.name} shows ${MARKER_STYLES[status].colourName} (“${MARKER_STYLES[status].label}”) because ${why}.` }, { kind:'bullets', items:legend }], { actions:siteActions(snapshot, result) })
}

export function glossaryReply(snapshot:DashboardSnapshot, term:GlossaryTerm):ChatReply {
  const selected = selectedResult(snapshot)
  const { targetLoadKw, maxPopDensity, mode } = snapshot.settings
  const entries:Record<GlossaryTerm, [string, string]> = {
    pue:['PUE (power usage effectiveness)', `Total facility power divided by the power used by the computing equipment. GridSight assumes ${PUE}, so your ${kw(targetLoadKw)} IT load means about ${kw(facilityDemandKw(snapshot))} in total once cooling and overhead are included.`],
    itLoad:['IT load', `The power drawn by the computing equipment itself. You set it with the “Target AI compute load” slider (${kw(TARGET_LOAD_CONTROL.min)}–${kw(TARGET_LOAD_CONTROL.max)}); it is ${kw(targetLoadKw)} now. The power gate compares each site's surplus with this number.`],
    facilityDemand:['Facility demand', `IT load × PUE ${PUE}: ${kw(facilityDemandKw(snapshot))} at your current settings. It is shown for context; the prototype power gate uses the IT load.`],
    surplus:['Estimated usable surplus', `Modelled renewable power left over after community needs. It is a prototype figure, not a commitment of available power. Selected site ${selected.site.name}: ${kw(selected.site.surplus_kw)}.`],
    gate:['Hard gates', `Must-pass screening rules. There are three: power (estimated surplus at least your IT load, ${kw(targetLoadKw)}), slope (no steeper than ${MAX_SLOPE_DEG}°) and population density (no more than your cap, ${people(maxPopDensity)}). Failing sites always rank below passing ones.`],
    densityCap:['Density cap (land-buffer constraint)', `The “Max Population Density” slider, now ${people(maxPopDensity)}. Sites more densely populated than this fail the density gate.`],
    lens:['Lens', `Two views of the same sites: “Surplus Energy Sites” (existing energy) and “New Investment Sites” (future investment). Each site has a fit percentage for each lens that scales its score. Current lens: ${MODE_LABELS[mode]}.`],
    spatial:['Spatial (terrain) score', `A 0–100 score combining elevation (full marks above ${ELEVATION_FULL_MARKS_M.toLocaleString()} m), slope (flatter is better) and population-density suitability (best between ${DENSITY_BANDS.idealMin} and ${DENSITY_BANDS.idealMax.toLocaleString()} people/km²).`],
    composite:['Composite score', 'The weighted blend of the five factor scores using your weight sliders, scaled by the site\'s fit with the current lens. It is a relative screening signal, not a financial return.'],
    confidence:['Data confidence labels', (Object.keys(CONFIDENCE_MEANING) as Confidence[]).map(label => `${label}: ${CONFIDENCE_MEANING[label]}.`).join(' ')],
    need:['Energy need & rationing', 'How underserved an area is, from prototype indices for unserved grid, rationing frequency and untapped local resource. Higher need scores higher.'],
    runnerUp:['Runner-up', `The second site in the current ranking, as shown in the site details: ${runnerUpResult(snapshot)?.site.name ?? 'none'}.`],
    normalised:['Auto-normalised weights', 'The weight sliders do not need to add up to 100. GridSight converts them into shares that do, so only their relative sizes matter.']
  }
  const [title, text] = entries[term]
  return reply(snapshot, [{ kind:'heading', text:title }, { kind:'text', text }], { suggestions:['How is the score calculated?', 'What are the hard gates?'].filter(question => !(term === 'gate' && question.includes('hard gates'))) })
}

export function whatIfReply(snapshot:DashboardSnapshot, changes:Partial<DashboardSettings>, focus?:SiteResult):ChatReply {
  const after = simulate(snapshot, changes)
  const describe:string[] = []
  if (changes.targetLoadKw !== undefined) describe.push(`IT load ${kw(changes.targetLoadKw)} (now ${kw(snapshot.settings.targetLoadKw)})`)
  if (changes.maxPopDensity !== undefined) describe.push(`density cap ${people(changes.maxPopDensity)} (now ${people(snapshot.settings.maxPopDensity)})`)
  if (changes.mode) describe.push(`${MODE_LABELS[changes.mode]} lens`)
  if (changes.weights) for (const factor of SCORE_FACTORS) if (changes.weights[factor] !== snapshot.settings.weights[factor]) describe.push(`${FACTOR_LABELS[factor].toLowerCase()} weight ${changes.weights[factor]}% (now ${snapshot.settings.weights[factor]}%)`)
  const blocks:ReplyBlock[] = [
    { kind:'heading', text:'What if…', sub:listNames(describe) },
    { kind:'text', text:'Here is what the engine returns with that change. The dashboard itself is unchanged.' }
  ]
  if (focus) {
    const focusAfter = findResult(after, focus.site.id)!
    blocks.push({ kind:'text', text:`${focus.site.name} would ${focusAfter.feasible ? 'pass every hard gate' : `fail ${gateNames(failingChecks(focusAfter))}`} and rank ${ordinal(rankOf(after, focus.site.id))} with ${scoreOutOf100(focusAfter.score)} (now ${ordinal(rankOf(snapshot, focus.site.id))}, ${scoreOutOf100(focus.score)}).` }, checksBlock(focusAfter))
  }
  blocks.push({ kind:'bullets', items:outcomeLines(snapshot, after, focus?.site.id) })
  const applied:Partial<DashboardSettings> = { ...changes }
  if (applied.targetLoadKw !== undefined) applied.targetLoadKw = snapLoad(applied.targetLoadKw)
  if (applied.maxPopDensity !== undefined) applied.maxPopDensity = snapDensity(applied.maxPopDensity)
  if (applied.weights) { const w = applied.weights; applied.weights = { renewable:snapWeight(w.renewable), neglect:snapWeight(w.neglect), jobs:snapWeight(w.jobs), infrastructure:snapWeight(w.infrastructure), topography:snapWeight(w.topography) } }
  const snapped = applied.targetLoadKw !== changes.targetLoadKw || applied.maxPopDensity !== changes.maxPopDensity || JSON.stringify(applied.weights) !== JSON.stringify(changes.weights)
  if (snapped) blocks.push({ kind:'note', text:`The sliders have fixed ranges and steps, so applying this would set ${listNames([applied.targetLoadKw !== undefined ? kw(applied.targetLoadKw) : '', applied.maxPopDensity !== undefined ? people(applied.maxPopDensity) : '', ...(applied.weights ? SCORE_FACTORS.filter(f => applied.weights![f] !== snapshot.settings.weights[f]).map(f => `${FACTOR_LABELS[f].toLowerCase()} weight ${applied.weights![f]}%`) : [])].filter(Boolean))}.` })
  return reply(snapshot, blocks, {
    actions:[{ label: snapped ? 'Apply nearest slider values' : 'Apply to dashboard', action:{ type:'applySettings', settings:applied } }],
    suggestions:['Which sites pass now?', 'What are my current settings?']
  })
}

export function helpReply(snapshot:DashboardSnapshot, greeting = false):ChatReply {
  const selected = selectedResult(snapshot)
  const failing = snapshot.ranked.find(result => !result.feasible)
  return reply(snapshot, [
    { kind:'text', text:`${greeting ? 'Hi! ' : ''}I explain what the GridSight dashboard shows, in plain language, using only its own data and decision engine.` },
    { kind:'bullets', items:[
      'Explain a site’s suitability, score and hard gates',
      'Answer questions on energy surplus, compute load, population density, terrain and fibre',
      'Compare sites and list which pass',
      'Try “what if” settings without changing the dashboard',
      'Select sites or change settings when you ask, with undo'
    ] },
    { kind:'note', text:'No external AI service is used. If the data does not cover something, I will say so instead of guessing.' }
  ], { suggestions:[`Is ${shortName(selected.site)} suitable?`, ...(failing ? [`Why does ${shortName(failing.site)} fail?`] : []), 'Compare the top two sites', `What does ${kw(snapshot.settings.targetLoadKw)} of compute need?`] })
}

export function unsupportedReply(snapshot:DashboardSnapshot, what:string):ChatReply {
  const closest:Record<string, string> = {
    'temperature or climate':'The closest signal it has is elevation, which the terrain score rewards (the factor is labelled “Terrain, cooling & density”).',
    'network latency':'The closest signal it has is distance to fibre.',
    'carbon or emissions':'The closest signal it has is each site’s renewable share.',
    'resource measurements (irradiance, wind or river flow)':'It only holds modelled 24-hour generation profiles and an estimated surplus per site.',
    'job-count':'It holds a jobs & community co-benefit potential index (0–100) per site, not a job count.',
    'cost, price or financial':'This prototype has no cost, tariff or revenue inputs.'
  }
  return reply(snapshot, [{ kind:'text', text:`GridSight doesn’t hold ${what} data, so I can’t answer that without guessing. ${closest[what] ?? ''}`.trim() }], { suggestions:['What can you do?', 'Which sites pass?'] })
}

export function unknownPlaceReply(snapshot:DashboardSnapshot, place:string):ChatReply {
  return reply(snapshot, [{ kind:'text', text:`I couldn’t find “${place}” among GridSight’s ${snapshot.ranked.length} candidate sites, so I have no data for it. The current candidates are ${listNames(snapshot.ranked.map(result => result.site.name))}.` }], { suggestions:snapshot.ranked.slice(0, 3).map(result => `Tell me about ${shortName(result.site)}`) })
}

export function fallbackReply(snapshot:DashboardSnapshot):ChatReply {
  const selected = selectedResult(snapshot)
  return reply(snapshot, [{ kind:'text', text:'I’m not sure how to answer that from the dashboard’s data. I can explain scores and hard gates, answer questions about energy, compute, population density, terrain, fibre and data confidence, compare sites, or change dashboard settings.' }],
    { suggestions:[`Explain ${shortName(selected.site)} in plain language`, 'Which sites pass?', 'How is the score calculated?', 'What can you do?'] })
}

export const thanksReply = (snapshot:DashboardSnapshot):ChatReply => reply(snapshot, [{ kind:'text', text:'You’re welcome. Ask me anything else about the sites or settings.' }], { suggestions:['Which sites pass?', 'Compare the top two sites'] })
