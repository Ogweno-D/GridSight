import 'leaflet/dist/leaflet.css'
import './styles.css'
import { useEffect, useMemo, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import L from 'leaflet'
import { Home, MapPinned, PanelRight, SlidersHorizontal, X } from 'lucide-react'
import SiteDetailDrawer from './components/SiteDetailDrawer'
import { sites } from './data/sites'
import { facilityDemand, PUE, rankSites } from './lib/scoring'
import type { Mode, Weights } from './types/site'

const initial:Weights={renewable:25,neglect:30,jobs:15,infrastructure:15,topography:15}
const icon=(colour:string)=>L.divIcon({className:'site-dot',html:`<span style="background:${colour}"></span>`,iconSize:[18,18]})
function App(){
  const [view,setView]=useState<'home'|'app'>('home'); const [leftOpen,setLeftOpen]=useState(true); const [rightOpen,setRightOpen]=useState(true)
  const [target,setTarget]=useState(300); const [maxPopDensity,setMaxPopDensity]=useState(3500); const [weights,setWeights]=useState(initial); const [selected,setSelected]=useState('gitugu'); const [mode,setMode]=useState<Mode>('surplus')
  const demand=facilityDemand(target)
  const ranked=useMemo(()=>rankSites(sites,target,weights,mode,maxPopDensity),[target,weights,mode,maxPopDensity])
  const selectedResult=ranked.find(result=>result.site.id===selected)??ranked[0]
  const runnerUpSite=ranked[1]
  useEffect(()=>{ if (!ranked.some(result=>result.site.id===selected)) setSelected(ranked[0]?.site.id ?? '') },[ranked,selected])
  const update=(key:keyof Weights,value:number)=>setWeights(current=>({...current,[key]:value}))
  const selectSite=(id:string)=>{ setSelected(id); setRightOpen(true) }

  if (view==='home') return <main className="home"><section className="hero">
    <span className="badge">Norrsken Nairobi Fixathon • Energy Track</span>
    <h1>Turning Stranded Clean Energy into Sovereign AI Compute.</h1>
    <p>GridSight AI matches Kenya's off-peak small hydro and solar mini-grids with local AI inference data centres—lowering last-mile electrification costs for underserved communities.</p>
    <div className="stats"><span>533 kW+ Gitugu Proof Model</span><span>100% Local Sovereign Inference</span><span>0ms Spatial Decision Engine</span></div>
    <button className="cta" onClick={()=>setView('app')}>Launch Spatial Matchmaker</button>
  </section></main>

  return <main className="app">
    <header className="topbar">
      <div className="brand"><MapPinned size={22}/><div><h1>GridSight <em>AI</em></h1><p>Distributed Clean-Energy AI Inference Matchmaker — Kenya</p></div></div>
      <nav><button className={mode==='surplus'?'active':''} onClick={()=>setMode('surplus')}>Surplus Energy Sites</button><button className={mode==='new_investment'?'active':''} onClick={()=>setMode('new_investment')}>New Investment Sites</button></nav>
      <button className="home-btn" onClick={()=>setView('home')}><Home size={15}/> Home</button>
    </header>

    <button className="float-btn float-left" onClick={()=>setLeftOpen(open=>!open)}><SlidersHorizontal size={16}/> Weights & Gates</button>
    <button className="float-btn float-right" onClick={()=>setRightOpen(open=>!open)}><PanelRight size={16}/> Site Intelligence</button>

    {leftOpen&&<div className="drawer drawer-left">
      <div className="drawer-head"><h2><SlidersHorizontal size={17}/> Weights & Gates</h2><button className="close" aria-label="Close weights and gates" onClick={()=>setLeftOpen(false)}><X size={16}/></button></div>
      <label>Target AI compute load <strong>{target.toLocaleString()} kW</strong><input aria-label="Target compute load" type="range" min="100" max="5000" step="100" value={target} onChange={event=>setTarget(+event.target.value)}/></label><div className="demand">Facility demand <b>{demand.toLocaleString()} kW</b><small>IT load × PUE {PUE}; power gate uses selected IT load</small></div><label>Max Population Density (people/km²) <strong>{maxPopDensity.toLocaleString()} people/km²</strong><input aria-label="Max Population Density (people/km²)" type="range" min="500" max="6000" step="100" value={maxPopDensity} onChange={event=>setMaxPopDensity(+event.target.value)}/><small>Land-buffer screening constraint</small></label><h3>Scoring weights <small>auto-normalised</small></h3>{([['renewable','Renewable surplus & clean mix'],['neglect','Energy need & rationing'],['jobs','Jobs & community co-benefits'],['infrastructure','Fibre & grid infrastructure'],['topography','Terrain, cooling & density']] as [keyof Weights,string][]).map(([key,label])=><label className="weight" key={key}>{label}<b>{weights[key]}%</b><input aria-label={label} type="range" min="0" max="100" value={weights[key]} onChange={event=>update(key,+event.target.value)}/></label>)}<h3>Candidates <small>{mode==='surplus'?'existing energy':'future investment'} lens</small></h3><div className="cards">{ranked.map(result=><button className={'card '+(result.site.id===selectedResult.site.id?'selected':'')} onClick={()=>selectSite(result.site.id)} key={result.site.id}><div><b>{result.site.name}</b><small>{result.site.county} · {result.site.population_density_km2.toLocaleString()} people/km²</small></div><strong>{result.score}</strong><span className={result.feasible?'pass':'fail'}>{result.feasible?'Screened pass':`${result.feasibility.reasons.length} gate issue${result.feasibility.reasons.length===1?'':'s'}`}</span></button>)}</div>
    </div>}

    <section className="map"><MapContainer center={[-.5,37.5]} zoom={6} scrollWheelZoom className="leaflet"><TileLayer attribution="&copy; OpenStreetMap contributors, &copy; OpenTopoMap" url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"/>{ranked.map(result=><Marker key={result.site.id} position={[result.site.lat,result.site.lng]} icon={icon(!result.feasible?'#DC2626':result.score>70?'#10B981':'#D97706')} eventHandlers={{click:()=>selectSite(result.site.id)}}><Popup><b>{result.site.name}</b><br/>{result.score}/100 · {result.feasible?'passes screen':result.feasibility.reasons.join(' ')}</Popup></Marker>)}</MapContainer></section>
    <div className="legend"><span><i className="green"/> Passes screen</span><span><i className="amber"/> Trade-offs</span><span><i className="red"/> Fails gate</span></div>

    {rightOpen&&<div className="drawer drawer-right"><SiteDetailDrawer selectedResult={selectedResult} runnerUpSite={runnerUpSite} rankedSites={ranked} targetLoadKw={target} maxPopDensity={maxPopDensity} weights={weights} onClose={()=>setRightOpen(false)}/></div>}

    <footer className="disclaimer">Screening tool only — power availability, land, permits and interconnection require independent verification. Confidence labels: Confirmed, Modelled, Pending verification, Illustrative.</footer>
  </main>
}
export default App
