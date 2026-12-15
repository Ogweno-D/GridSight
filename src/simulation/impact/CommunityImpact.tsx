import './impact.css'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { AlertTriangle, Briefcase, Cable, ChevronLeft, Crosshair, GraduationCap, HeartPulse, House, Minus, Network, ShieldCheck, ShoppingBasket, Store, Users, Zap, type LucideIcon } from 'lucide-react'
import type { SimulationModel } from '../model'
import { BENEFITS, HOTSPOTS, ILLUSTRATIVE_SCENE, TIERS, benefitById, buildImpact, type BenefitId, type BenefitStatus, type HotspotId, type IconKey, type ImpactFact } from './benefits'

export type ImpactSelection = { kind:'benefit'; id:BenefitId } | { kind:'hotspot'; id:HotspotId }
/** The hotspot highlighted in 3D for a selection. */
export const selectionHotspot = (selection:ImpactSelection | null):HotspotId | null => !selection ? null : selection.kind === 'hotspot' ? selection.id : benefitById(selection.id).hotspot

const ICONS:Record<IconKey, LucideIcon> = { briefcase:Briefcase, store:Store, zap:Zap, network:Network, graduation:GraduationCap, basket:ShoppingBasket, house:House, clinic:HeartPulse, cable:Cable }
const SOURCE_TAG:Record<Exclude<ImpactFact['source'], 'dataset'>, [string, string]> = { engine:['Engine', 'engine'], derived:['Derived', 'derived'], input:['Your input', 'input'], simulated:['Simulated', 'simulated'] }

function Tier({ kind }:{ kind:'direct' | 'potential' | 'illustrative' | 'hold' }) {
  const text = kind === 'hold' ? 'On hold' : TIERS[kind].label
  return <span className={`sim-tier sim-tier-${kind}`} title={kind === 'hold' ? 'Depends on the site passing GridSight’s screen' : TIERS[kind].meaning}>{text}</span>
}
const statusTier = (status:BenefitStatus) => status.state === 'potential' ? 'potential' : 'hold'

function Facts({ facts, confidence }:{ facts:ImpactFact[]; confidence:string }) {
  return <dl className="sim-impact-facts">{facts.map(fact => {
    const [text, cls] = fact.source === 'dataset' ? [`Dataset · ${confidence}`, confidence === 'Confirmed' ? 'verified' : 'dataset'] : SOURCE_TAG[fact.source]
    return <div key={fact.label}><dt>{fact.label}</dt><dd><b>{fact.value}</b> <span className={`sim-tag sim-tag-${cls}`}>{text}</span>{fact.note && <small>{fact.note}</small>}</dd></div>
  })}</dl>
}

function Section({ title, children, tone }:{ title:ReactNode; children:ReactNode; tone?:'limits' }) {
  return <section className={'sim-impact-section' + (tone ? ` sim-impact-${tone}` : '')}><h4>{title}</h4>{children}</section>
}

interface Props {
  model:SimulationModel
  selection:ImpactSelection | null
  onSelect(selection:ImpactSelection | null):void
  onShowIn3D(id:HotspotId):void
  collapsed:boolean
  onCollapsedChange(collapsed:boolean):void
}

/** "Community Impact" overview and detail panel, floating over the 3D scene. Content and status come from benefits.ts. */
export default function CommunityImpact({ model, selection, onSelect, onShowIn3D, collapsed, onCollapsedChange }:Props) {
  const impact = useMemo(() => buildImpact(model), [model])
  const short = model.site.name.split(' ')[0]
  const confidence = model.site.confidence
  const body = useRef<HTMLDivElement>(null)
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const moveFocus = useRef(false)
  const lastOpened = useRef<string | null>(null)
  const key = selection ? `${selection.kind}:${selection.id}` : null

  useEffect(() => {
    body.current?.scrollTo({ top:0 })
    if (!moveFocus.current) return
    moveFocus.current = false
    if (selection) detailHeading.current?.focus({ preventScroll:true })
    else if (lastOpened.current) body.current?.querySelector<HTMLButtonElement>(`[data-open="${lastOpened.current}"]`)?.focus({ preventScroll:true })
  }, [key, selection])

  const open = (next:ImpactSelection) => { moveFocus.current = true; lastOpened.current = `${next.kind}:${next.id}`; onSelect(next) }
  const back = () => { moveFocus.current = true; onSelect(null) }
  const counts = impact.counts
  const badge = impact.screenPasses ? `${counts.potential} potential` : 'On hold'

  if (collapsed) return <button type="button" className={'sim-impact-pill' + (impact.screenPasses ? '' : ' is-hold')} aria-expanded="false" onClick={() => onCollapsedChange(false)}>
    <Users size={15} aria-hidden="true"/> Community Impact <span>{badge}</span>
  </button>

  const live = selection ? `Community Impact: ${selection.kind === 'hotspot' ? HOTSPOTS[selection.id].title : benefitById(selection.id).title}` : ''
  let detail:ReactNode = null
  if (selection?.kind === 'benefit') {
    const benefit = benefitById(selection.id), status = impact.status[benefit.id], Icon = ICONS[benefit.icon]
    detail = <>
      <div className="sim-impact-title"><span className="sim-impact-badge"><Icon size={16} aria-hidden="true"/></span><div><small>{benefit.letter} · Potential benefit</small><h3 ref={detailHeading} tabIndex={-1}>{benefit.title}</h3></div></div>
      <p className="sim-impact-status"><Tier kind={statusTier(status)}/> {status.note}</p>
      <p className="sim-impact-lead">{benefit.summary}</p>
      <Section title="Opportunities could include"><ul>{benefit.points.map(point => <li key={point}>{point}</li>)}</ul></Section>
      <Section title={`For ${short}, GridSight holds`}><Facts facts={impact.facts[benefit.id]} confidence={confidence}/></Section>
      <Section title="What this does not promise" tone="limits"><ul>{benefit.limits.map(limit => <li key={limit}>{limit}</li>)}</ul></Section>
      <button type="button" className="sim-button sim-impact-show" onClick={() => onShowIn3D(benefit.hotspot)}><Crosshair size={14} aria-hidden="true"/> Show in 3D: {HOTSPOTS[benefit.hotspot].title.toLowerCase()}</button>
    </>
  } else if (selection?.kind === 'hotspot') {
    const hotspot = HOTSPOTS[selection.id], Icon = ICONS[hotspot.icon], linked = hotspot.benefit ? benefitById(hotspot.benefit) : null
    const status = linked ? impact.status[linked.id] : null
    detail = <>
      <div className="sim-impact-title"><span className="sim-impact-badge"><Icon size={16} aria-hidden="true"/></span><div><small>{linked ? `${linked.letter} · ${linked.title}` : 'Community needs come first'}</small><h3 ref={detailHeading} tabIndex={-1}>{hotspot.title}</h3></div></div>
      <p className="sim-impact-lead">{hotspot.explanation}</p>
      <Section title={<>Today, in GridSight’s data</>}><Facts facts={impact.hotspotFacts[hotspot.id]} confidence={confidence}/></Section>
      <Section title={<>Possible in future <Tier kind={status ? statusTier(status) : impact.screenPasses ? 'potential' : 'hold'}/></>}><p>{hotspot.future}</p>{status?.state === 'onHold' && <p className="sim-impact-hold">{status.note}</p>}</Section>
      <Section title="Not promised" tone="limits"><ul>{hotspot.limits.map(limit => <li key={limit}>{limit}</li>)}</ul></Section>
      <div className="sim-impact-actions">
        <button type="button" className="sim-button sim-impact-show" onClick={() => onShowIn3D(hotspot.id)}><Crosshair size={14} aria-hidden="true"/> Show in 3D</button>
        {linked && <button type="button" className="sim-link-button" data-open={`benefit:${linked.id}`} onClick={() => open({ kind:'benefit', id:linked.id })}>About {linked.title.toLowerCase()} →</button>}
      </div>
    </>
  }

  return <section className="sim-impact" aria-labelledby="sim-impact-heading">
    <header className="sim-impact-head">
      <div><h2 id="sim-impact-heading"><Users size={16} aria-hidden="true"/> Community Impact</h2><p>What hosting the site could mean around {short}</p></div>
      <button type="button" className="sim-icon-button" aria-label="Minimise Community Impact panel" title="Minimise" onClick={() => onCollapsedChange(true)}><Minus size={16} aria-hidden="true"/></button>
    </header>
    <div className="sim-impact-body" ref={body}>
      <ul className="sim-tier-key" aria-label="How benefits are labelled">
        <li><Tier kind="direct"/> {TIERS.direct.meaning}</li>
        <li><Tier kind="potential"/> {TIERS.potential.meaning}</li>
        <li><Tier kind="illustrative"/> {TIERS.illustrative.meaning}</li>
      </ul>
      {selection ? <>
        <button type="button" className="sim-link-button sim-impact-back" onClick={back}><ChevronLeft size={14} aria-hidden="true"/> All benefits</button>
        {detail}
      </> : <>
        <div className="sim-impact-first"><ShieldCheck size={16} aria-hidden="true"/><p><b>Community first.</b> {impact.communityFirst} A data centre never takes power from existing household or community demand.</p></div>
        <p className={'sim-impact-screen' + (impact.screenPasses ? '' : ' is-hold')}>{!impact.screenPasses && <AlertTriangle size={14} aria-hidden="true"/>}{impact.screenNote} <span className="sim-tag sim-tag-engine">Engine</span></p>
        <div className="sim-impact-direct"><h3><Tier kind="direct"/> Direct benefits: none on record</h3><p>GridSight holds no signed agreements or verified commitments for {short}, so nothing below is a confirmed benefit.</p></div>
        <h3 className="sim-impact-subhead">Potential benefits <span>{counts.potential} of {BENEFITS.length} {impact.screenPasses ? 'open' : 'open · rest on hold'}</span></h3>
        <ul className="sim-impact-tiles">{BENEFITS.map(benefit => {
          const Icon = ICONS[benefit.icon], status = impact.status[benefit.id]
          return <li key={benefit.id}><button type="button" data-open={`benefit:${benefit.id}`} onClick={() => open({ kind:'benefit', id:benefit.id })}>
            <span className="sim-impact-badge"><Icon size={15} aria-hidden="true"/></span>
            <span className="sim-impact-tile-text"><b>{benefit.letter} · {benefit.title}</b><small>{benefit.tagline}</small></span>
            <Tier kind={statusTier(status)}/>
          </button></li>
        })}</ul>
        <details className="sim-impact-illustrative"><summary><Tier kind="illustrative"/> In the scene</summary><ul>{ILLUSTRATIVE_SCENE.map(item => <li key={item}>{item}</li>)}</ul><p>Pins, people and vehicles show the kinds of activity described here. They are not forecasts.</p></details>
        <p className="sim-impact-tip">Tip: click a pin, or a building such as a home, the school or the data centre, to see what it could mean locally.</p>
      </>}
    </div>
    <p className="sim-sr-only" aria-live="polite">{live}</p>
  </section>
}
