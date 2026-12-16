// "See GridSight in Action" overlay: caption card, scene progress and playback controls over the 3D stage.
// The scene itself does the showing; this card keeps text short (one caption, one narration line, a few tagged facts).
import './story.css'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Check, Info, Pause, Play, RotateCcw, SkipBack, SkipForward, Subtitles, X } from 'lucide-react'
import { TARGET_LOAD_CONTROL } from '../../lib/dashboard'
import type { Site } from '../../types/site'
import { formatKw } from '../model'
import type { StoryClock } from './clock'
import { beatAt, type FactTag, type StoryFact, type StoryPlan } from './script'

const TAG_TEXT:Record<Exclude<FactTag, 'dataset'>, string> = { engine:'Engine', input:'Your input', derived:'Derived', scenario:'Scenario', illustrative:'Illustrative', potential:'Potential' }
const TAG_CLASS:Record<FactTag, string> = { dataset:'dataset', engine:'engine', input:'input', derived:'derived', scenario:'scenario', illustrative:'simulated', potential:'potential' }

function StoryTag({ tag, confidence }:{ tag:FactTag; confidence:string }) {
  const verified = tag === 'dataset' && confidence === 'Confirmed'
  return <span className={`sim-tag sim-tag-${verified ? 'verified' : TAG_CLASS[tag]}`}>{tag === 'dataset' ? (verified ? 'Verified' : `Dataset · ${confidence}`) : TAG_TEXT[tag]}</span>
}

function Fact({ fact, confidence }:{ fact:StoryFact; confidence:string }) {
  return <li className={fact.tone ? `is-${fact.tone}` : undefined}><span>{fact.label}</span><b>{fact.value}</b><StoryTag tag={fact.tag} confidence={confidence}/></li>
}

interface Props {
  plan:StoryPlan; index:number; playing:boolean; compare:boolean; reducedMotion:boolean; clock:StoryClock
  sites:Site[]; siteId:string; itLoadKw:number
  onPlayPause():void; onPrev():void; onNext():void; onGoto(index:number):void; onReplay():void; onExit():void
  onCompare(value:boolean):void; onSite(id:string):void; onLoad(kw:number):void
  onTryLoad(kw:number):void; onTrySite(id:string):void
}

export default function StoryOverlay(props:Props) {
  const { plan, index, playing } = props
  const time = useSyncExternalStore(props.clock.subscribe, props.clock.get)
  const scene = plan.scenes[index]
  const t = time.index === index ? time.t : 0
  const beat = beatAt(scene, t)
  const last = index === plan.scenes.length - 1
  const finished = last && !playing && t >= scene.duration - .05
  const [narration, setNarration] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 701px)').matches)
  const [announcement, setAnnouncement] = useState('')
  // Keyboard and screen-reader users land on the playback control when the walkthrough opens.
  const playButton = useRef<HTMLButtonElement>(null)
  useEffect(() => { playButton.current?.focus({ preventScroll:true }) }, [])
  // Scene details scroll on their own (the controls stay pinned); each beat starts at the top.
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => { setAnnouncement(`Scene ${index + 1} of ${plan.scenes.length}, ${scene.title}: ${beat.caption}.`) }, [index, plan.scenes.length, scene.title, beat.caption])

  const reached = (at:number) => t >= at
  const isSummary = beat.id === 'summary'
  const showLoad = (plan.verdict === 'viable' && scene.id === 'operate') || scene.id === 'picture' || (scene.id === 'analysis' && (beat.id === 'power-gate' || beat.id === 'compute' || beat.id === 'verdict'))
  const showAlternatives = plan.verdict === 'blocked' && (beat.id === 'change' || beat.id === 'condition' || scene.id === 'picture')
  const progress = Math.min(1, t / scene.duration)
  useEffect(() => { body.current?.scrollTo?.({ top:0 }) }, [index, beat.id])

  return <section className={'sim-story' + (isSummary ? ' is-summary' : '')} aria-label="See GridSight in Action walkthrough" data-scene={scene.id} data-beat={beat.id} data-verdict={plan.verdict}>
    <div className="sim-story-body" ref={body} tabIndex={0} role="region" aria-label="Scene details">
      <div className="sim-story-head">
        <span className="sim-story-kicker">Scene {index + 1} of {plan.scenes.length} · <b>{scene.title}</b></span>
        {scene.notice && <span className="sim-story-notice">{scene.notice}</span>}
      </div>
      <p className="sim-story-caption">{beat.caption}</p>
      {narration && <p className="sim-story-narration">{beat.narration}</p>}

      {scene.id === 'analysis' && <ol className="sim-story-steps" aria-label="GridSight checks">
        {plan.steps.map((step, k) => {
          const at = scene.beats.find(b => b.id === step.id)?.at ?? 0, state = reached(at) ? step.status : 'pending'
          return <li key={step.id} data-state={state} aria-current={beat.id === step.id ? 'step' : undefined}>
            <i aria-hidden="true">{state === 'pass' ? <Check size={11}/> : state === 'fail' ? <X size={11}/> : state === 'info' ? <Info size={11}/> : k + 1}</i>
            {step.label}<span className="sim-sr-only">{state === 'pending' ? ' (not yet checked)' : state === 'pass' ? ' (passes)' : state === 'fail' ? ' (fails)' : ' (information)'}</span>
          </li>
        })}
      </ol>}

      {beat.facts.length > 0 && <ul className={'sim-story-facts' + (isSummary ? ' is-grid' : '')}>{beat.facts.map(fact => <Fact key={fact.label} fact={fact} confidence={plan.confidence}/>)}</ul>}

      {(showLoad || showAlternatives || scene.id === 'picture') && <div className="sim-story-try">
        {scene.id === 'picture' && <label className="sim-story-field">Site
          <select aria-label="Walkthrough site" value={props.siteId} onChange={event => props.onSite(event.target.value)}>{props.sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}</select>
        </label>}
        {showLoad && <label className="sim-story-field">Compute demand <b>{formatKw(props.itLoadKw)}</b>
          <input type="range" aria-label="Walkthrough compute demand (kW)" min={TARGET_LOAD_CONTROL.min} max={TARGET_LOAD_CONTROL.max} step={TARGET_LOAD_CONTROL.step} value={props.itLoadKw} onChange={event => props.onLoad(+event.target.value)}/>
        </label>}
        {showAlternatives && plan.maxPassingLoadKw !== null && <button type="button" className="sim-button" onClick={() => props.onTryLoad(plan.maxPassingLoadKw!)}>Replay at {formatKw(plan.maxPassingLoadKw)}</button>}
        {showAlternatives && plan.suggestion && <button type="button" className="sim-button" onClick={() => props.onTrySite(plan.suggestion!.siteId)}>Replay with {plan.suggestion.name.split(' ')[0]}</button>}
        {scene.id === 'picture' && plan.verdict === 'viable' && <button type="button" className="sim-button sim-story-compare" aria-pressed={props.compare} onClick={() => props.onCompare(!props.compare)}>{props.compare ? 'Show after' : 'Show before'}</button>}
      </div>}
    </div>

    <div className="sim-story-progress" aria-hidden="true"><span style={{ transform:`scaleX(${progress})` }}/></div>
    <div className="sim-story-bar" role="toolbar" aria-label="Walkthrough controls">
      <button type="button" onClick={props.onPrev} disabled={index === 0} aria-label="Previous scene" title="Previous scene"><SkipBack size={16} aria-hidden="true"/></button>
      <button ref={playButton} type="button" className="sim-story-play" onClick={finished ? props.onReplay : props.onPlayPause} aria-label={finished ? 'Replay walkthrough' : playing ? 'Pause walkthrough' : 'Play walkthrough'} title={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause size={16} aria-hidden="true"/> : <Play size={16} aria-hidden="true"/>}
      </button>
      <button type="button" onClick={props.onNext} disabled={last} aria-label="Next scene" title="Next scene"><SkipForward size={16} aria-hidden="true"/></button>
      <ol className="sim-story-dots">
        {plan.scenes.map((s, k) => <li key={s.id}><button type="button" onClick={() => props.onGoto(k)} aria-label={`Scene ${k + 1}: ${s.title}`} aria-current={k === index ? 'step' : undefined} data-done={k < index || undefined}/></li>)}
      </ol>
      <button type="button" onClick={props.onReplay} aria-label="Replay from the start" title="Replay from the start"><RotateCcw size={16} aria-hidden="true"/></button>
      <button type="button" onClick={() => setNarration(value => !value)} aria-pressed={narration} aria-label="Narration text" title="Narration text"><Subtitles size={16} aria-hidden="true"/></button>
      <button type="button" className="sim-story-exit" onClick={props.onExit}><X size={15} aria-hidden="true"/> Explore freely</button>
    </div>
    {props.reducedMotion && <p className="sim-story-motion">Reduced motion: scenes change in steps without camera moves or animation.</p>}
    <p className="sim-sr-only" role="status" aria-live="polite">{announcement}</p>
  </section>
}
