import type { SiteResult, Weights } from '../types/site'
import type { FleetAllocation } from './allocation'

export interface DecisionAnalysis { reasoning:string; comparison:string; schedule:string; spatial:string; risks:string; recommendation:string }
/** Synchronous deterministic explanation of current results; never calls a network service. */
export function runDecisionAgent(selectedSite:SiteResult|undefined, runnerUpSite:SiteResult|undefined, weights:Weights, targetLoadKw:number, maxPopDensity:number, fleet?:FleetAllocation):DecisionAnalysis {
  if (!selectedSite) return {reasoning:'No candidate sites are available.',comparison:'',schedule:'',spatial:'',risks:'',recommendation:''}
  const site=selectedSite.site
  const hours=site.profile.map((generation,h)=>({generation,h})).filter(({generation})=>generation>=site.community_demand_kw+targetLoadKw).map(({h})=>`${String(h).padStart(2,'0')}:00`)
  const alloc=fleet?.perSite[site.id]
  const others=fleet?.allocations.filter(a=>a.id!==site.id).map(a=>`${a.name} (${a.allocatedKw} kW)`).join(', ')
  const fleetNote=fleet&&alloc ? ` Safe headroom: ${alloc.safeAllocatableKw} kW, which is ${fleet.maxAllocationPct}% of its ${site.surplus_kw} kW surplus. ${alloc.allocatedKw>0 ? `Inside the ${fleet.totalClusterLoadKw} kW distributed cluster it carries ${alloc.allocatedKw} kW (${alloc.allocationPctOfTotal}%) alongside ${others||'no other mini-grids'}.` : `It is not allocated in the ${fleet.totalClusterLoadKw} kW cluster at the current caps and stays a reserve site.`}` : ''
  const densityTradeoff=site.population_density_km2>maxPopDensity ? `Its ${site.population_density_km2.toLocaleString()} people/km² density breaches the ${maxPopDensity.toLocaleString()} people/km² land-buffer cap.` : `Its ${site.population_density_km2.toLocaleString()} people/km² density sits within the selected land-buffer cap.`
  return {
    reasoning:`${site.name} is currently scored ${selectedSite.score}/100. ${selectedSite.feasible ? 'It clears every current hard gate.' : `It does not clear the screen: ${selectedSite.feasibility.reasons.join(' ')}`} ${densityTradeoff}${fleetNote}`,
    comparison:runnerUpSite ? `${runnerUpSite.site.name} is the current runner-up at ${runnerUpSite.score}/100 and ${runnerUpSite.feasible?'passes':'fails'} its gates${runnerUpSite.feasible?'':`: ${runnerUpSite.feasibility.reasons.join(' ')}`}.`:'No runner-up is available.',
    schedule:hours.length ? `Modelled generation may cover community demand plus the selected IT load at ${hours.join(', ')}. Treat this as a workload-shifting hint, not a power commitment.` : 'No modelled hour covers community demand plus the selected IT load; use staged or interruptible workloads only after verification.',
    spatial:`Spatial score ${selectedSite.topography}/100 combines elevation (${site.elevation_m.toLocaleString()} m), slope (${site.slope_deg}°), and density suitability (${selectedSite.density}/100). Elevation above 1,500 m is rewarded; slopes are penalised; 100–1,200 people/km² is the density sweet spot. Strongest score factor: ${(['renewable','neglect','jobs','infrastructure','topography'] as const).reduce((a,b)=>selectedSite[a]>selectedSite[b]?a:b)}; weakest: ${(['renewable','neglect','jobs','infrastructure','topography'] as const).reduce((a,b)=>selectedSite[a]<selectedSite[b]?a:b)}.`,
    risks:`Prototype inputs are ${site.confidence.toLowerCase()}. Verify land rights, grid interconnection, dispatch rights, fibre route, permits, resource profile, community consent and commercially available surplus. Weights currently prioritise renewable ${weights.renewable}%, need ${weights.neglect}%, jobs ${weights.jobs}%, infrastructure ${weights.infrastructure}%, and terrain ${weights.topography}%.`,
    recommendation:`Retain community service commitments and local employment safeguards. Advance only sites that pass all power, slope and density gates after independent technical and regulatory diligence.`
  }
}
