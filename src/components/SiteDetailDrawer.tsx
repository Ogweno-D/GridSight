import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PanelRight, X } from 'lucide-react'
import { useMemo } from 'react'
import { runDecisionAgent } from '../lib/analysis'
import type { Confidence, Mode, SiteResult, Weights } from '../types/site'
import type { FleetAllocation } from '../lib/allocation'

interface Props { selectedResult:SiteResult; runnerUpSite:SiteResult|undefined; rankedSites:SiteResult[]; targetLoadKw:number; maxPopDensity:number; weights:Weights; mode:Mode; fleet:FleetAllocation; onClose?:()=>void }

export default function SiteDetailDrawer({selectedResult,runnerUpSite,targetLoadKw,maxPopDensity,weights,mode,fleet,onClose}:Props) {
  const site=selectedResult.site
  const alloc=fleet.perSite[site.id]
  const lineKw=alloc?.allocatedKw || alloc?.safeAllocatableKw || 0
  const chartData=useMemo(()=>site.profile.map((generation,h)=>({hour:`${String(h).padStart(2,'0')}:00`,generation,demand:site.community_demand_kw})),[site])
  const agent=useMemo(()=>runDecisionAgent(selectedResult,runnerUpSite,weights,targetLoadKw,maxPopDensity,fleet),[selectedResult,runnerUpSite,weights,targetLoadKw,maxPopDensity,fleet])
  const gates: [string, boolean][]=[['Power',!selectedResult.feasibility.failsPower],['Slope',!selectedResult.feasibility.failsSlope],['Density',!selectedResult.feasibility.failsDensity]]
  const badges=site.badges ?? {generation:site.confidence,surplus:site.confidence,fibre:site.confidence}

  const cards:[string,string][]=[
    ['Weight Trade-Off Trace',`${agent.reasoning} ${agent.comparison}`],
    ['Topography, Cooling & Land-Density Buffer',agent.spatial],
    ['Time-of-Day Workload Schedule',agent.schedule],
    ['Community & Jobs Impact',`Local jobs potential: ${site.local_jobs_potential}. Community demand: ${site.community_demand_kw.toLocaleString()} kW. ${agent.recommendation}`],
    ['Regulatory & Data Governance Flags',`Cross-border movement of personal financial and health data is restricted in Kenya—on-site inference keeps regulated workloads sovereign, subject to evolving EPRA interconnected mini-grid licensing. ${agent.risks}`],
  ]

  return <div className="details">
    <div className="drawer-head">
      <span className="pill-title"><PanelRight size={16}/> Site Intelligence</span>
      {onClose&&<button className="icon-btn" aria-label="Close site intelligence" onClick={onClose}><X size={16}/></button>}
    </div>

    <div className="site-hero">
      <div>
        <div className="eyebrow">Selected site</div>
        <h2>{site.name}</h2>
        <p className="county">{site.county} <span className="mode-tag">{mode==='surplus'?'Surplus energy':'New investment'}</span></p>
      </div>
      <div className="score-badge tnum"><b>{selectedResult.score}</b><small>/100</small></div>
    </div>

    <div className="micro-grid">
      <Metric l="Elevation (m)" v={site.elevation_m.toLocaleString()}/>
      <Metric l="Slope (°)" v={String(site.slope_deg)}/>
      <Metric l="Density /km²" v={site.population_density_km2.toLocaleString()}/>
      <Metric l="Fibre (km)" v={String(site.fibre_km)}/>
    </div>

    <div className={'banner '+(selectedResult.feasible?'ok':'bad')}>
      <b>{selectedResult.feasible?'All hard gates pass':'Hard-gate failures'}</b>
      <div className="gate-row">{gates.map(([name,passes])=><span key={name}>{passes?'✓':'✕'} {name}</span>)}</div>
      {selectedResult.feasibility.reasons.map(reason=><p key={reason}>{reason}</p>)}
    </div>

    <div className="trust">
      <TrustPill l="Generation" c={badges.generation}/>
      <TrustPill l="Surplus" c={badges.surplus}/>
      <TrustPill l="Fibre" c={badges.fibre}/>
      {badges.note&&<small className="trust-note">{badges.note}</small>}
    </div>

    <section className="panel">
      <h3>24-hour surplus</h3>
      <p className="note">Modelled generation and demand; not a guarantee of available 24/7 power. Runner-up: {runnerUpSite ? runnerUpSite.site.name : 'None'}.</p>
      <div className="chart"><ResponsiveContainer width="100%" height={190}><AreaChart data={chartData}><defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#10B981" stopOpacity=".45"/><stop offset="1" stopColor="#10B981" stopOpacity="0"/></linearGradient></defs><CartesianGrid stroke="#E2DDD0" strokeDasharray="3 3"/><XAxis dataKey="hour" hide/><YAxis width={40} tick={{fill:'#3F5249',fontSize:10}}/><Tooltip/><Area dataKey="generation" name="Renewable generation" stroke="#10B981" fill="url(#g)"/><Area dataKey="demand" name="Community demand" stroke="#0284C7" fill="none"/><ReferenceLine y={lineKw} stroke="#D97706" strokeDasharray="4 4" label={{ value: `Allocated Load (${lineKw} kW / ${fleet.maxAllocationPct}% cap)`, fill: "#B45309", fontSize: 10 }} /></AreaChart></ResponsiveContainer></div>
    </section>

    <section className="agent-feed">
      <h3>Spatial decision agent</h3>
      {cards.map(([title,body])=><article className="panel agent-card" key={title}><h4>{title}</h4><p>{body}</p></article>)}
    </section>
  </div>
}

function Metric({l,v}:{l:string;v:string}) { return <div className="metric"><small>{l}</small><b className="tnum">{v}</b></div> }
function TrustPill({l,c}:{l:string;c:Confidence}) { return <span className={'trust-pill '+(c==='Confirmed'?'confirmed':c==='Modelled'?'modelled':'neutral')}>{l}: {c}</span> }
