import { evaluateFeasibility } from './feasibility'
import type { Mode, ScoreFactor, Site, SiteResult, Weights } from '../types/site'

export const PUE = 1.3
export const facilityDemand = (target:number) => Math.max(0, target) * PUE
/** Composite-score factors in engine order. */
export const SCORE_FACTORS = ['renewable','neglect','jobs','infrastructure','topography'] as const satisfies readonly ScoreFactor[]
/** Spatial-score thresholds (single source for the score and its explanations). */
export const ELEVATION_FULL_MARKS_M = 1500
export const DENSITY_BANDS = { sparseBelow:30, idealMin:100, idealMax:1200, congestedAbove:2500 } as const
const clamp = (value:number) => Math.max(0, Math.min(100, value))
/** Converts slider weights into shares that sum to 1 (negative weights count as 0). */
export const normaliseWeights = (w:Weights):Weights => { const total=Object.values(w).reduce((a,b)=>a+Math.max(0,b),0); return total ? {renewable:Math.max(0,w.renewable)/total,neglect:Math.max(0,w.neglect)/total,jobs:Math.max(0,w.jobs)/total,infrastructure:Math.max(0,w.infrastructure)/total,topography:Math.max(0,w.topography)/total} : {renewable:.25,neglect:.3,jobs:.15,infrastructure:.15,topography:.15} }

/** Spatial score: 35% elevation, 35% slope, 30% population-density suitability. */
export function spatialScore(site:Site) {
  const { sparseBelow, idealMin, idealMax, congestedAbove } = DENSITY_BANDS
  const people = site.population_density_km2
  const elevation = site.elevation_m > ELEVATION_FULL_MARKS_M ? 100 : clamp((site.elevation_m / ELEVATION_FULL_MARKS_M) * 85)
  const slope = clamp(100 - site.slope_deg * 5)
  const density = people < sparseBelow ? clamp(45 - (sparseBelow - people) * 1.5)
    : people < idealMin ? 55 + ((people - sparseBelow) / (idealMin - sparseBelow)) * 45
    : people <= idealMax ? 100
    : people <= congestedAbove ? 100 - ((people - idealMax) / (congestedAbove - idealMax)) * 40
    : clamp(60 - (people - congestedAbove) * .03)
  return { score: Number((elevation*.35 + slope*.35 + density*.3).toFixed(1)), density: Number(density.toFixed(1)) }
}

export function scoreSite(site:Site,targetLoadKw:number,input:Weights,maxPopDensity=3500):SiteResult {
  const facility=facilityDemand(targetLoadKw)
  const feasibility=evaluateFeasibility(site,targetLoadKw,maxPopDensity)
  const renewable=clamp(site.renewable_pct*.6+(facility ? site.surplus_kw/facility*20 : 0))
  const neglect=clamp(site.unserved_grid_score*.4+site.rationing_frequency_score*.3+site.untapped_resource_score*.3)
  const infrastructure=clamp(100-site.fibre_km*4)
  const spatial=spatialScore(site)
  const w=normaliseWeights(input)
  const contributions:Weights={renewable:renewable*w.renewable,neglect:neglect*w.neglect,jobs:site.local_jobs_potential*w.jobs,infrastructure:infrastructure*w.infrastructure,topography:spatial.score*w.topography}
  const score=contributions.renewable+contributions.neglect+contributions.jobs+contributions.infrastructure+contributions.topography
  return {site,renewable,neglect,jobs:site.local_jobs_potential,infrastructure,topography:spatial.score,density:spatial.density,score:Number((score*(site.modeFit.surplus/100)).toFixed(1)),feasible:feasibility.passedGates,reason:feasibility.passedGates?'Passes all prototype hard gates.':feasibility.reasons.join(' '),feasibility,
    breakdown:{shares:w,contributions,blended:score,lens:'surplus',lensFit:site.modeFit.surplus}}
}

export const rankSites=(all:Site[],targetLoadKw:number,w:Weights,mode:Mode,maxPopDensity=3500) => all.map(site => {
  const result=scoreSite(site,targetLoadKw,w,maxPopDensity)
  return mode==='surplus' ? result : {...result,score:Number((result.score*(site.modeFit.investment/site.modeFit.surplus)).toFixed(1)),breakdown:{...result.breakdown,lens:mode,lensFit:site.modeFit.investment}}
}).sort((a,b)=>Number(b.feasible)-Number(a.feasible)||b.score-a.score)
