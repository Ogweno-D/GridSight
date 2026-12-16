// "See GridSight in Action": the walkthrough's script. Pure (no three.js, no network) so it can be tested.
//
// Every figure comes from the SimulationModel (dataset values and engine results) or from the engine itself
// (rankSites through buildSimulation). The script never decides feasibility: it branches on the engine's verdict.
// A site that fails a hard gate gets the "blocked" story (no construction, no operation, no benefits), never a
// deployment. Anything invented for the story (buildings, construction, people, vehicles, jobs, suppliers, training
// or revenue scenes) is tagged illustrative or potential, and the copy says "could", never "will".
import { sites as allSites } from '../../data/sites'
import { MODE_LABELS, TARGET_LOAD_CONTROL, controlSteps, type DashboardSettings } from '../../lib/dashboard'
import { PUE, rankSites } from '../../lib/scoring'
import type { GateCheck, GateId } from '../../types/site'
import { buildImpact } from '../impact/benefits'
import { SOURCE_LABELS, buildSimulation, formatKw, hourLabel, hourRangeLabel, type SimulationModel, type SourceToggles } from '../model'

export type FactTag = 'dataset' | 'engine' | 'input' | 'derived' | 'scenario' | 'illustrative' | 'potential'
export interface StoryFact { label:string; value:string; tag:FactTag; tone?:'pass' | 'fail' }
export type BeatStatus = 'pass' | 'fail' | 'info'

export const BEATS = {
  community:['arrive', 'people', 'existing'],
  energy:['source', 'served', 'split', 'surplus'],
  analysis:['energy', 'power-gate', 'density', 'slope', 'connectivity', 'compute', 'verdict'],
  buildViable:['prepare', 'modules', 'storage', 'power', 'fibre', 'cooling'],
  buildBlocked:['hold', 'why', 'change'],
  operateViable:['power-in', 'racks', 'cooling-on', 'data'],
  operateBlocked:['no-power', 'community-first'],
  benefitsViable:['jobs', 'business', 'skills', 'infrastructure', 'revenue', 'activity'],
  benefitsBlocked:['unchanged', 'condition'],
  picture:['wide', 'summary']
} as const
export type BeatId = (typeof BEATS)[keyof typeof BEATS][number]

export interface StoryBeat { id:BeatId; at:number; caption:string; narration:string; status?:BeatStatus; facts:StoryFact[] }
export type StorySceneId = 'community' | 'energy' | 'analysis' | 'build' | 'operate' | 'benefits' | 'picture'
export const SCENE_ORDER:StorySceneId[] = ['community', 'energy', 'analysis', 'build', 'operate', 'benefits', 'picture']
export interface StoryScene { id:StorySceneId; title:string; duration:number; beats:StoryBeat[]; notice?:string }
export type Verdict = 'viable' | 'blocked'
/** The seven GridSight checks shown in scene 3, with their status from the engine. */
export interface AnalysisStep { id:BeatId; label:string; status:BeatStatus }

export interface StoryPlan {
  siteId:string; siteName:string; confidence:string
  verdict:Verdict
  failing:GateId[]
  scenes:StoryScene[]
  steps:AnalysisStep[]
  summary:StoryFact[]
  /** Highest compute load (on the dashboard's slider steps) at which the engine passes this site, if any. */
  maxPassingLoadKw:number | null
  /** Best-ranked other site that passes at the current load, if any (engine ranking). */
  suggestion:{ siteId:string; name:string } | null
}

const withUnit = (value:number, unit:string) => `${value.toLocaleString('en-GB')}${unit === '°' ? '°' : ` ${unit}`}`
const listJoin = (items:string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
const beat = (id:BeatId, caption:string, narration:string, facts:StoryFact[] = [], status?:BeatStatus, min = MIN_BEAT):DraftBeat => ({ id, caption, narration, facts, status, min })

// Voiceover pacing: each beat lasts long enough to read its narration aloud at about 165 words a minute (plus a
// short lead-in), within limits, so the captions, animation and a recorded voiceover stay in step.
const WORDS_PER_SECOND = 2.75, LEAD_IN = .9, MIN_BEAT = 4, MAX_BEAT = 9.5
type DraftBeat = Omit<StoryBeat, 'at'> & { min:number }
type DraftScene = Omit<StoryScene, 'beats' | 'duration'> & { beats:DraftBeat[] }
/** Seconds a beat needs for its narration to be read aloud. */
export const narrationSeconds = (narration:string) => narration.trim().split(/\s+/).length / WORDS_PER_SECOND + LEAD_IN
function timed({ beats, ...scene }:DraftScene):StoryScene {
  let at = 0
  const out = beats.map(({ min, ...b }) => { const start = at; at += Math.round(Math.min(MAX_BEAT, Math.max(min, narrationSeconds(b.narration))) * 2) / 2; return { ...b, at:start } })
  return { ...scene, beats:out, duration:at }
}

export function buildStory(model:SimulationModel, settings:DashboardSettings, sources:SourceToggles):StoryPlan {
  const { site, result } = model
  const short = site.name.split(' ')[0]
  const src = SOURCE_LABELS[model.source].toLowerCase()
  const checks = Object.fromEntries(result.feasibility.checks.map(check => [check.id, check])) as Record<GateId, GateCheck>
  const failingChecks = result.feasibility.checks.filter(check => !check.passes)
  const failing = failingChecks.map(check => check.id)
  const failList = listJoin(failingChecks.map(check => check.label.toLowerCase()))
  const gates = `gate${failing.length === 1 ? '' : 's'}`
  const viable = result.feasible
  const impact = buildImpact(model)

  // Figures (all from the model; labels only).
  const supplyTag:FactTag = model.sourceOnline ? 'dataset' : 'scenario'
  const cap = formatKw(model.capacityKw), com = formatKw(model.communityKw), sur = formatKw(model.surplusKw), held = formatKw(model.notCountedKw)
  const it = formatKw(model.itLoadKw), fac = formatKw(model.facilityKw), gap = formatKw(Math.abs(model.remainingKw))
  const hours = hourRangeLabel(model.coveredHours)
  const density = withUnit(checks.density.measured, checks.density.unit), densityCap = withUnit(checks.density.limit, checks.density.unit)
  const slope = withUnit(checks.slope.measured, checks.slope.unit), slopeLimit = withUnit(checks.slope.limit, checks.slope.unit)
  const fibre = `${model.fibreKm} km`, infra = `${model.infrastructureScore.toFixed(0)}/100`, jobs = `${site.local_jobs_potential}/100`
  const rank = `#${model.rank} of ${model.siteCount}`, score = `${result.score}/100`
  const lens = MODE_LABELS[settings.mode]

  const fact = {
    county:{ label:'Location', value:site.county, tag:'dataset' } as StoryFact,
    density:{ label:'Population density', value:density, tag:'dataset' } as StoryFact,
    capacity:{ label:`Renewable capacity (${src} profile)`, value:cap, tag:supplyTag } as StoryFact,
    renewable:{ label:'Renewable share', value:`${site.renewable_pct}%`, tag:'dataset' } as StoryFact,
    hourly:{ label:`Modelled generation at ${hourLabel(model.hour)}`, value:formatKw(model.hourlyKw), tag:supplyTag } as StoryFact,
    community:{ label:'Community demand · served first', value:com, tag:'dataset' } as StoryFact,
    held:{ label:'Not counted as surplus', value:held, tag:'derived' } as StoryFact,
    surplus:{ label:'Potential surplus · not guaranteed', value:sur, tag:supplyTag } as StoryFact,
    it:{ label:'Requested IT load', value:it, tag:'input' } as StoryFact,
    facility:{ label:`Facility demand (PUE ${PUE})`, value:fac, tag:'engine' } as StoryFact,
    remaining:{ label:model.remainingKw >= 0 ? 'Remaining potential surplus' : 'Shortfall', value:gap, tag:'derived', tone:model.remainingKw >= 0 ? 'pass' : 'fail' } as StoryFact,
    hours:{ label:`Hours covered at ${it}`, value:hours, tag:'engine' } as StoryFact,
    fibre:{ label:'Distance to fibre', value:fibre, tag:'dataset' } as StoryFact,
    infra:{ label:'Fibre & grid infrastructure score', value:infra, tag:'engine' } as StoryFact,
    jobs:{ label:'Jobs & co-benefit score', value:jobs, tag:'dataset' } as StoryFact,
    direct:{ label:'Direct benefits on record', value:impact.counts.direct ? String(impact.counts.direct) : 'None', tag:'dataset' } as StoryFact,
    verdict:{ label:'Screening result', value:viable ? 'Passes all hard gates' : `Fails the ${failList} ${gates}`, tag:'engine', tone:viable ? 'pass' : 'fail' } as StoryFact,
    rank:{ label:`Rank and score (${lens} lens)`, value:`${rank} · ${score}`, tag:'engine' } as StoryFact,
    elevation:{ label:'Elevation', value:`${site.elevation_m.toLocaleString('en-GB')} m`, tag:'dataset' } as StoryFact,
    modules:{ label:'Compute modules shown', value:String(model.illustrative.modules), tag:'illustrative' } as StoryFact
  }
  const gateFact = (check:GateCheck):StoryFact => ({ label:`${check.label} gate`, value:`${withUnit(check.measured, check.unit)} ${check.rule === 'minimum' ? 'vs needed' : 'vs limit'} ${withUnit(check.limit, check.unit)}`, tag:'engine', tone:check.passes ? 'pass' : 'fail' })
  const status = (check:GateCheck):BeatStatus => check.passes ? 'pass' : 'fail'

  // Engine-backed alternatives for a blocked site.
  let maxPassingLoadKw:number | null = null, suggestion:StoryPlan['suggestion'] = null
  if (!viable) {
    const base = { siteId:site.id, hour:model.hour, sources, settings }
    maxPassingLoadKw = [...controlSteps(TARGET_LOAD_CONTROL)].reverse().find(load => buildSimulation({ ...base, itLoadKw:load }).result.feasible) ?? null
    const other = rankSites(allSites, model.itLoadKw, settings.weights, settings.mode, settings.maxPopDensity).find(candidate => candidate.feasible && candidate.site.id !== site.id)
    suggestion = other ? { siteId:other.site.id, name:other.site.name } : null
  }
  const changeLine = maxPassingLoadKw !== null
    ? `At ${formatKw(maxPassingLoadKw)} or less, ${short} passes every gate`
    : suggestion ? `${suggestion.name} passes at ${it}` : `No site passes at ${it}: try a lower compute load`

  const community:DraftScene = { id:'community', title:'Meet the community', beats:[
    beat('arrive', `${site.county}: a community that is already here`, `Before any data centre, people live and work here. This settlement is illustrative, drawn for ${site.name}.`, [fact.county, fact.density]),
    beat('people', `Homes, shops, a school and a clinic already use ${com}`, `Families, shops, pupils and patients are served first. GridSight’s data puts their demand at ${com}.`, [fact.community]),
    beat('existing', model.sourceOnline ? `Local ${src} generation already serves them` : `${SOURCE_LABELS[model.source]} switched off in this scenario`,
      model.sourceOnline ? `${short}’s modelled ${src} profile provides up to ${cap}. Other plants in the scene are illustrative.` : `With the site’s ${src} profile switched off there is no modelled generation, so the engine re-runs the site with none.`, [fact.capacity, fact.renewable])
  ] }

  const energy:DraftScene = { id:'energy', title:'Where the energy comes from', beats:[
    beat('source', `Energy starts at the ${src} plant: ${cap} of capacity`, `Electricity leaves the plant for the substation. At ${hourLabel(model.hour)} the modelled output is ${formatKw(model.hourlyKw)}.`, [fact.capacity, fact.hourly]),
    beat('served', `Community demand is served first: ${com}`, 'Power flows to homes, shops, the school and the clinic before anything else.', [fact.community]),
    beat('split', `What is left: ${sur} of potential surplus`, `GridSight counts ${sur} as potential surplus. ${model.notCountedKw > 0 ? `Another ${held} isn’t counted: commitments or reserve, which the data doesn’t itemise.` : 'Nothing else is held back.'}`, [fact.capacity, fact.community, fact.held, fact.surplus]),
    beat('surplus', 'Potential surplus: not guaranteed, not contracted', 'It waits at a possible connection point. Nothing flows to a data centre: there isn’t one yet.', [fact.surplus])
  ] }

  const verdictCaption = viable ? `7 · Passes all hard gates: rank ${rank}` : `7 · Fails the ${failList} ${gates} at ${it}`
  const analysis:DraftScene = { id:'analysis', title:'GridSight at work', beats:[
    beat('energy', '1 · Energy potential vs community demand', `GridSight reads ${cap} of generation and ${com} of community demand from its site data.`, [fact.capacity, fact.community], 'info'),
    beat('power-gate', checks.power.passes ? `2 · Potential surplus covers the requested ${it}` : `2 · Requested ${it} is more than the potential surplus`,
      `Power gate: ${sur} of potential surplus against a ${it} IT load. ${model.remainingKw >= 0 ? `${gap} would remain.` : `Short by ${gap}.`}`, [gateFact(checks.power), fact.remaining], status(checks.power)),
    beat('density', `3 · Population density: ${density} vs a ${densityCap} cap`,
      checks.density.passes ? 'Within the land-buffer cap set on the dashboard.' : 'Above the land-buffer cap set on the dashboard, so the site is screened out.', [gateFact(checks.density)], status(checks.density)),
    beat('slope', `4 · Terrain: ${slope} slope vs ${slopeLimit} limit`, 'The slab tilts to the site’s measured slope; the red outline marks the limit. Terrain shading is illustrative.', [gateFact(checks.slope)], status(checks.slope)),
    beat('connectivity', `5 · Fibre ${fibre} away, plus a grid connection point`, `Fibre distance is from the site data; the engine scores infrastructure ${infra}. Routes are not to scale.`, [fact.fibre, fact.infra], 'info'),
    beat('compute', `6 · ${it} of compute needs ${fac} at the meter`, `With PUE ${PUE}, ${it} of IT load means ${fac} of facility demand. Hours covered at this load: ${hours}.`, [fact.it, fact.facility, fact.hours], 'info'),
    beat('verdict', verdictCaption,
      viable ? `Score ${score} on the ${lens} lens. A screening result, not an engineering approval.` : 'GridSight stops here. It does not present a failed site as a deployment.', [fact.verdict, fact.rank], viable ? 'pass' : 'fail')
  ] }
  const steps:AnalysisStep[] = [
    { id:'energy', label:'Energy & demand', status:'info' },
    { id:'power-gate', label:'Surplus vs load', status:status(checks.power) },
    { id:'density', label:'Density', status:status(checks.density) },
    { id:'slope', label:'Slope', status:status(checks.slope) },
    { id:'connectivity', label:'Fibre & grid', status:'info' },
    { id:'compute', label:'Compute fit', status:'info' },
    { id:'verdict', label:'Verdict', status:viable ? 'pass' : 'fail' }
  ]

  const firstFail = failingChecks[0]
  const whyCaption = !firstFail ? '' : firstFail.id === 'power' ? `Requested ${it} is more than the ${sur} potential surplus`
    : firstFail.id === 'density' ? `${density} is above the ${densityCap} cap` : `${slope} slope exceeds the ${slopeLimit} limit`

  const build:DraftScene = viable
    ? { id:'build', title:'Building it: a proposed scenario', notice:'Proposed implementation scenario. Illustrative: nothing here has been built.', beats:[
      beat('prepare', 'Site preparation', 'Surveyors and local crews prepare the pad. Buildings, sizes and timings in this scene are illustrative.', [{ label:'Status', value:'Proposed, not built', tag:'illustrative' }]),
      beat('modules', `${model.illustrative.modules} prefabricated compute module${model.illustrative.modules === 1 ? ' is' : 's are'} lifted in`, `The module count follows the requested ${it}; it is not a sizing estimate.`, [fact.modules, fact.it]),
      beat('storage', 'Battery storage is installed', 'GridSight holds no storage data, so the battery is illustrative.', [{ label:'Battery', value:'No storage data', tag:'illustrative' }]),
      beat('power', `Connecting to the ${src} supply`, `A distribution line links the connection point to the campus. It can draw only on potential surplus, after community demand.`, [fact.surplus, fact.facility]),
      beat('fibre', 'Fibre-optic link laid to the network', `The nearest fibre is ${fibre} away (site data). The route is not to scale.`, [fact.fibre]),
      beat('cooling', 'Cooling plant comes online', `GridSight’s spatial score rewards elevation for cooling; this site sits at ${site.elevation_m.toLocaleString('en-GB')} m.`, [fact.elevation])
    ] }
    : { id:'build', title:'Implementation on hold', beats:[
      beat('hold', `No construction: ${short} fails the ${failList} ${gates}`, 'Under the current settings GridSight would not recommend building here, so the scene shows only a red blueprint.', failingChecks.map(gateFact), 'fail'),
      beat('why', whyCaption, result.feasibility.reasons.join(' '), failingChecks.map(gateFact), 'fail'),
      beat('change', changeLine, 'Change the compute demand or the site and replay: the story follows the engine.', maxPassingLoadKw !== null ? [{ label:'Highest passing load', value:formatKw(maxPassingLoadKw), tag:'engine' }] : [], 'info')
    ] }

  const operate:DraftScene = viable
    ? { id:'operate', title:'How it runs', beats:[
      beat('power-in', 'Potential surplus flows into the facility', `Community first, then up to ${it} of the ${sur} potential surplus reaches the campus.`, [fact.it, fact.facility, fact.remaining]),
      beat('racks', 'Server racks power up', 'Inference modules switch on. The number shown follows the compute demand: try the slider.', [fact.modules]),
      beat('cooling-on', 'Cooling keeps the servers in range', 'Fan speed in the scene follows the requested load (illustrative).', [fact.facility]),
      beat('data', 'Fibre carries AI requests in and answers out', `Traffic on the fibre link is illustrative. Best-covered hours at this load: ${hours}.`, [fact.hours, fact.fibre])
    ] }
    : { id:'operate', title:'Why it can’t run here', beats:[
      checks.power.passes
        ? beat('no-power', 'No facility runs on a site that fails its screen', `${short} has enough potential surplus, but fails the ${failList} ${gates}, so the facility stays a blueprint.`, failingChecks.map(gateFact), 'fail')
        : beat('no-power', `${sur} of potential surplus can’t power ${it}`, `Short by ${gap}. GridSight won’t show servers running on power that isn’t there.`, [gateFact(checks.power), fact.remaining], 'fail'),
      beat('community-first', 'Community supply stays first', `Homes, shops, the school and the clinic keep their ${com}. A data centre never takes priority over them.`, [fact.community])
    ] }

  const benefits:DraftScene = viable
    ? { id:'benefits', title:'What could change for the community', notice:'Potential opportunities, shown illustratively. Not commitments or verified outcomes.', beats:[
      beat('jobs', 'Potential jobs: building, maintaining, operating', `Construction crews, technicians and operations staff could come from nearby. ${short}’s jobs co-benefit score is ${jobs}. No jobs are guaranteed.`, [fact.jobs, fact.direct, { label:'Workers shown', value:'Illustrative', tag:'illustrative' }]),
      beat('business', 'Local suppliers could serve the site', 'A matatu shuttles workers, a vendor sells lunch and a contractor delivers cable, if work is sourced locally.', [{ label:'Supplier contracts', value:'None on record', tag:'potential' }]),
      beat('skills', 'Training could build local skills', 'A trainer runs a session for local people; an apprentice learns battery maintenance. This needs a training partner to commit.', [{ label:'Training partnerships', value:'None on record', tag:'potential' }]),
      beat('infrastructure', 'Shared fibre and grid upgrades, only where agreed', 'Fibre could reach the school and clinic, and grid upgrades could help neighbours, if agreements permit. Nothing is committed.', [fact.fibre, { label:'Shared access', value:'Needs agreement', tag:'potential' }]),
      beat('revenue', 'A new customer for surplus energy', `Buying up to ${it} of the ${sur} surplus could add revenue for the renewable project. No power-purchase agreement is on record.`, [fact.it, fact.surplus, { label:'Energy revenue', value:'Possible, not contracted', tag:'potential' }]),
      beat('activity', 'More activity around the project', 'Shops, the market and boda-boda riders could see more customers. These are possibilities to verify with the community, not results.', [fact.direct, { label:'Economic impact', value:'Not modelled', tag:'potential' }])
    ] }
    : { id:'benefits', title:'The community, as it is today', beats:[
      beat('unchanged', 'No project here, so no projected benefits', `GridSight explores community opportunities only for sites that pass its screen. ${impact.counts.onHold} opportunities stay on hold.`, [fact.verdict, fact.community]),
      beat('condition', changeLine, 'Change the site or compute demand and replay the story.', [])
    ] }

  const summary:StoryFact[] = [fact.verdict, fact.rank, fact.capacity, fact.community, fact.surplus, fact.it, fact.facility, fact.remaining, fact.hours, fact.fibre, fact.jobs, fact.direct]
  const picture:DraftScene = { id:'picture', title:'The complete picture', beats:[
    beat('wide', viable ? 'Renewable energy, AI infrastructure and local development, together' : `${short} is screened out under the current settings`,
      viable ? 'GridSight finds places where these could complement one another: community demand first, then only potential surplus for compute.'
        : 'GridSight finds places where renewable energy, AI infrastructure and local development could complement one another, and flags where they don’t.', [fact.verdict]),
    beat('summary', `Summary: ${site.name}`, 'Figures are GridSight data and engine results. Buildings, construction, people and benefit scenes are illustrative.', summary, undefined, 10)
  ] }

  return {
    siteId:site.id, siteName:site.name, confidence:site.confidence,
    verdict:viable ? 'viable' : 'blocked', failing,
    scenes:[community, energy, analysis, build, operate, benefits, picture].map(timed),
    steps, summary, maxPassingLoadKw, suggestion
  }
}

/** The beat playing at time `t` within a scene (the last one whose start has passed). */
export function beatAt(scene:StoryScene, t:number):StoryBeat {
  let current = scene.beats[0]
  for (const b of scene.beats) if (t >= b.at) current = b
  return current
}
