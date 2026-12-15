/**
 * Deterministic "tools" the assistant uses to read the dashboard.
 * Every figure comes from the dashboard snapshot or from re-running the existing engine
 * (rankSites / evaluateFeasibility / analysis helpers). Nothing here scores or screens on its own.
 * A future language-model provider should call these functions and quote their output.
 */
import { coveredHours, factorExtremes, runDecisionAgent } from '../lib/analysis'
import { DENSITY_CAP_CONTROL, FACTOR_LABELS, TARGET_LOAD_CONTROL, controlSteps, type DashboardSettings } from '../lib/dashboard'
import { evaluateFeasibility } from '../lib/feasibility'
import { SCORE_FACTORS, facilityDemand, rankSites } from '../lib/scoring'
import type { GateCheck, GateId, ScoreFactor, Site, SiteResult } from '../types/site'
import { kw, people, scoreOutOf100 } from './format'
import type { DashboardSnapshot } from './types'

export const findResult = (snapshot:DashboardSnapshot, siteId:string) => snapshot.ranked.find(result => result.site.id === siteId)
export const rankOf = (snapshot:DashboardSnapshot, siteId:string) => snapshot.ranked.findIndex(result => result.site.id === siteId) + 1
export const selectedResult = (snapshot:DashboardSnapshot) => findResult(snapshot, snapshot.selectedSiteId) ?? snapshot.ranked[0]
export const runnerUpResult = (snapshot:DashboardSnapshot) => (snapshot.runnerUpSiteId && findResult(snapshot, snapshot.runnerUpSiteId)) || snapshot.ranked[1]
export const facilityDemandKw = (snapshot:DashboardSnapshot) => facilityDemand(snapshot.settings.targetLoadKw)
export const shortName = (site:Site) => site.name.split(' ')[0]
export const failingChecks = (result:SiteResult) => result.feasibility.checks.filter(check => !check.passes)
export const gate = (result:SiteResult, id:GateId) => result.feasibility.checks.find(check => check.id === id)!

/** Re-runs the engine with hypothetical settings. The dashboard itself is not changed. */
export function simulate(snapshot:DashboardSnapshot, changes:Partial<DashboardSettings>):DashboardSnapshot {
  const settings = { ...snapshot.settings, ...changes }
  const ranked = rankSites(snapshot.sites, settings.targetLoadKw, settings.weights, settings.mode, settings.maxPopDensity)
  return { ...snapshot, settings, ranked, runnerUpSiteId: ranked[1]?.site.id }
}

export interface RankingChange { nowPassing:SiteResult[]; nowFailing:SiteResult[]; passing:SiteResult[]; topBefore?:SiteResult; topAfter?:SiteResult }
export function compareRankings(before:DashboardSnapshot, after:DashboardSnapshot):RankingChange {
  const passedBefore = new Set(before.ranked.filter(result => result.feasible).map(result => result.site.id))
  return {
    nowPassing: after.ranked.filter(result => result.feasible && !passedBefore.has(result.site.id)),
    nowFailing: after.ranked.filter(result => !result.feasible && passedBefore.has(result.site.id)),
    passing: after.ranked.filter(result => result.feasible),
    topBefore: before.ranked[0],
    topAfter: after.ranked[0]
  }
}

/**
 * Nearest slider value that would clear a failing gate, found by asking the engine at each slider step.
 * Slope has no setting: it is a fixed property of the site.
 */
export function gateFix(snapshot:DashboardSnapshot, result:SiteResult, id:GateId):{ setting:'targetLoadKw' | 'maxPopDensity'; value:number } | null {
  const { targetLoadKw, maxPopDensity } = snapshot.settings
  if (id === 'power') {
    const value = controlSteps(TARGET_LOAD_CONTROL).filter(step => step < targetLoadKw).reverse().find(step => !evaluateFeasibility(result.site, step, maxPopDensity).failsPower)
    return value === undefined ? null : { setting:'targetLoadKw', value }
  }
  if (id === 'density') {
    const value = controlSteps(DENSITY_CAP_CONTROL).filter(step => step > maxPopDensity).find(step => !evaluateFeasibility(result.site, targetLoadKw, step).failsDensity)
    return value === undefined ? null : { setting:'maxPopDensity', value }
  }
  return null
}

/** Largest target-load slider value at which the engine's power gate passes for a site. */
export const largestPassingLoad = (snapshot:DashboardSnapshot, site:Site) =>
  controlSteps(TARGET_LOAD_CONTROL).reverse().find(step => !evaluateFeasibility(site, step, snapshot.settings.maxPopDensity).failsPower) ?? null

export interface FactorRow { factor:ScoreFactor; label:string; score:number; share:number; points:number }
/** Score composition exactly as the engine computed it. */
export function scoreReport(result:SiteResult) {
  const rows:FactorRow[] = SCORE_FACTORS.map(factor => ({ factor, label: FACTOR_LABELS[factor], score: result[factor], share: result.breakdown.shares[factor], points: result.breakdown.contributions[factor] }))
  const biggest = rows.reduce((a, b) => b.points > a.points ? b : a)
  return { rows, biggest, blended: result.breakdown.blended, lens: result.breakdown.lens, lensFit: result.breakdown.lensFit, score: result.score, ...factorExtremes(result) }
}

export function energyReport(snapshot:DashboardSnapshot, result:SiteResult) {
  const { site } = result
  const peak = site.profile.reduce((best, value, hour) => value > site.profile[best] ? hour : best, 0)
  return {
    capacityKw: site.generation_kw, surplusKw: site.surplus_kw, communityDemandKw: site.community_demand_kw, renewablePct: site.renewable_pct,
    profileMinKw: Math.min(...site.profile), profileMaxKw: Math.max(...site.profile), peakHour: peak,
    coveredHours: coveredHours(site, snapshot.settings.targetLoadKw), targetLoadKw: snapshot.settings.targetLoadKw,
    facilityDemandKw: facilityDemandKw(snapshot), power: gate(result, 'power')
  }
}

/** Runs the existing Decision Agent with the same arguments as the site drawer. */
export const decisionAnalysis = (snapshot:DashboardSnapshot, result:SiteResult) =>
  runDecisionAgent(result, runnerUpResult(snapshot), snapshot.settings.weights, snapshot.settings.targetLoadKw, snapshot.settings.maxPopDensity)

export type Measure = 'surplus' | 'capacity' | 'slope' | 'elevation' | 'density' | 'fibre' | 'renewableShare' | 'score' | 'jobs'
export const MEASURES:Record<Measure, { label:string; value:(result:SiteResult) => number; format:(value:number) => string; natural:'asc' | 'desc' }> = {
  surplus: { label:'Estimated usable surplus', value: r => r.site.surplus_kw, format: kw, natural:'desc' },
  capacity: { label:'Renewable capacity', value: r => r.site.generation_kw, format: kw, natural:'desc' },
  slope: { label:'Slope', value: r => r.site.slope_deg, format: v => `${v}°`, natural:'asc' },
  elevation: { label:'Elevation', value: r => r.site.elevation_m, format: v => `${v.toLocaleString()} m`, natural:'desc' },
  density: { label:'Population density', value: r => r.site.population_density_km2, format: people, natural:'asc' },
  fibre: { label:'Distance to fibre', value: r => r.site.fibre_km, format: v => `${v} km`, natural:'asc' },
  renewableShare: { label:'Renewable share', value: r => r.site.renewable_pct, format: v => `${v}%`, natural:'desc' },
  score: { label:'Composite score', value: r => r.score, format: scoreOutOf100, natural:'desc' },
  jobs: { label:'Local jobs potential (index)', value: r => r.site.local_jobs_potential, format: v => `${v}/100`, natural:'desc' }
}
/** Sorts current results by a raw measure; ties keep dashboard order. */
export const rankByMeasure = (snapshot:DashboardSnapshot, measure:Measure, direction:'asc' | 'desc') =>
  [...snapshot.ranked].sort((a, b) => direction === 'asc' ? MEASURES[measure].value(a) - MEASURES[measure].value(b) : MEASURES[measure].value(b) - MEASURES[measure].value(a))

export const describeCheck = (check:GateCheck) => `${check.measured.toLocaleString()}${check.unit === '°' ? '°' : ` ${check.unit}`}`
