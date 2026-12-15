import { describe, expect, it } from 'vitest'
import { sites } from '../data/sites'
import { evaluateFeasibility } from './feasibility'
import { runDecisionAgent } from './analysis'
import { facilityDemand, rankSites, scoreSite, spatialScore } from './scoring'
const weights={renewable:25,neglect:30,jobs:15,infrastructure:15,topography:15}
const byId=(id:string)=>sites.find(site=>site.id===id)!
describe('density-aware scoring and feasibility',()=>{
  it('contains the supplied population density for all six sites',()=>expect(sites.map(site=>site.population_density_km2)).toEqual([410,3800,140,45,370,210]))
  it('includes PUE in displayed facility demand',()=>expect(facilityDemand(300)).toBe(390))
  it('fails Ruiru at the default 3,500 people/km² density cap',()=>{const result=evaluateFeasibility(byId('ruiru'),100,3500);expect(result.failsDensity).toBe(true);expect(result.reasons.join(' ')).toContain('land-buffer constraint')})
  it('lets Ruiru pass the density gate above 3,800 people/km²',()=>expect(evaluateFeasibility(byId('ruiru'),100,3900).failsDensity).toBe(false))
  it('lets Gitugu pass the default density gate',()=>expect(evaluateFeasibility(byId('gitugu'),300,3500).failsDensity).toBe(false))
  it('returns multiple hard-gate failures together',()=>{const result=evaluateFeasibility(byId('ruiru'),500,3500);expect(result.reasons).toHaveLength(2);expect(result.failsPower).toBe(true);expect(result.failsDensity).toBe(true)})
  it('recalculates rankings and the runner-up when controls change',()=>{const initial=rankSites(sites,300,weights,'surplus',3500);const changed=rankSites(sites,5000,{...weights,topography:100,renewable:0},'new_investment',500);const firstFailed=initial.findIndex(site=>!site.feasible);expect(initial.slice(firstFailed).every(site=>!site.feasible)).toBe(true);expect(initial[1]).toBeDefined();expect(changed[1]).toBeDefined();expect(changed.map(site=>site.score)).not.toEqual(initial.map(site=>site.score))})
  it('recalculates topography for density trade-offs',()=>expect(spatialScore(byId('nanyuki')).score).toBeGreaterThan(spatialScore(byId('ruiru')).score))
  it('uses density gate in score results',()=>expect(scoreSite(byId('ruiru'),300,weights,3500).feasible).toBe(false))
  it('returns deterministic local agent reasoning that changes with relevant inputs',()=>{const ranked=rankSites(sites,300,weights,'surplus',3500);const rui=ranked.find(result=>result.site.id==='ruiru')!;const first=runDecisionAgent(rui,ranked[1],weights,300,3500);const second=runDecisionAgent(rui,ranked[1],weights,300,3500);const changed=runDecisionAgent(rui,ranked[1],weights,300,3900);expect(first).toEqual(second);expect(first.comparison).toContain(ranked[1].site.name);expect(changed).not.toEqual(first)})
})
