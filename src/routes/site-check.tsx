import { useEffect, useMemo, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import L from 'leaflet'
import { Home, PanelRight, SlidersHorizontal, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import LogoMark from '../components/LogoMark'
import SiteDetailDrawer from '../components/SiteDetailDrawer'
import { sites } from '../data/sites'
import { facilityDemand, PUE, rankSites } from '../lib/scoring'
import type { Mode, SiteResult, Weights } from '../types/site'

const initial:Weights={renewable:25,neglect:30,jobs:15,infrastructure:15,topography:15}
const WEIGHT_LABELS:[keyof Weights,string][]=[['renewable','Renewable Surplus'],['neglect','Energy Neglect & Rationing'],['jobs','Local Jobs & Equity'],['infrastructure','Fibre & Grid'],['topography','Topography & Cooling']]

/** Pin styling: #1 passing site gets a pulsing ring with score callout; gate failures are coral. */
const pinIcon=(result:SiteResult, isTop:boolean)=>{
  if (isTop) return L.divIcon({className:'site-pin',html:`<div class="pin-top"><span class="pulse"></span><span class="dot" style="background:#15803D"></span><em>${result.score}</em></div>`,iconSize:[44,44],iconAnchor:[22,22]})
  const colour=!result.feasible?'#E11D48':result.score>70?'#10B981':'#D97706'
  return L.divIcon({className:'site-pin',html:`<span class="dot" style="background:${colour}"></span>`,iconSize:[18,18],iconAnchor:[9,9]})
}

export default function SiteCheck(){
  const navigate=useNavigate()
  const [leftOpen,setLeftOpen]=useState(true); const [rightOpen,setRightOpen]=useState(true)
  const [target,setTarget]=useState(300); const [maxPopDensity,setMaxPopDensity]=useState(3500); const [weights,setWeights]=useState(initial); const [selected,setSelected]=useState('gitugu'); const [mode,setMode]=useState<Mode>('surplus')
  const demand=facilityDemand(target)
  const ranked=useMemo(()=>rankSites(sites,target,weights,mode,maxPopDensity),[target,weights,mode,maxPopDensity])
  const selectedResult=ranked.find(result=>result.site.id===selected)??ranked[0]
  const runnerUpSite=ranked[1]
  useEffect(()=>{ if (!ranked.some(result=>result.site.id===selected)) setSelected(ranked[0]?.site.id ?? '') },[ranked,selected])
  const update=(key:keyof Weights,value:number)=>setWeights(current=>({...current,[key]:value}))
  const resetWeights=()=>setWeights(initial)
  const selectSite=(id:string)=>{ setSelected(id); setRightOpen(true) }

  return <main className="app">
    <header className="topbar">
      <div className="topbar-left">
        <Link to="/" className="brand"><LogoMark size={26}/><span className="wordmark">GridSight <em>AI</em></span></Link>
        <button className="text-btn" onClick={()=>navigate('/')}><Home size={14}/> Home</button>
      </div>
      <div className="segment">
        <button className={mode==='surplus'?'active':''} onClick={()=>setMode('surplus')}>Surplus Energy Sites</button>
        <button className={mode==='new_investment'?'active':''} onClick={()=>setMode('new_investment')}>New Investment Sites</button>
      </div>
      <div className="topbar-right">
        <span className="status-pill"><i/> Deterministic Spatial Engine • 0ms</span>
        <button className="text-btn" onClick={resetWeights}>Reset Weights</button>
      </div>
    </header>

    {!leftOpen&&<button className="float-btn float-left" onClick={()=>setLeftOpen(true)}><SlidersHorizontal size={16}/> Weights & Gates</button>}
    {!rightOpen&&<button className="float-btn float-right" onClick={()=>setRightOpen(true)}><PanelRight size={16}/> Site Intelligence</button>}

    {leftOpen&&<aside className="drawer drawer-left">
      <div className="drawer-head"><span className="pill-title"><SlidersHorizontal size={16}/> Weights & Gates</span><button className="icon-btn" aria-label="Close weights and gates" onClick={()=>setLeftOpen(false)}><X size={16}/></button></div>
      <section className="panel">
        <h3>Hard constraints</h3>
        <label>Target Compute Load <strong className="tnum">{target.toLocaleString()} kW</strong><input aria-label="Target compute load" type="range" min="100" max="5000" step="100" value={target} onChange={event=>setTarget(+event.target.value)}/></label>
        <div className="demand">Facility demand <b className="tnum">{demand.toLocaleString()} kW</b><small>IT load × PUE {PUE}; power gate uses selected IT load</small></div>
        <label>Max Population Density <strong className="tnum">{maxPopDensity.toLocaleString()} /km²</strong><input aria-label="Max Population Density (people/km²)" type="range" min="500" max="6000" step="100" value={maxPopDensity} onChange={event=>setMaxPopDensity(+event.target.value)}/><small>Land-buffer screening constraint</small></label>
      </section>
      <section className="panel">
        <h3>Priority weights <small>auto-normalised</small></h3>
        {WEIGHT_LABELS.map(([key,label])=><label className="weight" key={key}>{label}<b className="tnum">{weights[key]}%</b><input aria-label={label} type="range" min="0" max="100" value={weights[key]} onChange={event=>update(key,+event.target.value)}/></label>)}
      </section>
      <section className="panel">
        <h3>Live ranked shortlist <small>{mode==='surplus'?'existing energy':'future investment'} lens</small></h3>
        <div className="candidates">{ranked.map((result,index)=><button className={'candidate '+(result.site.id===selectedResult.site.id?'selected':'')} onClick={()=>selectSite(result.site.id)} key={result.site.id}>
          <span className="rank tnum">#{index+1}</span>
          <div className="candidate-text"><b>{result.site.name}</b><small>{result.site.county} · <span className="tnum">{result.site.population_density_km2.toLocaleString()} /km²</span></small></div>
          <span className="score-pill tnum">{result.score}</span>
          <span className={'gate '+(result.feasible?'pass':'fail')}>{result.feasible?'✓ Passes screen':`✕ ${result.feasibility.reasons.length} gate issue${result.feasibility.reasons.length===1?'':'s'}`}</span>
        </button>)}</div>
      </section>
    </aside>}

    <section className="map"><MapContainer center={[-.5,37.5]} zoom={6} scrollWheelZoom className="leaflet"><TileLayer attribution="&copy; OpenStreetMap contributors, &copy; OpenTopoMap" url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"/>{ranked.map((result,index)=><Marker key={result.site.id} position={[result.site.lat,result.site.lng]} icon={pinIcon(result,index===0&&result.feasible)} eventHandlers={{click:()=>selectSite(result.site.id)}}><Popup><b>{result.site.name}</b><br/>{result.score}/100 · {result.feasible?'passes screen':result.feasibility.reasons.join(' ')}</Popup></Marker>)}</MapContainer></section>

    <div className="legend" style={{left:leftOpen?372:16}}>
      <div><span><i style={{background:'#15803D'}}/> #1 passing site</span><span><i style={{background:'#10B981'}}/> Viable</span><span><i style={{background:'#D97706'}}/> Trade-offs</span><span><i style={{background:'#E11D48'}}/> Gate-failed</span></div>
      <div className="legend-note">Highland free-air cooling zone: elevation &gt;1,500 m</div>
    </div>

    {rightOpen&&<aside className="drawer drawer-right"><SiteDetailDrawer selectedResult={selectedResult} runnerUpSite={runnerUpSite} rankedSites={ranked} targetLoadKw={target} maxPopDensity={maxPopDensity} weights={weights} mode={mode} onClose={()=>setRightOpen(false)}/></aside>}

    <footer className="disclaimer">Screening tool only — power availability, land, permits and interconnection require independent verification.</footer>
  </main>
}
