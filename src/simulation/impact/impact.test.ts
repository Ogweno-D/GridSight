import { describe, expect, it } from 'vitest'
import { sites } from '../../data/sites'
import { DEFAULT_SETTINGS, type DashboardSettings } from '../../lib/dashboard'
import { buildSimulation, formatKw, type SourceKind, type SourceToggles } from '../model'
import { BENEFITS, HOTSPOTS, HOTSPOT_ORDER, ILLUSTRATIVE_SCENE, buildImpact, hotspotAnchor, hotspotAt, type HotspotId } from './benefits'

const ON:SourceToggles = { solar:true, hydro:true, geothermal:true }
const run = (siteId:string, itLoadKw:number, sources = ON, settings:DashboardSettings = DEFAULT_SETTINGS) => buildSimulation({ siteId, itLoadKw, hour:12, sources, settings })
const LOADS = [100, 300, 500, 700, 1500, 5000]
const LENSES:DashboardSettings[] = [DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, mode:'investment', maxPopDensity:1200 }]

describe('Community Impact', () => {
  it('never reports a direct benefit: GridSight holds no agreements for any site', () => {
    for (const settings of LENSES) for (const site of sites) for (const load of LOADS) {
      const { counts } = buildImpact(run(site.id, load, ON, settings))
      expect(counts.direct).toBe(0)
      expect(counts.illustrative).toBe(ILLUSTRATIVE_SCENE.length)
      expect(counts.potential + counts.onHold).toBe(BENEFITS.length)
    }
  })

  it('opens potential benefits only when the existing engine passes the site, and holds them otherwise', () => {
    for (const settings of LENSES) for (const site of sites) for (const load of LOADS) {
      const model = run(site.id, load, ON, settings)
      const impact = buildImpact(model)
      expect(impact.screenPasses).toBe(model.result.feasible)
      expect(impact.counts.potential).toBe(model.result.feasible ? BENEFITS.length : 0)
      for (const status of Object.values(impact.status)) expect(status.state).toBe(model.result.feasible ? 'potential' : 'onHold')
    }
    // Gitugu: 420 kW potential surplus. 400 kW passes; 500 kW fails the power gate.
    expect(buildImpact(run('gitugu', 400)).status.energy.note).toContain('leaving 20 kW')
    const over = buildImpact(run('gitugu', 500))
    expect(over.status.energy.state).toBe('onHold')
    expect(over.status.energy.note).toContain('never makes up the difference from community demand')
  })

  it('treats switching off the site’s own source as an engine scenario with everything on hold', () => {
    const impact = buildImpact(run('gitugu', 300, { ...ON, hydro:false }))
    expect(impact.screenPasses).toBe(false)
    expect(impact.counts.onHold).toBe(BENEFITS.length)
    expect(impact.communityFirst).toContain('switched off')
  })

  it('shows dataset and engine figures unchanged, and says when GridSight holds no data', () => {
    for (const site of sites) for (const load of LOADS) {
      const model = run(site.id, load)
      const { facts, hotspotFacts, communityFirst } = buildImpact(model)
      const value = (list:{ label:string; value:string }[], label:string) => list.find(fact => fact.label === label)?.value
      expect(value(facts.energy, 'Community demand')).toBe(formatKw(site.community_demand_kw))
      expect(value(facts.energy, 'Potential surplus')).toBe(formatKw(site.surplus_kw))
      expect(value(facts.energy, 'Requested compute load')).toBe(formatKw(load))
      expect(value(facts.energy, model.remainingKw >= 0 ? 'Remaining potential surplus' : 'Shortfall')).toBe(formatKw(Math.abs(site.surplus_kw - load)))
      expect(value(facts.energy, 'Power gate')).toBe(model.result.feasibility.failsPower ? 'Fails' : 'Passes')
      expect(value(facts.employment, 'Jobs & community co-benefit score')).toBe(`${site.local_jobs_potential}/100`)
      expect(value(facts.employment, 'Facility demand')).toBe(formatKw(model.facilityKw))
      expect(value(facts.infrastructure, 'Distance to fibre')).toBe(`${site.fibre_km} km`)
      expect(value(hotspotFacts.homes, 'Household connection and reliability data')).toBe('Not held')
      expect(value(facts.skills, 'Training partnerships')).toBe('Not held')
      expect(communityFirst).toContain(formatKw(site.community_demand_kw))
      expect(communityFirst).toContain(formatKw(site.surplus_kw))
      for (const list of [...Object.values(facts), ...Object.values(hotspotFacts)]) for (const fact of list) expect(['dataset', 'engine', 'derived', 'input', 'simulated']).toContain(fact.source)
    }
  })

  it('covers all six benefit areas with honest limits and no promises', () => {
    expect(BENEFITS.map(benefit => benefit.letter).join('')).toBe('ABCDEF')
    expect(BENEFITS.map(benefit => benefit.id)).toEqual(['employment', 'business', 'energy', 'infrastructure', 'skills', 'economy'])
    const promise = /\bwill\b|guarantee|free electricity|cheaper|lower prices|for everyone/i
    for (const benefit of BENEFITS) {
      expect(benefit.limits.length).toBeGreaterThan(0)
      expect(HOTSPOTS[benefit.hotspot].id).toBe(benefit.hotspot)
      for (const text of [benefit.summary, benefit.tagline, ...benefit.points]) expect(text, benefit.id).not.toMatch(promise)
    }
    for (const hotspot of Object.values(HOTSPOTS)) {
      expect(hotspot.limits.length).toBeGreaterThan(0)
      if (hotspot.benefit) expect(BENEFITS.some(benefit => benefit.id === hotspot.benefit)).toBe(true)
      for (const text of [hotspot.explanation, hotspot.future]) expect(text, hotspot.id).not.toMatch(promise)
    }
    const limits = [...BENEFITS.flatMap(benefit => benefit.limits), ...Object.values(HOTSPOTS).flatMap(hotspot => hotspot.limits)].join(' ')
    for (const caveat of ['does not supply electricity to homes', 'prices will not necessarily fall', 'Not a job for everyone', 'not automatically available to everyone', 'no improvement is guaranteed', 'does not take power from homes']) expect(limits).toContain(caveat)
  })

  it('maps every pin to its own click zone, and buildings to the right hotspot', () => {
    for (const source of ['solar', 'hydro', 'geothermal'] as SourceKind[]) for (const id of HOTSPOT_ORDER) {
      const { x, z } = hotspotAnchor(id, source)
      expect(hotspotAt(x, z), `${id} (${source})`).toBe(id)
    }
    const points:[number, number, HotspotId | null][] = [
      [-23.5, 9.8, 'school'], [-23.2, 18.2, 'school'], [-11.3, 17.3, 'clinic'], [-9.5, 9, 'shops'], [-11.5, 25.8, 'market'], [-18.4, 28, 'homes'],
      [26, 17.5, 'dataCentre'], [0, -4, 'grid'], [9, 14, 'grid'], [25, -22, 'energy'], [5.7, -25.5, 'energy'], [-22, -25, 'energy'], [39.2, 7.6, 'fibre'], [38, -5, null]
    ]
    for (const [x, z, id] of points) expect(hotspotAt(x, z), `${x},${z}`).toBe(id)
  })

  it('reads the simulation model without changing it', () => {
    const model = run('lodwar', 700)
    const before = JSON.stringify(model)
    buildImpact(model)
    expect(JSON.stringify(model)).toBe(before)
  })
})
