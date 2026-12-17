import './simulation.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Clapperboard, LocateFixed, MapPinned, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react'
import { sites as datasetSites } from '../data/sites'
import type { DashboardSettings } from '../lib/dashboard'
import EnergyInfrastructureScene, { webglAvailable, type SceneHandle } from './EnergyInfrastructureScene'
import SimulationControls from './SimulationControls'
import SimulationLegend from './SimulationLegend'
import SimulationMetrics from './SimulationMetrics'
import CommunityImpact, { selectionHotspot, type ImpactSelection } from './impact/CommunityImpact'
import { HOTSPOTS, type HotspotId } from './impact/benefits'
import { SOURCE_LABELS, buildSimulation, formatKw, hourLabel, type LayerToggles, type SimulationModel, type SourceToggles } from './model'
import { daylight } from './palette'
import { DASHBOARD_HREF, SIMULATION_HREF } from './route'
import StoryOverlay from './story/StoryOverlay'
import { createStoryClock } from './story/clock'
import { buildStory } from './story/script'
import AudioControls from './audio/AudioControls'
import StoryCaptions from './audio/StoryCaptions'
import { useAudioPrefs, useStoryAudio } from './audio/useStoryAudio'
import { fitPlanToVoice, storyTimeline } from './audio/voiceover'
import ExportDialog, { ExportButton } from './export/ExportDialog'
import { END_SECONDS, TITLE_SECONDS, useVideoExport, type ExportLive } from './export/useVideoExport'

const ALL_SOURCES:SourceToggles = { solar:true, hydro:true, geothermal:true }
const ALL_LAYERS:LayerToggles = { battery:true, community:true, labels:true, impact:true }

function usePrefersReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches)
  useEffect(() => { const media = window.matchMedia(query); const onChange = () => setReduced(media.matches); media.addEventListener('change', onChange); return () => media.removeEventListener('change', onChange) }, [])
  return reduced
}

function describeScene(model:SimulationModel, sources:SourceToggles, layers:LayerToggles):string {
  const short = model.site.name.split(' ')[0]
  const shown = (['solar', 'hydro', 'geothermal'] as const).filter(kind => sources[kind] && (kind !== 'geothermal' || model.source === 'geothermal'))
  const parts = [
    `Showing ${model.site.name} at ${hourLabel(model.hour)}.`,
    shown.length ? `Generation shown: ${shown.map(kind => `${SOURCE_LABELS[kind].toLowerCase()}${kind === model.source ? ` (${short}’s modelled profile)` : ' (illustrative)'}`).join(', ')}.` : 'All generation is switched off in the scene.',
    layers.community ? `Community demand of ${formatKw(model.communityKw)} is served first.` : 'Community buildings are hidden.',
    `Potential surplus ${formatKw(model.surplusKw)}; ${model.remainingKw >= 0 ? `the requested ${formatKw(model.itLoadKw)} reaches the data centre` : `the requested ${formatKw(model.itLoadKw)} exceeds it by ${formatKw(-model.remainingKw)}`}.`,
    layers.battery ? `Battery (illustrative): ${model.illustrative.battery}.` : '',
    layers.impact ? `Community Impact pins mark ${Object.keys(HOTSPOTS).length} places to explore; benefits are potential or illustrative, with no direct benefits on record.` : '',
    `Fibre: ${model.fibreKm} km to the nearest fibre.`
  ]
  return parts.filter(Boolean).join(' ')
}

interface Props { settings:DashboardSettings; initialSiteId:string }
/** "See GridSight in Action" playback state; `restart` changes whenever a scene is (re)started. */
interface StoryPlayback { index:number; playing:boolean; restart:number; compare:boolean }

/** The 3D simulation route. Seeded from the dashboard's current settings; never writes back to them. */
export default function SimulationPage({ settings, initialSiteId }:Props) {
  const seed = useRef({ siteId:initialSiteId, itLoadKw:settings.targetLoadKw }).current
  const [siteId, setSiteId] = useState(seed.siteId)
  const [itLoadKw, setItLoadKw] = useState(seed.itLoadKw)
  const [hour, setHour] = useState(12)
  const [sources, setSources] = useState(ALL_SOURCES)
  const [layers, setLayers] = useState(ALL_LAYERS)
  const [impactSelection, setImpactSelection] = useState<ImpactSelection | null>(null)
  // The panel starts minimised (pins and a pill stay visible) so it never hides the scene until asked for.
  const [impactCollapsed, setImpactCollapsed] = useState(true)
  const stage = useRef<HTMLElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  const scene = useRef<SceneHandle>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // "See GridSight in Action" walkthrough (null = free exploration).
  const [story, setStory] = useState<StoryPlayback | null>(null)
  const storyCta = useRef<HTMLButtonElement>(null)
  const restarts = useRef(0), wasStory = useRef(false)
  const clock = useRef(createStoryClock()).current
  const canStory = useMemo(webglAvailable, [])

  const model = useMemo(() => buildSimulation({ siteId, itLoadKw, hour, sources, settings }), [siteId, itLoadKw, hour, sources, settings])
  const storyOn = story !== null
  // Narration, music and captions (./audio) and "Download 3D Presentation" (./export) drive this same walkthrough.
  const exportLive = useRef<ExportLive>(null!)
  const video = useVideoExport(exportLive)
  const exporting = video.active
  const { prefs:audioPrefs, setPrefs:setAudioPrefs, voiceTiming } = useAudioPrefs()
  const storyPlan = useMemo(() => storyOn ? buildStory(model, settings, sources) : null, [storyOn, model, settings, sources])
  // While the voice can be heard (or is being recorded), a beat stretches if its spoken line needs longer; otherwise the
  // walkthrough keeps its own pacing.
  const paceToVoice = exporting ? exporting.narration : voiceTiming
  const plan = useMemo(() => storyPlan && paceToVoice ? fitPlanToVoice(storyPlan, model) : storyPlan, [storyPlan, paceToVoice, model])
  const audioOverride = useMemo(() => exporting && { narration:exporting.narration, music:exporting.music, effects:exporting.effects }, [exporting])
  const audio = useStoryAudio({ prefs:audioPrefs, plan, model, story, clock, override:audioOverride, recording:Boolean(exporting) })
  // The exported video always shows camera movement and animation; the page itself still honours reduced motion.
  const motionReduced = reducedMotion && !exporting
  const activeHotspot = selectionHotspot(impactSelection)
  const sceneState = useMemo(() => ({ model, sources, layers, reducedMotion:motionReduced, impact:{ visible:layers.impact, active:activeHotspot }, story:story && plan ? { plan, ...story } : null }), [model, sources, layers, motionReduced, activeHotspot, story, plan])
  // Centres a hotspot in the part of the scene the Community Impact panel leaves visible (beside it, or above the phone sheet).
  const focusHotspot = useCallback((id:HotspotId) => {
    const box = stage.current, phone = window.matchMedia('(max-width: 700px)').matches
    scene.current?.focusOn(id, !box ? undefined : phone ? { x:0, y:box.clientHeight * .22 } : { x:Math.min(348, box.clientWidth - 20) / 2 + 6, y:0 })
  }, [])
  // Clicking a pin or building opens its explanation (switching the Community Impact view on if it was off) and brings it into view.
  const openHotspot = useCallback((id:HotspotId) => { setLayers(current => current.impact ? current : { ...current, impact:true }); setImpactSelection({ kind:'hotspot', id }); setImpactCollapsed(false); focusHotspot(id) }, [focusHotspot])
  const storyScene = story && plan ? plan.scenes[story.index] : null
  const description = storyScene ? `See GridSight in Action, scene ${story!.index + 1} of ${plan!.scenes.length}: ${storyScene.title}. ${storyScene.beats.map(b => b.caption).join('. ')}.` : describeScene(model, sources, layers)
  const failing = model.result.feasibility.checks.filter(check => !check.passes).map(check => check.label.toLowerCase())
  const announcement = `${model.site.name.split(' ')[0]} at ${formatKw(itLoadKw)}: ${model.result.feasible ? 'passes all hard gates' : `fails the ${failing.join(' and ')} gate${failing.length === 1 ? '' : 's'}`}. ${model.remainingKw >= 0 ? `${formatKw(model.remainingKw)} potential surplus remaining.` : `${formatKw(-model.remainingKw)} shortfall.`}`

  useEffect(() => {
    const previous = document.title
    document.title = '3D Simulation · GridSight AI'
    heading.current?.focus({ preventScroll:true })
    return () => { document.title = previous }
  }, [])

  // Walkthrough controls. The scene reports its clock; React owns which scene plays and whether it is playing.
  const play = (index:number, playing = true) => { restarts.current++; clock.set({ index, t:0 }); setStory({ index, playing, restart:restarts.current, compare:false }) }
  // The click that opens the walkthrough also unlocks sound (browsers only allow audio after a user gesture).
  const startStory = () => { audio.unlock(); setHour(12); play(0) }
  const lastScene = (plan?.scenes.length ?? 7) - 1
  const onStoryTick = useCallback((index:number, t:number) => clock.set({ index, t }), [clock])
  const onStoryEnd = useCallback((index:number) => setStory(current => {
    if (!current || current.index !== index) return current
    if (index >= 6) return { ...current, playing:false }
    restarts.current++
    return { ...current, index:index + 1, restart:restarts.current, compare:false }
  }), [])
  const storyActions = {
    onPlayPause:() => setStory(current => current && { ...current, playing:!current.playing }),
    onPrev:() => story && play(Math.max(0, story.index - 1), story.playing),
    onNext:() => story && play(Math.min(lastScene, story.index + 1), story.playing),
    onGoto:(index:number) => story && play(index, story.playing || story.index === lastScene),
    onReplay:() => play(0),
    onExit:() => setStory(null),
    onCompare:(compare:boolean) => setStory(current => current && { ...current, compare }),
    onTryLoad:(kw:number) => { setItLoadKw(kw); play(2) },
    onTrySite:(id:string) => { setSiteId(id); play(0) }
  }
  // The recording always starts the walkthrough at 12:00, so its captions file and length come from that model.
  const exportModel = useMemo(() => buildSimulation({ siteId, itLoadKw, hour:12, sources, settings }), [siteId, itLoadKw, sources, settings])
  const planFor = (narration:boolean) => { const base = buildStory(exportModel, settings, sources); return { plan:narration ? fitPlanToVoice(base, exportModel) : base, model:exportModel } }
  exportLive.current = {
    scene, engine:audio.engine, unlockAudio:audio.unlock, audioLookahead:audio.lookahead, plan, model, planFor, clock, story,
    startStory:() => { setHour(12); play(0, false) },
    setStoryPlaying:(playing:boolean) => setStory(current => current && current.playing !== playing ? { ...current, playing } : current),
    night:daylight(hour) < .35
  }
  // Length of the exported video for the current site and load (title card + walkthrough + end card).
  const estimateExport = (narration:boolean) => TITLE_SECONDS + storyTimeline(planFor(narration).plan).total + END_SECONDS
  // Leaving the walkthrough returns the camera home (after the scene has left story mode) and focus to its button.
  useEffect(() => {
    if (story) { wasStory.current = true; return }
    if (!wasStory.current) return
    wasStory.current = false
    scene.current?.resetView()
    storyCta.current?.focus({ preventScroll:true })
  }, [story])

  const reset = () => {
    setStory(null)
    setSiteId(seed.siteId); setItLoadKw(seed.itLoadKw); setHour(12); setSources(ALL_SOURCES); setLayers(ALL_LAYERS); setImpactSelection(null); setImpactCollapsed(true)
    scene.current?.resetView()
  }

  return <div className="sim-page">
    <header>
      <div className="brand"><MapPinned/><div><h1>GridSight <em>AI</em></h1><p>Distributed Clean-Energy AI Inference Matchmaker — Kenya</p></div></div>
      <nav className="sim-nav" aria-label="Pages"><a href={DASHBOARD_HREF}>Dashboard</a><a href={SIMULATION_HREF} className="active" aria-current="page">3D Simulation</a></nav>
      <div className="sim-page-actions">
        <ExportButton video={video} disabled={!canStory}/>
        <span className="live"><i/> Conceptual simulation</span>
      </div>
    </header>
    <main className="sim-layout">
      <aside className="sim-panel sim-panel-controls" aria-label="Simulation controls">
        <SimulationControls headingRef={heading} sites={datasetSites} model={model}
          siteId={siteId} onSite={setSiteId} itLoadKw={itLoadKw} onLoad={setItLoadKw} hour={hour} onHour={setHour}
          sources={sources} onSources={setSources} layers={layers} onLayers={setLayers} onReset={reset}/>
      </aside>
      <section ref={stage} className={'sim-stage' + (daylight(hour) < .35 ? ' is-night' : '') + (layers.impact && !story ? ' has-impact' : '') + (story ? ' is-story' : '') + (exporting ? ' is-recording' : '')} aria-label="3D scene">
        <EnergyInfrastructureScene ref={scene} state={sceneState} description={description} onHotspot={openHotspot} onStoryTick={onStoryTick} onStoryEnd={onStoryEnd}/>
        <div className="sim-stage-top">
          <div className="sim-stage-left">
            <div className="sim-chip"><b>{model.site.name}</b><span className={model.result.feasible ? 'pass' : 'fail'}>{model.result.feasible ? 'Passes screen' : 'Fails a gate'} at {formatKw(itLoadKw)}</span></div>
            {canStory && !story && <button ref={storyCta} type="button" className="sim-story-cta" onClick={startStory}><Clapperboard size={15} aria-hidden="true"/> See GridSight in Action</button>}
            {story && storyScene && <AudioControls prefs={audioPrefs} status={audio.status} sceneTitle={storyScene.title} onPrefs={setAudioPrefs} onUnlock={audio.unlock} onReplayScene={() => play(story.index, true)}/>}
          </div>
          <div className="sim-camera" role="toolbar" aria-label="Camera">
            <button type="button" onClick={() => scene.current?.zoomBy(1.25)} aria-label="Zoom in" title="Zoom in"><ZoomIn size={16} aria-hidden="true"/></button>
            <button type="button" onClick={() => scene.current?.zoomBy(.8)} aria-label="Zoom out" title="Zoom out"><ZoomOut size={16} aria-hidden="true"/></button>
            <button type="button" onClick={() => scene.current?.rotateBy(Math.PI / 8)} aria-label="Rotate left" title="Rotate left"><RotateCcw size={16} aria-hidden="true"/></button>
            <button type="button" onClick={() => scene.current?.rotateBy(-Math.PI / 8)} aria-label="Rotate right" title="Rotate right"><RotateCw size={16} aria-hidden="true"/></button>
            <button type="button" onClick={() => scene.current?.resetView()} aria-label="Reset camera" title="Reset camera"><LocateFixed size={16} aria-hidden="true"/></button>
          </div>
        </div>
        <SimulationLegend/>
        {story && plan && <StoryOverlay plan={plan} index={story.index} playing={story.playing} compare={story.compare} reducedMotion={reducedMotion} clock={clock}
          sites={datasetSites} siteId={siteId} itLoadKw={itLoadKw} onSite={setSiteId} onLoad={setItLoadKw} {...storyActions}/>}
        {story && plan && audioPrefs.captions && !exporting && <StoryCaptions plan={plan} model={model} clock={clock} index={story.index}/>}
        {layers.impact && !story && <CommunityImpact model={model} selection={impactSelection} onSelect={setImpactSelection} onShowIn3D={focusHotspot} collapsed={impactCollapsed} onCollapsedChange={setImpactCollapsed}/>}
      </section>
      {/* Focusable so keyboard users can scroll the figures when the panel overflows (it has no controls of its own). */}
      <aside className="sim-panel sim-panel-metrics" aria-label="Live site figures" tabIndex={0}>
        <SimulationMetrics model={model} settings={settings}/>
      </aside>
      <p className="sim-sr-only" role="status" aria-live="polite">{announcement}</p>
    </main>
    <ExportDialog video={video} siteName={model.site.name} itLoadKw={itLoadKw} passes={model.result.feasible} estimate={estimateExport}
      defaults={{ narration:audioPrefs.narration, music:audioPrefs.music, effects:audioPrefs.effects, captions:true }}/>
  </div>
}
