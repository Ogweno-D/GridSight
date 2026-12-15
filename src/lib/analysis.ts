import type { ScoreFactor, Site, SiteResult, Weights } from '../types/site'
import { SCORE_FACTORS } from './scoring'

export interface DecisionAnalysis { reasoning:string; comparison:string; schedule:string; spatial:string; risks:string; recommendation:string }
/** Hours (0–23) whose modelled generation covers community demand plus the selected IT load. */
export const coveredHours=(site:Site,targetLoadKw:number) => site.profile.map((generation,h)=>({generation,h})).filter(({generation})=>generation>=site.community_demand_kw+targetLoadKw).map(({h})=>h)
/** Highest and lowest unweighted factor scores for a result. */
export const factorExtremes=(result:SiteResult):{strongest:ScoreFactor;weakest:ScoreFactor} => ({strongest:SCORE_FACTORS.reduce((a,b)=>result[a]>result[b]?a:b),weakest:SCORE_FACTORS.reduce((a,b)=>result[a]<result[b]?a:b)})
/** Synchronous deterministic explanation of current results; never calls a network service. */
export function runDecisionAgent(selectedSite:SiteResult|undefined, runnerUpSite:SiteResult|undefined, weights:Weights, targetLoadKw:number, maxPopDensity:number):DecisionAnalysis {
  if (!selectedSite) return {reasoning:'No candidate sites are available.',comparison:'',schedule:'',spatial:'',risks:'',recommendation:''}
  const site=selectedSite.site
  const hours=coveredHours(site,targetLoadKw).map(h=>`${String(h).padStart(2,'0')}:00`)
  const {strongest,weakest}=factorExtremes(selectedSite)
  const densityTradeoff=site.population_density_km2>maxPopDensity ? `Its ${site.population_density_km2.toLocaleString()} people/km² density breaches the ${maxPopDensity.toLocaleString()} people/km² land-buffer cap.` : `Its ${site.population_density_km2.toLocaleString()} people/km² density sits within the selected land-buffer cap.`
  return {
    reasoning:`${site.name} is currently scored ${selectedSite.score}/100. ${selectedSite.feasible ? 'It clears every current hard gate.' : `It does not clear the screen: ${selectedSite.feasibility.reasons.join(' ')}`} ${densityTradeoff}`,
    comparison:runnerUpSite ? `${runnerUpSite.site.name} is the current runner-up at ${runnerUpSite.score}/100 and ${runnerUpSite.feasible?'passes':'fails'} its gates${runnerUpSite.feasible?'':`: ${runnerUpSite.feasibility.reasons.join(' ')}`}.`:'No runner-up is available.',
    schedule:hours.length ? `Modelled generation may cover community demand plus the selected IT load at ${hours.join(', ')}. Treat this as a workload-shifting hint, not a power commitment.` : 'No modelled hour covers community demand plus the selected IT load; use staged or interruptible workloads only after verification.',
    spatial:`Spatial score ${selectedSite.topography}/100 combines elevation (${site.elevation_m.toLocaleString()} m), slope (${site.slope_deg}°), and density suitability (${selectedSite.density}/100). Elevation above 1,500 m is rewarded; slopes are penalised; 100–1,200 people/km² is the density sweet spot. Strongest score factor: ${strongest}; weakest: ${weakest}.`,
    risks:`Prototype inputs are ${site.confidence.toLowerCase()}. Verify land rights, grid interconnection, dispatch rights, fibre route, permits, resource profile, community consent and commercially available surplus. Weights currently prioritise renewable ${weights.renewable}%, need ${weights.neglect}%, jobs ${weights.jobs}%, infrastructure ${weights.infrastructure}%, and terrain ${weights.topography}%.`,
    recommendation:`Retain community service commitments and local employment safeguards. Advance only sites that pass all power, slope and density gates after independent technical and regulatory diligence.`
  }
}
