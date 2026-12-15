// Pure data layer for the 3D simulation. Every kW figure and gate result comes from the site dataset
// or from GridSight's existing engine (rankSites, facilityDemand, coveredHours); the only arithmetic
// here is display-level differences between those figures. Values that exist only to drive the
// scene's animation are grouped under `illustrative` and labelled as simulated in the UI.
import { sites as allSites, profiles } from '../data/sites'
import { coveredHours } from '../lib/analysis'
import type { DashboardSettings } from '../lib/dashboard'
import { TARGET_LOAD_CONTROL } from '../lib/dashboard'
import { facilityDemand, rankSites } from '../lib/scoring'
import type { Site, SiteResult } from '../types/site'

export type SourceKind = 'solar' | 'hydro' | 'geothermal'
export const SOURCE_LABELS: Record<SourceKind, string> = { solar:'Solar', hydro:'Hydro', geothermal:'Geothermal' }

/** The generation source behind a site's hourly profile in the dataset (matched by profile identity, not by name). */
export function datasetSource(site:Site):SourceKind {
  if (site.profile === profiles.solar) return 'solar'
  if (site.profile === profiles.geo) return 'geothermal'
  return 'hydro'
}

export interface SourceToggles { solar:boolean; hydro:boolean; geothermal:boolean }
export interface LayerToggles { battery:boolean; community:boolean; labels:boolean; /** Community Impact panel, pins and illustrative people. */ impact:boolean }

export interface SimulationInput {
  siteId:string
  itLoadKw:number
  hour:number
  sources:SourceToggles
  /** Density cap, weights and lens are taken from the dashboard so rank and gates match it. */
  settings:DashboardSettings
  sites?:Site[]
}

export type BatteryState = 'charging' | 'discharging' | 'idle'

export interface SimulationModel {
  site:Site
  source:SourceKind
  /** False when the site's own dataset source is switched off: figures below then describe that scenario. */
  sourceOnline:boolean
  /** Engine result for the site (for the scenario site when its source is off). */
  result:SiteResult
  rank:number
  siteCount:number
  capacityKw:number
  communityKw:number
  surplusKw:number
  /** Capacity the dataset does not count as community demand or usable surplus. */
  notCountedKw:number
  itLoadKw:number
  facilityKw:number
  /** Potential surplus minus the IT load the power gate compares it with; negative means a shortfall. */
  remainingKw:number
  hour:number
  hourlyKw:number
  coveredHours:number[]
  hourCovered:boolean
  fibreKm:number
  infrastructureScore:number
  /** Scene-only values. Not GridSight data. */
  illustrative:{ battery:BatteryState; modules:number; generation:number; community:number; potential:number; supply:number; shortfall:boolean }
}

const scenarioSite = (site:Site):Site => ({ ...site, generation_kw:0, surplus_kw:0, profile:site.profile.map(() => 0) })
const clamp01 = (value:number) => Math.max(0, Math.min(1, value))

export function buildSimulation(input:SimulationInput):SimulationModel {
  const base = input.sites ?? allSites
  const dataset = base.find(site => site.id === input.siteId) ?? base[0]
  const source = datasetSource(dataset)
  const sourceOnline = input.sources[source]
  const site = sourceOnline ? dataset : scenarioSite(dataset)
  const pool = sourceOnline ? base : base.map(candidate => candidate.id === site.id ? site : candidate)
  const { weights, mode, maxPopDensity } = input.settings
  const ranked = rankSites(pool, input.itLoadKw, weights, mode, maxPopDensity)
  const index = ranked.findIndex(result => result.site.id === site.id)
  const result = ranked[index]
  const hours = coveredHours(site, input.itLoadKw)
  const hour = ((Math.round(input.hour) % 24) + 24) % 24
  const hourlyKw = site.profile[hour] ?? 0
  const hourCovered = hours.includes(hour)
  const remainingKw = site.surplus_kw - input.itLoadKw
  const peak = Math.max(1, ...dataset.profile)
  const capacity = Math.max(1, dataset.generation_kw)
  // Storage is not in GridSight's data: the scene only signals when an hour has spare modelled generation (charge)
  // or does not cover community demand plus the IT load (storage would have to discharge, capacity unknown).
  const spareThisHour = hourlyKw > site.community_demand_kw + input.itLoadKw
  const battery:BatteryState = !hourCovered ? 'discharging' : spareThisHour ? 'charging' : 'idle'
  return {
    site:dataset, source, sourceOnline, result,
    rank:index + 1, siteCount:ranked.length,
    capacityKw:site.generation_kw, communityKw:site.community_demand_kw, surplusKw:site.surplus_kw,
    notCountedKw:Math.max(0, site.generation_kw - site.community_demand_kw - site.surplus_kw),
    itLoadKw:input.itLoadKw, facilityKw:facilityDemand(input.itLoadKw), remainingKw,
    hour, hourlyKw, coveredHours:hours, hourCovered,
    fibreKm:site.fibre_km, infrastructureScore:result.infrastructure,
    illustrative:{
      battery,
      modules:Math.max(1, Math.min(5, Math.ceil(input.itLoadKw / (TARGET_LOAD_CONTROL.max / 5)))),
      generation:sourceOnline ? clamp01(hourlyKw / peak) : 0,
      community:sourceOnline ? clamp01(site.community_demand_kw / capacity) : 0,
      potential:clamp01(site.surplus_kw / capacity),
      supply:clamp01(Math.min(input.itLoadKw, site.surplus_kw) / capacity),
      shortfall:remainingKw < 0
    }
  }
}

/** Contiguous "08:00–15:00" style ranges for a sorted list of hours. */
export function hourRangeLabel(hours:number[]):string {
  if (!hours.length) return 'none'
  const ranges:[number, number][] = []
  for (const h of hours) { const last = ranges[ranges.length - 1]; if (last && h === last[1] + 1) last[1] = h; else ranges.push([h, h]) }
  const fmt = (h:number) => `${String(h).padStart(2, '0')}:00`
  return ranges.map(([a, b]) => a === b ? fmt(a) : `${fmt(a)}–${fmt(b)}`).join(', ')
}

export const formatKw = (kw:number) => `${Math.round(kw).toLocaleString('en-GB')} kW`
export const hourLabel = (hour:number) => `${String(hour).padStart(2, '0')}:00`
