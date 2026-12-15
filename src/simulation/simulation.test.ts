import { describe, expect, it } from 'vitest'
import { sites } from '../data/sites'
import { coveredHours } from '../lib/analysis'
import { DEFAULT_SETTINGS, type DashboardSettings } from '../lib/dashboard'
import { evaluateFeasibility } from '../lib/feasibility'
import { facilityDemand, rankSites } from '../lib/scoring'
import { buildSimulation, datasetSource, hourRangeLabel, type SourceToggles } from './model'

const ON:SourceToggles = { solar:true, hydro:true, geothermal:true }
const run = (siteId:string, itLoadKw:number, extra:Partial<{ hour:number; sources:SourceToggles; settings:DashboardSettings }> = {}) =>
  buildSimulation({ siteId, itLoadKw, hour:extra.hour ?? 12, sources:extra.sources ?? ON, settings:extra.settings ?? DEFAULT_SETTINGS })

describe('3D simulation data layer', () => {
  it('identifies each site’s generation source from its dataset profile', () => {
    expect(Object.fromEntries(sites.map(site => [site.id, datasetSource(site)]))).toEqual({ gitugu:'hydro', ruiru:'solar', nanyuki:'solar', lodwar:'solar', kericho:'hydro', olkaria:'geothermal' })
  })

  it('reports dataset figures and engine results unchanged for every site, load and lens', () => {
    const lenses:DashboardSettings[] = [DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, mode:'investment', maxPopDensity:1200 }]
    for (const settings of lenses) for (const site of sites) for (const load of [100, 300, 600, 1500, 5000]) {
      const model = run(site.id, load, { settings })
      const ranked = rankSites(sites, load, settings.weights, settings.mode, settings.maxPopDensity)
      expect(model.capacityKw).toBe(site.generation_kw)
      expect(model.communityKw).toBe(site.community_demand_kw)
      expect(model.surplusKw).toBe(site.surplus_kw)
      expect(model.fibreKm).toBe(site.fibre_km)
      expect(model.facilityKw).toBe(facilityDemand(load))
      expect(model.remainingKw).toBe(site.surplus_kw - load)
      expect(model.result).toEqual(ranked.find(result => result.site.id === site.id))
      expect(model.rank).toBe(ranked.findIndex(result => result.site.id === site.id) + 1)
      expect(model.result.feasibility).toEqual(evaluateFeasibility(site, load, settings.maxPopDensity))
      expect(model.coveredHours).toEqual(coveredHours(site, load))
    }
  })

  it('updates feasibility from the engine when compute demand changes', () => {
    expect(run('gitugu', 400).result.feasible).toBe(true)
    const over = run('gitugu', 500)
    expect(over.result.feasible).toBe(false)
    expect(over.result.feasibility.failsPower).toBe(true)
    expect(over.remainingKw).toBe(-80)
    expect(over.illustrative.shortfall).toBe(true)
  })

  it('treats switching off the dataset source as an engine-evaluated scenario and other sources as scene-only', () => {
    const scenario = run('gitugu', 300, { sources:{ ...ON, hydro:false } })
    expect(scenario.sourceOnline).toBe(false)
    expect(scenario.capacityKw).toBe(0)
    expect(scenario.surplusKw).toBe(0)
    expect(scenario.result.feasibility.failsPower).toBe(true)
    expect(scenario.site).toBe(sites.find(site => site.id === 'gitugu'))
    expect(run('gitugu', 300, { sources:{ ...ON, solar:false } })).toEqual(run('gitugu', 300))
    expect(run('lodwar', 300, { sources:{ ...ON, hydro:false } })).toEqual(run('lodwar', 300))
  })

  it('reads the hourly profile through the engine’s covered hours and keeps scene values bounded', () => {
    for (const site of sites) for (const hour of [0, 6, 12, 18, 23]) for (const load of [100, 2500, 5000]) {
      const model = run(site.id, load, { hour })
      expect(model.hourlyKw).toBe(site.profile[hour])
      expect(model.hourCovered).toBe(coveredHours(site, load).includes(hour))
      expect(model.illustrative.battery === 'discharging').toBe(!model.hourCovered)
      for (const value of [model.illustrative.generation, model.illustrative.community, model.illustrative.potential, model.illustrative.supply]) { expect(value).toBeGreaterThanOrEqual(0); expect(value).toBeLessThanOrEqual(1) }
      expect(model.illustrative.modules).toBeGreaterThanOrEqual(1); expect(model.illustrative.modules).toBeLessThanOrEqual(5)
    }
    expect(run('lodwar', 300, { hour:22 }).illustrative.battery).toBe('discharging')
    expect(run('lodwar', 100, { hour:12 }).illustrative.battery).toBe('charging')
  })

  it('formats covered hours as ranges', () => {
    expect(hourRangeLabel([8, 9, 10, 15])).toBe('08:00–10:00, 15:00')
    expect(hourRangeLabel([])).toBe('none')
  })

  it('does not re-implement gates or scoring inside the simulation module', () => {
    const sources = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./**/*.test.ts'], { query:'?raw', import:'default', eager:true }) as Record<string, string>
    expect(Object.keys(sources).length).toBeGreaterThan(10)
    for (const [file, source] of Object.entries(sources)) {
      expect(source, file).not.toMatch(/surplus_kw\s*[<>]=?|slope_deg\s*[<>]|population_density_km2\s*[<>]|\*\s*PUE\b|modeFit|MAX_SLOPE_DEG|normaliseWeights/)
      expect(source, file).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|api[_-]?key|anthropic|openai/i)
    }
  })
})
