import { evaluateFeasibility } from './feasibility'
import type { Mode, Site, SiteResult, Weights } from '../types/site'

export const PUE = 1.3
export const facilityDemand = (target:number) => Math.max(0, target) * PUE
const clamp = (value:number) => Math.max(0, Math.min(100, value))
const normalise = (w:Weights):Weights => { const total=Object.values(w).reduce((a,b)=>a+Math.max(0,b),0); return total ? {renewable:Math.max(0,w.renewable)/total,neglect:Math.max(0,w.neglect)/total,jobs:Math.max(0,w.jobs)/total,infrastructure:Math.max(0,w.infrastructure)/total,topography:Math.max(0,w.topography)/total} : {renewable:.25,neglect:.3,jobs:.15,infrastructure:.15,topography:.15} }

/** Spatial score: 35% elevation, 35% slope, 30% population-density suitability. */
export function spatialScore(site:Site) {
  const elevation = site.elevation_m > 1500 ? 100 : clamp((site.elevation_m / 1500) * 85)
  const slope = clamp(100 - site.slope_deg * 5)
  const density = site.population_density_km2 < 30 ? clamp(45 - (30 - site.population_density_km2) * 1.5)
    : site.population_density_km2 < 100 ? 55 + ((site.population_density_km2 - 30) / 70) * 45
    : site.population_density_km2 <= 1200 ? 100
    : site.population_density_km2 <= 2500 ? 100 - ((site.population_density_km2 - 1200) / 1300) * 40
    : clamp(60 - (site.population_density_km2 - 2500) * .03)
  return { score: Number((elevation*.35 + slope*.35 + density*.3).toFixed(1)), density: Number(density.toFixed(1)) }
}

export function scoreSite(site:Site,targetLoadKw:number,input:Weights,maxPopDensity=3500):SiteResult {
  const facility=facilityDemand(targetLoadKw)
  const feasibility=evaluateFeasibility(site,targetLoadKw,maxPopDensity)
  const renewable=clamp(site.renewable_pct*.6+(facility ? site.surplus_kw/facility*20 : 0))
  const neglect=clamp(site.unserved_grid_score*.4+site.rationing_frequency_score*.3+site.untapped_resource_score*.3)
  const infrastructure=clamp(100-site.fibre_km*4)
  const spatial=spatialScore(site)
  const w=normalise(input)
  const score=renewable*w.renewable+neglect*w.neglect+site.local_jobs_potential*w.jobs+infrastructure*w.infrastructure+spatial.score*w.topography
  return {site,renewable,neglect,jobs:site.local_jobs_potential,infrastructure,topography:spatial.score,density:spatial.density,score:Number((score*(site.modeFit.surplus/100)).toFixed(1)),feasible:feasibility.passedGates,reason:feasibility.passedGates?'Passes all prototype hard gates.':feasibility.reasons.join(' '),feasibility}
}

export const rankSites=(all:Site[],targetLoadKw:number,w:Weights,mode:Mode,maxPopDensity=3500) => all.map(site => {
  const result=scoreSite(site,targetLoadKw,w,maxPopDensity)
  return {...result,score:mode==='surplus' ? result.score : Number((result.score*(site.modeFit.new_investment/site.modeFit.surplus)).toFixed(1))}
}).sort((a,b)=>Number(b.feasible)-Number(a.feasible)||b.score-a.score)
