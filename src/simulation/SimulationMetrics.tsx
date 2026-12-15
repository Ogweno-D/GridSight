import { AlertTriangle, Check, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { MODE_LABELS, type DashboardSettings } from '../lib/dashboard'
import { PUE } from '../lib/scoring'
import { BAR_COLOURS } from './palette'
import { SOURCE_LABELS, formatKw, hourLabel, hourRangeLabel, type SimulationModel } from './model'
import { buildImpact } from './impact/benefits'

const withUnit = (value:number, unit:string) => `${value.toLocaleString('en-GB')}${unit === '°' ? '' : ' '}${unit}`

type TagKind = 'dataset' | 'verified' | 'engine' | 'input' | 'derived' | 'scenario' | 'simulated'
const TAG_TEXT:Record<Exclude<TagKind, 'dataset'>, string> = { verified:'Verified', engine:'Engine', input:'Your input', derived:'Derived', scenario:'Scenario', simulated:'Simulated' }

function Tag({ kind, confidence }:{ kind:TagKind; confidence?:string }) {
  const text = kind === 'dataset' ? `Dataset · ${confidence}` : TAG_TEXT[kind]
  return <span className={`sim-tag sim-tag-${kind}`}>{text}</span>
}

function Kpi({ label, value, tag, note, tone }:{ label:string; value:string; tag:ReactNode; note?:string; tone?:'warn' }) {
  return <div className={'sim-kpi' + (tone ? ` sim-kpi-${tone}` : '')}>
    <dt>{label}</dt>
    <dd><b>{value}</b>{tag}{note && <small>{note}</small>}</dd>
  </div>
}

function CapacityBar({ model }:{ model:SimulationModel }) {
  const used = Math.min(model.itLoadKw, model.surplusKw)
  const parts = [
    { key:'community', label:'Community demand', kw:model.communityKw, colour:BAR_COLOURS.community },
    { key:'supply', label:'Compute load within potential surplus', kw:used, colour:BAR_COLOURS.supply },
    { key:'remaining', label:'Remaining potential surplus', kw:Math.max(0, model.remainingKw), colour:BAR_COLOURS.remaining },
    { key:'notCounted', label:'Not counted as surplus', kw:model.notCountedKw, colour:BAR_COLOURS.notCounted }
  ]
  if (!model.capacityKw) return <p className="sim-empty"><AlertTriangle size={14} aria-hidden="true"/> No modelled generation in this scenario: community demand ({formatKw(model.communityKw)}) and the requested load would go unserved.</p>
  const summary = parts.map(part => `${part.label} ${formatKw(part.kw)}`).join(', ')
  return <figure className="sim-capacity">
    <figcaption>How {formatKw(model.capacityKw)} of capacity is accounted <Tag kind="derived"/></figcaption>
    <div className="sim-bar" role="img" aria-label={`Capacity split: ${summary}.`}>
      {parts.filter(part => part.kw > 0).map(part => <span key={part.key} style={{ flexGrow:part.kw, background:part.colour }} title={`${part.label}: ${formatKw(part.kw)}`}/>)}
    </div>
    <ul className="sim-bar-legend">
      {parts.map(part => <li key={part.key}><i style={{ background:part.colour }} aria-hidden="true"/>{part.label}<b>{formatKw(part.kw)}</b></li>)}
    </ul>
    {model.remainingKw < 0 && <p className="sim-shortfall"><AlertTriangle size={14} aria-hidden="true"/> Requested load exceeds the potential surplus by {formatKw(-model.remainingKw)}.</p>}
  </figure>
}

/** Community Impact opportunities: counts from the impact module, which follows the engine's screen result. */
function ImpactKpi({ model }:{ model:SimulationModel }) {
  const { counts, screenPasses } = buildImpact(model)
  return <Kpi label="Community impact opportunities" value={screenPasses ? `${counts.potential} potential` : `${counts.onHold} on hold`} tag={<Tag kind="derived"/>}
    note={`${counts.direct} direct (no agreements on record) · ${counts.illustrative} illustrative scene items${screenPasses ? '' : ' · site fails the screen at this load'}`} tone={screenPasses ? undefined : 'warn'}/>
}

export default function SimulationMetrics({ model, settings }:{ model:SimulationModel; settings:DashboardSettings }) {
  const { site, result } = model
  const confidence = site.confidence
  const datasetTag = model.sourceOnline ? <Tag kind={confidence === 'Confirmed' ? 'verified' : 'dataset'} confidence={confidence}/> : <Tag kind="scenario"/>
  const plainTag = <Tag kind={confidence === 'Confirmed' ? 'verified' : 'dataset'} confidence={confidence}/>
  const short = site.name.split(' ')[0]
  return <div className="sim-metrics">
    <h2>Live site figures</h2>
    <div className="eyebrow">{site.county} · <span>{confidence}</span></div>
    <h3 className="sim-site-name">{site.name}</h3>
    <p className="sim-key">
      <Tag kind="dataset" confidence={confidence}/> GridSight site data <Tag kind="engine"/> decision engine <Tag kind="input"/> <Tag kind="derived"/> <Tag kind="simulated"/> scene only
    </p>

    {!model.sourceOnline && <div className="banner warn sim-scenario"><b>Scenario: {SOURCE_LABELS[model.source].toLowerCase()} switched off.</b> GridSight models {short}’s generation with a single {SOURCE_LABELS[model.source].toLowerCase()} profile and holds no per-source split, so the engine is re-run with no generation. Scenario figures are not dataset values.</div>}

    <div className={'banner ' + (result.feasible ? 'ok' : 'warn') + ' sim-gates'}>
      <b>{result.feasible ? 'Passes all hard gates' : 'Fails a hard gate'}</b> <Tag kind="engine"/>
      <ul>{result.feasibility.checks.map(check => <li key={check.id}>
        {check.passes ? <Check size={13} aria-hidden="true"/> : <X size={13} aria-hidden="true"/>}<span className="sim-sr-only">{check.passes ? 'Pass' : 'Fail'}:</span> {check.label}: {withUnit(check.measured, check.unit)} {check.rule === 'minimum' ? 'vs needed' : 'vs limit'} {withUnit(check.limit, check.unit)}
      </li>)}</ul>
      <small>Rank #{model.rank} of {model.siteCount} · score {result.score}/100 · {MODE_LABELS[settings.mode]} lens · density cap {settings.maxPopDensity.toLocaleString('en-GB')} people/km²</small>
    </div>

    <dl className="sim-kpis">
      <Kpi label="Renewable capacity" value={formatKw(model.capacityKw)} tag={datasetTag} note={`${SOURCE_LABELS[model.source]} profile · ${site.renewable_pct}% renewable`}/>
      <Kpi label="Community demand" value={formatKw(model.communityKw)} tag={plainTag} note="Served before any surplus"/>
      <Kpi label="Potential surplus" value={formatKw(model.surplusKw)} tag={datasetTag} note="Not guaranteed or contracted"/>
      <Kpi label="Requested compute load" value={formatKw(model.itLoadKw)} tag={<Tag kind="input"/>} note={`Facility ${formatKw(model.facilityKw)} incl. PUE ${PUE} (engine)`}/>
      <Kpi label={model.remainingKw >= 0 ? 'Remaining potential surplus' : 'Shortfall'} value={formatKw(Math.abs(model.remainingKw))} tag={<Tag kind="derived"/>} note="Potential surplus − IT load" tone={model.remainingKw < 0 ? 'warn' : undefined}/>
      <Kpi label="Fibre connectivity" value={`${model.fibreKm} km to fibre`} tag={plainTag} note={`Infrastructure score ${model.infrastructureScore.toFixed(0)}/100 (engine)`}/>
      <ImpactKpi model={model}/>
    </dl>

    <CapacityBar model={model}/>

    <div className="sim-hour">
      <h4>At {hourLabel(model.hour)} <Tag kind="engine"/></h4>
      <p>Hourly profile: <b>{formatKw(model.hourlyKw)}</b> modelled generation. {model.hourCovered ? 'Covers' : 'Does not cover'} community demand plus the IT load this hour.</p>
      <p className="note">Hours covered at this load (Decision Agent): {hourRangeLabel(model.coveredHours)}. A workload-shifting hint, not a power commitment.</p>
    </div>

    <section className="sim-illustrative" aria-labelledby="sim-illustrative-heading">
      <h4 id="sim-illustrative-heading">Simulated in the scene only <Tag kind="simulated"/></h4>
      <ul>
        <li><b>Battery: {model.illustrative.battery}.</b> GridSight holds no storage data. The scene charges when the hour has spare modelled generation and discharges when it doesn’t cover demand; capacity is unknown.</li>
        <li><b>{model.illustrative.modules} of 5 compute pods shown.</b> Scales with the requested load; not a sizing estimate.</li>
        <li><b>Landscape and settlement.</b> {site.elevation_m < 1000 ? 'Arid' : 'Highland'} palette from elevation ({site.elevation_m.toLocaleString('en-GB')} m); settlement size from density ({site.population_density_km2.toLocaleString('en-GB')} people/km²).</li>
        <li><b>Flows.</b> Bead density follows the dataset kW; speeds, routes, distances and building sizes are illustrative.</li>
      </ul>
    </section>
    <p className="note sim-disclaimer">Conceptual simulation — not a verified digital twin or power-flow model. Feasibility comes from GridSight’s deterministic engine; power availability, land, permits and interconnection need independent verification.</p>
  </div>
}
