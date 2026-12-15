import 'leaflet/dist/leaflet.css'
import './styles.css'
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import L from 'leaflet'
import { Activity, Box, MapPinned, SlidersHorizontal } from 'lucide-react'
import SiteDetailDrawer from './components/SiteDetailDrawer'
import ChatAssistant, { type ChatAssistantHandle } from './chat/ChatAssistant'
import type { DashboardController } from './chat/actions'
import type { DashboardSnapshot } from './chat/types'
import { sites } from './data/sites'
import { facilityDemand, PUE, rankSites, SCORE_FACTORS } from './lib/scoring'
import { DEFAULT_SELECTED_SITE, DEFAULT_SETTINGS, DENSITY_CAP_CONTROL, FACTOR_LABELS, MARKER_STYLES, MODE_LABELS, MODE_LENS_LABELS, TARGET_LOAD_CONTROL, WEIGHT_CONTROL, markerStatus } from './lib/dashboard'
import type { Mode, Weights } from './types/site'
import { SIMULATION_HREF, useRoute } from './simulation/route'

// The 3D simulation (three.js) is a separate chunk, fetched only when its route is opened.
const SimulationPage=lazy(()=>import('./simulation/SimulationPage'))

const initial:Weights=DEFAULT_SETTINGS.weights
const icon=(colour:string)=>L.divIcon({className:'site-dot',html:`<span style="background:${colour}"></span>`,iconSize:[18,18]})
function App(){
  const [target,setTarget]=useState(DEFAULT_SETTINGS.targetLoadKw); const [maxPopDensity,setMaxPopDensity]=useState(DEFAULT_SETTINGS.maxPopDensity); const [weights,setWeights]=useState(initial); const [selected,setSelected]=useState(DEFAULT_SELECTED_SITE); const [mode,setMode]=useState<Mode>(DEFAULT_SETTINGS.mode)
  const demand=facilityDemand(target)
  const ranked=useMemo(()=>rankSites(sites,target,weights,mode,maxPopDensity),[target,weights,mode,maxPopDensity])
  const selectedResult=ranked.find(result=>result.site.id===selected)??ranked[0]
  const runnerUpSite=ranked[1]
  useEffect(()=>{ if (!ranked.some(result=>result.site.id===selected)) setSelected(ranked[0]?.site.id ?? '') },[ranked,selected])
  const update=(key:keyof Weights,value:number)=>setWeights(current=>({...current,[key]:value}))
  // Assistant integration: it reads the same ranked results the dashboard renders and changes state only via these setters.
  const chatRef=useRef<ChatAssistantHandle>(null)
  const chatSnapshot=useMemo<DashboardSnapshot>(()=>({settings:{mode,targetLoadKw:target,maxPopDensity,weights},sites,ranked,selectedSiteId:selectedResult?.site.id ?? '',runnerUpSiteId:runnerUpSite?.site.id}),[mode,target,maxPopDensity,weights,ranked,selectedResult,runnerUpSite])
  const chatController=useMemo<DashboardController>(()=>({selectSite:setSelected,setMode,setTargetLoad:setTarget,setMaxPopDensity,setWeights}),[])
  // 3D simulation route: opened with the current settings and site; dashboard state is kept while it is open.
  const route=useRoute()
  const simLinkRef=useRef<HTMLAnchorElement>(null)
  const lastRoute=useRef(route)
  useEffect(()=>{ if (lastRoute.current!==route) { window.scrollTo(0,0); if (route==='dashboard') simLinkRef.current?.focus() } lastRoute.current=route },[route])
  if (route==='simulation') return <Suspense fallback={<div className="sim-loading" role="status">Loading 3D simulation…</div>}><SimulationPage settings={{mode,targetLoadKw:target,maxPopDensity,weights}} initialSiteId={selectedResult?.site.id ?? DEFAULT_SELECTED_SITE}/></Suspense>
  return <main><header><div className="brand"><MapPinned/><div><h1>GridSight <em>AI</em></h1><p>Distributed Clean-Energy AI Inference Matchmaker — Kenya</p></div></div><nav><button className={mode==='surplus'?'active':''} onClick={()=>setMode('surplus')}>{MODE_LABELS.surplus}</button><button className={mode==='investment'?'active':''} onClick={()=>setMode('investment')}>{MODE_LABELS.investment}</button></nav><div className="header-actions"><a ref={simLinkRef} className="sim-link" href={SIMULATION_HREF} aria-label="3D Simulation"><Box size={15} aria-hidden="true"/> 3D<span className="sim-link-more"> Simulation</span></a><span className="live"><i/> Prototype data confidence</span></div></header><section className="dashboard"><aside className="controls" id="site-controls"><h2><SlidersHorizontal size={17}/> Site analysis</h2><label>Target AI compute load <strong>{target.toLocaleString()} kW</strong><input aria-label="Target compute load" type="range" min={TARGET_LOAD_CONTROL.min} max={TARGET_LOAD_CONTROL.max} step={TARGET_LOAD_CONTROL.step} value={target} onChange={event=>setTarget(+event.target.value)}/></label><div className="demand">Facility demand <b>{demand.toLocaleString()} kW</b><small>IT load × PUE {PUE}; power gate uses selected IT load</small></div><label>Max Population Density (people/km²) <strong>{maxPopDensity.toLocaleString()} people/km²</strong><input aria-label="Max Population Density (people/km²)" type="range" min={DENSITY_CAP_CONTROL.min} max={DENSITY_CAP_CONTROL.max} step={DENSITY_CAP_CONTROL.step} value={maxPopDensity} onChange={event=>setMaxPopDensity(+event.target.value)}/><small>Land-buffer screening constraint</small></label><h3 id="scoring-weights">Scoring weights <small>auto-normalised</small></h3>{SCORE_FACTORS.map(key=>[key,FACTOR_LABELS[key]] as const).map(([key,label])=><label className="weight" key={key}>{label}<b>{weights[key]}%</b><input aria-label={label} type="range" min={WEIGHT_CONTROL.min} max={WEIGHT_CONTROL.max} value={weights[key]} onChange={event=>update(key,+event.target.value)}/></label>)}<h3>Candidates <small>{MODE_LENS_LABELS[mode]} lens</small></h3><div className="cards" id="candidate-sites">{ranked.map(result=><button className={'card '+(result.site.id===selectedResult.site.id?'selected':'')} onClick={()=>setSelected(result.site.id)} key={result.site.id}><div><b>{result.site.name}</b><small>{result.site.county} · {result.site.population_density_km2.toLocaleString()} people/km²</small></div><strong>{result.score}</strong><span className={result.feasible?'pass':'fail'}>{result.feasible?'Screened pass':`${result.feasibility.reasons.length} gate issue${result.feasibility.reasons.length===1?'':'s'}`}</span></button>)}</div></aside><section className="map" id="site-map"><div className="map-title"><span><Activity size={16}/> Kenya opportunity map</span><small>OpenTopoMap · click a site</small></div><MapContainer center={[-.5,37.5]} zoom={6} scrollWheelZoom className="leaflet"><TileLayer attribution="&copy; OpenStreetMap contributors, &copy; OpenTopoMap" url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"/>{ranked.map(result=><Marker key={result.site.id} position={[result.site.lat,result.site.lng]} icon={icon(MARKER_STYLES[markerStatus(result)].colour)} eventHandlers={{click:()=>setSelected(result.site.id)}}><Popup><b>{result.site.name}</b><br/>{result.score}/100 · {result.feasible?'passes screen':result.feasibility.reasons.join(' ')}</Popup></Marker>)}</MapContainer><div className="legend"><span><i className="green"/> {MARKER_STYLES.pass.label}</span><span><i className="amber"/> {MARKER_STYLES.tradeoff.label}</span><span><i className="red"/> {MARKER_STYLES.fail.label}</span></div></section><SiteDetailDrawer selectedResult={selectedResult} runnerUpSite={runnerUpSite} rankedSites={ranked} targetLoadKw={target} maxPopDensity={maxPopDensity} weights={weights} onAskAssistant={()=>chatRef.current?.ask(`Explain ${selectedResult.site.name} in plain language`)}/></section><footer>Screening tool only — power availability, land, permits and interconnection require independent verification. Confidence labels: Confirmed, Modelled, Pending verification, Illustrative.</footer><ChatAssistant ref={chatRef} snapshot={chatSnapshot} controller={chatController}/></main>
}
export default App
