import './simulation.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LocateFixed, MapPinned, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react'
import { sites as datasetSites } from '../data/sites'
import type { DashboardSettings } from '../lib/dashboard'
import EnergyInfrastructureScene, { type SceneHandle } from './EnergyInfrastructureScene'
import SimulationControls from './SimulationControls'
import SimulationLegend from './SimulationLegend'
import SimulationMetrics from './SimulationMetrics'
import CommunityImpact, { selectionHotspot, type ImpactSelection } from './impact/CommunityImpact'
import { HOTSPOTS, type HotspotId } from './impact/benefits'
import { SOURCE_LABELS, buildSimulation, formatKw, hourLabel, type LayerToggles, type SimulationModel, type SourceToggles } from './model'
import { daylight } from './palette'
import { DASHBOARD_HREF, SIMULATION_HREF } from './route'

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

  const model = useMemo(() => buildSimulation({ siteId, itLoadKw, hour, sources, settings }), [siteId, itLoadKw, hour, sources, settings])
  const activeHotspot = selectionHotspot(impactSelection)
  const sceneState = useMemo(() => ({ model, sources, layers, reducedMotion, impact:{ visible:layers.impact, active:activeHotspot } }), [model, sources, layers, reducedMotion, activeHotspot])
  // Centres a hotspot in the part of the scene the Community Impact panel leaves visible (beside it, or above the phone sheet).
  const focusHotspot = useCallback((id:HotspotId) => {
    const box = stage.current, phone = window.matchMedia('(max-width: 700px)').matches
    scene.current?.focusOn(id, !box ? undefined : phone ? { x:0, y:box.clientHeight * .22 } : { x:Math.min(348, box.clientWidth - 20) / 2 + 6, y:0 })
  }, [])
  // Clicking a pin or building opens its explanation (switching the Community Impact view on if it was off) and brings it into view.
  const openHotspot = useCallback((id:HotspotId) => { setLayers(current => current.impact ? current : { ...current, impact:true }); setImpactSelection({ kind:'hotspot', id }); setImpactCollapsed(false); focusHotspot(id) }, [focusHotspot])
  const description = describeScene(model, sources, layers)
  const failing = model.result.feasibility.checks.filter(check => !check.passes).map(check => check.label.toLowerCase())
  const announcement = `${model.site.name.split(' ')[0]} at ${formatKw(itLoadKw)}: ${model.result.feasible ? 'passes all hard gates' : `fails the ${failing.join(' and ')} gate${failing.length === 1 ? '' : 's'}`}. ${model.remainingKw >= 0 ? `${formatKw(model.remainingKw)} potential surplus remaining.` : `${formatKw(-model.remainingKw)} shortfall.`}`

  useEffect(() => {
    const previous = document.title
    document.title = '3D Simulation · GridSight AI'
    heading.current?.focus({ preventScroll:true })
    return () => { document.title = previous }
  }, [])

  const reset = () => {
    setSiteId(seed.siteId); setItLoadKw(seed.itLoadKw); setHour(12); setSources(ALL_SOURCES); setLayers(ALL_LAYERS); setImpactSelection(null); setImpactCollapsed(true)
    scene.current?.resetView()
  }

  return <div className="sim-page">
    <header>
      <div className="brand"><MapPinned/><div><h1>GridSight <em>AI</em></h1><p>Distributed Clean-Energy AI Inference Matchmaker — Kenya</p></div></div>
      <nav className="sim-nav" aria-label="Pages"><a href={DASHBOARD_HREF}>Dashboard</a><a href={SIMULATION_HREF} className="active" aria-current="page">3D Simulation</a></nav>
      <span className="live"><i/> Conceptual simulation</span>
    </header>
    <main className="sim-layout">
      <aside className="sim-panel sim-panel-controls" aria-label="Simulation controls">
        <SimulationControls headingRef={heading} sites={datasetSites} model={model}
          siteId={siteId} onSite={setSiteId} itLoadKw={itLoadKw} onLoad={setItLoadKw} hour={hour} onHour={setHour}
          sources={sources} onSources={setSources} layers={layers} onLayers={setLayers} onReset={reset}/>
      </aside>
      <section ref={stage} className={'sim-stage' + (daylight(hour) < .35 ? ' is-night' : '') + (layers.impact ? ' has-impact' : '')} aria-label="3D scene">
        <EnergyInfrastructureScene ref={scene} state={sceneState} description={description} onHotspot={openHotspot}/>
        <div className="sim-stage-top">
          <div className="sim-chip"><b>{model.site.name}</b><span className={model.result.feasible ? 'pass' : 'fail'}>{model.result.feasible ? 'Passes screen' : 'Fails a gate'} at {formatKw(itLoadKw)}</span></div>
          <div className="sim-camera" role="toolbar" aria-label="Camera">
            <button type="button" onClick={() => scene.current?.zoomBy(1.25)} aria-label="Zoom in" title="Zoom in"><ZoomIn size={16} aria-hidden="true"/></button>
            <button type="button" onClick={() => scene.current?.zoomBy(.8)} aria-label="Zoom out" title="Zoom out"><ZoomOut size={16} aria-hidden="true"/></button>
            <button type="button" onClick={() => scene.current?.rotateBy(Math.PI / 8)} aria-label="Rotate left" title="Rotate left"><RotateCcw size={16} aria-hidden="true"/></button>
            <button type="button" onClick={() => scene.current?.rotateBy(-Math.PI / 8)} aria-label="Rotate right" title="Rotate right"><RotateCw size={16} aria-hidden="true"/></button>
            <button type="button" onClick={() => scene.current?.resetView()} aria-label="Reset camera" title="Reset camera"><LocateFixed size={16} aria-hidden="true"/></button>
          </div>
        </div>
        <SimulationLegend/>
        {layers.impact && <CommunityImpact model={model} selection={impactSelection} onSelect={setImpactSelection} onShowIn3D={focusHotspot} collapsed={impactCollapsed} onCollapsedChange={setImpactCollapsed}/>}
      </section>
      {/* Focusable so keyboard users can scroll the figures when the panel overflows (it has no controls of its own). */}
      <aside className="sim-panel sim-panel-metrics" aria-label="Live site figures" tabIndex={0}>
        <SimulationMetrics model={model} settings={settings}/>
      </aside>
      <p className="sim-sr-only" role="status" aria-live="polite">{announcement}</p>
    </main>
  </div>
}
