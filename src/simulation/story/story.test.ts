import { describe, expect, it } from 'vitest'
import { sites } from '../../data/sites'
import { DEFAULT_SETTINGS, TARGET_LOAD_CONTROL, type DashboardSettings } from '../../lib/dashboard'
import { rankSites } from '../../lib/scoring'
import { buildSimulation, formatKw, hourRangeLabel, type SourceToggles } from '../model'
import { BEATS, SCENE_ORDER, beatAt, buildStory, narrationSeconds, type StoryPlan } from './script'

const ON:SourceToggles = { solar:true, hydro:true, geothermal:true }
const setup = (siteId:string, itLoadKw:number, settings:DashboardSettings = DEFAULT_SETTINGS, sources = ON) => {
  const model = buildSimulation({ siteId, itLoadKw, hour:12, sources, settings })
  return { model, plan:buildStory(model, settings, sources) }
}
const LENSES:DashboardSettings[] = [DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, mode:'investment', maxPopDensity:1200 }, { ...DEFAULT_SETTINGS, maxPopDensity:6000 }]
const LOADS = [100, 300, 500, 700, 1500, 5000]
const allText = (plan:StoryPlan) => plan.scenes.flatMap(scene => [scene.title, scene.notice ?? '', ...scene.beats.flatMap(b => [b.caption, b.narration, ...b.facts.flatMap(f => [f.label, f.value])])]).join(' \n ')
const beatIds = (plan:StoryPlan) => plan.scenes.flatMap(scene => scene.beats.map(b => b.id as string))

describe('See GridSight in Action: story script', () => {
  it('always tells seven connected scenes in order, with beats inside each scene', () => {
    const ids = Object.values(BEATS).flat()
    expect(new Set(ids).size, 'beat ids must be unique: the director keys camera shots and props on them').toBe(ids.length)
    for (const site of sites) for (const load of LOADS) {
      const { plan } = setup(site.id, load)
      expect(plan.scenes.map(scene => scene.id)).toEqual(SCENE_ORDER)
      for (const scene of plan.scenes) {
        expect(scene.beats[0].at).toBe(0)
        scene.beats.forEach((b, i) => { expect(b.at).toBeLessThan(scene.duration); if (i) expect(b.at).toBeGreaterThan(scene.beats[i - 1].at) })
        expect(beatAt(scene, scene.duration)).toBe(scene.beats[scene.beats.length - 1])
      }
    }
  })

  it('branches on the engine’s verdict and never builds, runs or credits benefits to a failing site', () => {
    const viableOnly = new Set<string>([...BEATS.buildViable, ...BEATS.operateViable, ...BEATS.benefitsViable])
    let blocked = 0, viable = 0
    for (const settings of LENSES) for (const site of sites) for (const load of LOADS) {
      const { model, plan } = setup(site.id, load, settings)
      expect(plan.verdict).toBe(model.result.feasible ? 'viable' : 'blocked')
      expect(plan.failing).toEqual(model.result.feasibility.checks.filter(check => !check.passes).map(check => check.id))
      expect(plan.steps.find(step => step.id === 'verdict')?.status).toBe(model.result.feasible ? 'pass' : 'fail')
      for (const id of ['power', 'density', 'slope'] as const) {
        const check = model.result.feasibility.checks.find(c => c.id === id)!
        expect(plan.steps.find(step => step.id === (id === 'power' ? 'power-gate' : id))?.status).toBe(check.passes ? 'pass' : 'fail')
      }
      const ids = beatIds(plan)
      if (model.result.feasible) { viable++; expect(ids.filter(id => viableOnly.has(id))).toHaveLength(viableOnly.size) }
      else {
        blocked++
        expect(ids.some(id => viableOnly.has(id))).toBe(false)
        expect(plan.scenes[3].title).toBe('Implementation on hold')
        expect(allText(plan)).not.toMatch(/lifted in|power up|Potential jobs|new customer/i)
      }
    }
    expect(blocked).toBeGreaterThan(10); expect(viable).toBeGreaterThan(10)
  })

  it('shows the population-density gate failing for Ruiru under the default cap', () => {
    const { plan } = setup('ruiru', 100)
    expect(plan.verdict).toBe('blocked')
    expect(plan.failing).toEqual(['density'])
    const density = plan.scenes[2].beats.find(b => b.id === 'density')!
    expect(density.status).toBe('fail')
    expect(density.caption).toContain('3,800 people/km²')
    expect(density.caption).toContain('3,500 people/km²')
    expect(plan.scenes[3].beats.find(b => b.id === 'why')?.caption).toContain('above the 3,500 people/km² cap')
  })

  it('uses dataset and engine figures unchanged', () => {
    for (const site of sites) for (const load of [300, 700]) {
      const { model, plan } = setup(site.id, load)
      const text = allText(plan)
      for (const figure of [formatKw(model.capacityKw), formatKw(model.communityKw), formatKw(model.surplusKw), formatKw(model.itLoadKw), formatKw(model.facilityKw), hourRangeLabel(model.coveredHours), `${model.fibreKm} km`])
        expect(text, `${site.id} ${load} ${figure}`).toContain(figure)
      expect(text).toContain(`#${model.rank} of ${model.siteCount} · ${model.result.score}/100`)
      const split = plan.scenes[1].beats.find(b => b.id === 'split')!
      expect(split.facts.map(f => f.value)).toEqual([formatKw(model.capacityKw), formatKw(model.communityKw), formatKw(model.notCountedKw), formatKw(model.surplusKw)])
    }
    // Gitugu at 300 kW (the dashboard default): passes, rank 1, 74.3/100, 120 kW left.
    const { plan } = setup('gitugu', 300)
    expect(plan.verdict).toBe('viable')
    expect(allText(plan)).toContain('#1 of 6 · 74.3/100')
    expect(plan.summary.find(f => f.label === 'Remaining potential surplus')?.value).toBe('120 kW')
  })

  it('suggests only engine-backed alternatives for a failing site', () => {
    for (const site of sites) for (const load of LOADS) {
      const { model, plan } = setup(site.id, load)
      if (plan.verdict === 'viable') { expect(plan.maxPassingLoadKw).toBeNull(); expect(plan.suggestion).toBeNull(); continue }
      if (plan.maxPassingLoadKw !== null) {
        expect(buildSimulation({ siteId:site.id, itLoadKw:plan.maxPassingLoadKw, hour:12, sources:ON, settings:DEFAULT_SETTINGS }).result.feasible).toBe(true)
        const next = plan.maxPassingLoadKw + TARGET_LOAD_CONTROL.step
        if (next <= TARGET_LOAD_CONTROL.max) expect(buildSimulation({ siteId:site.id, itLoadKw:next, hour:12, sources:ON, settings:DEFAULT_SETTINGS }).result.feasible).toBe(false)
      }
      const passing = rankSites(sites, load, DEFAULT_SETTINGS.weights, DEFAULT_SETTINGS.mode, DEFAULT_SETTINGS.maxPopDensity).filter(r => r.feasible && r.site.id !== site.id)
      expect(plan.suggestion?.siteId ?? null).toBe(passing[0]?.site.id ?? null)
      expect(model.result.feasible).toBe(false)
    }
    expect(setup('lodwar', 700).plan.maxPassingLoadKw).toBe(600)
    expect(setup('olkaria', 300).plan.maxPassingLoadKw).toBeNull() // slope fails at any load
  })

  it('treats switching off the site’s own source as a blocked scenario', () => {
    const { plan } = setup('gitugu', 300, DEFAULT_SETTINGS, { ...ON, hydro:false })
    expect(plan.verdict).toBe('blocked')
    expect(plan.failing).toContain('power')
    expect(plan.maxPassingLoadKw).toBeNull()
    expect(plan.scenes[0].beats[2].facts[0].tag).toBe('scenario')
  })

  it('marks the implementation and community scenes as illustrative or potential, with no promises', () => {
    const promise = /\bwill\b|guarantee|free electricity|cheaper|lower prices|for everyone|will create/i
    for (const site of sites) for (const load of LOADS) {
      const { plan } = setup(site.id, load)
      const text = allText(plan).replace(/not guaranteed|No jobs are guaranteed/g, '')
      expect(text).not.toMatch(promise)
      if (plan.verdict !== 'viable') continue
      expect(plan.scenes[3].notice).toMatch(/illustrative/i); expect(plan.scenes[3].notice).toMatch(/nothing here has been built/i)
      expect(plan.scenes[5].notice).toMatch(/not commitments or verified outcomes/i)
      for (const b of plan.scenes[5].beats) {
        expect(b.facts.some(f => f.tag === 'potential' || f.tag === 'illustrative' || f.label === 'Direct benefits on record'), b.id).toBe(true)
        expect(`${b.caption} ${b.narration}`, b.id).toMatch(/\b(could|potential|possible|possibly|only where|if)\b/i)
      }
      expect(plan.summary.find(f => f.label === 'Direct benefits on record')?.value).toBe('None')
    }
  })

  it('gives each beat time for its narration to be read aloud, within a watchable length', () => {
    for (const site of sites) for (const load of LOADS) {
      const { plan } = setup(site.id, load)
      for (const scene of plan.scenes) scene.beats.forEach((b, i) => {
        const length = (scene.beats[i + 1]?.at ?? scene.duration) - b.at
        expect(length, `${site.id} ${load} kW ${b.id}`).toBeGreaterThanOrEqual(Math.min(9.5, narrationSeconds(b.narration)) - .25)
      })
      const total = plan.scenes.reduce((sum, scene) => sum + scene.duration, 0)
      expect(total, `${site.id} ${load} kW`).toBeLessThan(5 * 60)
    }
  })
})
