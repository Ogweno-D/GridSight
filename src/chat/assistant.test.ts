/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import { sites } from '../data/sites'
import { coveredHours, runDecisionAgent } from '../lib/analysis'
import { DEFAULT_SETTINGS, DENSITY_CAP_CONTROL, MARKER_GREEN_ABOVE, TARGET_LOAD_CONTROL, WEIGHT_CONTROL, type DashboardSettings } from '../lib/dashboard'
import { MAX_SLOPE_DEG, evaluateFeasibility } from '../lib/feasibility'
import { DENSITY_BANDS, ELEVATION_FULL_MARKS_M, PUE, SCORE_FACTORS, facilityDemand, rankSites } from '../lib/scoring'
import { snapLoad } from './commands'
import { hourRanges } from './format'
import { gateFix, largestPassingLoad, simulate } from './knowledge'
import { createLocalProvider } from './localProvider'
import type { ChatReply, DashboardSnapshot, ReplyBlock } from './types'

const snapshotFor = (overrides:Partial<DashboardSettings> = {}, selectedSiteId = 'gitugu'):DashboardSnapshot => {
  const settings = { ...DEFAULT_SETTINGS, ...overrides, weights:{ ...DEFAULT_SETTINGS.weights, ...overrides.weights } }
  const ranked = rankSites(sites, settings.targetLoadKw, settings.weights, settings.mode, settings.maxPopDensity)
  return { settings, sites, ranked, selectedSiteId, runnerUpSiteId: ranked[1]?.site.id }
}
const blockText = (block:ReplyBlock):string => {
  switch (block.kind) {
    case 'heading': return `${block.text} ${block.sub ?? ''}`
    case 'text': case 'note': return block.text
    case 'bullets': return block.items.join(' ')
    case 'checks': return block.items.map(item => `${item.label} ${item.passes ? 'Pass' : 'Fail'} ${item.detail}`).join(' ')
    case 'facts': return block.items.map(item => `${item.label} ${item.value}`).join(' ')
    case 'table': return `${block.columns.join(' ')} ${block.rows.map(row => `${row.label} ${row.values.join(' ')}`).join(' ')}`
  }
}
const text = (reply:ChatReply) => [...reply.blocks.map(blockText), ...(reply.actions ?? []).map(action => action.label)].join(' ')
const ask = async (message:string, snapshot = snapshotFor(), provider = createLocalProvider()) => provider.respond({ message, history:[], snapshot })
const isFallback = (reply:ChatReply) => text(reply).includes('I’m not sure how to answer')

/** Every number an answer may legitimately contain: data, engine output, settings, documented constants and engine-derived slider values. */
function allowedNumbers(snapshots:DashboardSnapshot[], question:string) {
  const allowed = new Set<number>()
  const add = (value:number) => { for (const v of [value, Math.abs(value), Number(value.toFixed(1)), Number(value.toFixed(0)), Number(value.toFixed(3))]) allowed.add(v) }
  for (let n = 0; n <= 24; n++) add(n)
  ;[PUE, facilityDemand(100), MAX_SLOPE_DEG, ELEVATION_FULL_MARKS_M, MARKER_GREEN_ABOVE, ...Object.values(DENSITY_BANDS), ...[TARGET_LOAD_CONTROL, DENSITY_CAP_CONTROL, WEIGHT_CONTROL].flatMap(c => [c.min, c.max, c.step])].forEach(add)
  for (const match of question.matchAll(/\d+(?:\.\d+)?/g)) add(Number(match[0]))
  for (const snapshot of snapshots) {
    const { settings } = snapshot
    ;[settings.targetLoadKw, settings.maxPopDensity, ...Object.values(settings.weights), facilityDemand(settings.targetLoadKw), snapLoad(settings.targetLoadKw * 2), snapLoad(settings.targetLoadKw / 2)].forEach(add)
    for (const result of snapshot.ranked) {
      const { site } = result
      Object.values(site).forEach(value => { if (typeof value === 'number') add(value) })
      site.profile.forEach(add); add(site.modeFit.surplus); add(site.modeFit.investment)
      ;[result.score, result.density, result.breakdown.blended, result.breakdown.lensFit, ...SCORE_FACTORS.flatMap(f => [result[f], result.breakdown.contributions[f], Math.round(result.breakdown.shares[f] * 100)])].forEach(add)
      add(site.surplus_kw - settings.targetLoadKw)
      for (const check of result.feasibility.checks) { const fix = gateFix(snapshot, result, check.id); if (fix) add(fix.value) }
      const largest = largestPassingLoad(snapshot, site); if (largest !== null) add(largest)
      for (const other of snapshot.ranked) for (const f of SCORE_FACTORS) add(result.breakdown.contributions[f] - other.breakdown.contributions[f])
    }
  }
  return allowed
}
const numbersIn = (value:string) => [...value.replace(/(\d),(?=\d{3})/g, '$1').matchAll(/\d+(?:\.\d+)?/g)].map(match => Number(match[0]))

describe('engine extensions are additive', () => {
  it('exposes per-gate checks that mirror the existing fail flags', () => {
    for (const target of [100, 300, 420, 600, 5000]) for (const cap of [500, 3500, 3800]) for (const site of sites) {
      const feasibility = evaluateFeasibility(site, target, cap)
      expect(feasibility.checks.map(check => !check.passes)).toEqual([feasibility.failsPower, feasibility.failsSlope, feasibility.failsDensity])
    }
  })
  it('keeps the dashboard scores users see today (both lenses, default settings)', () => {
    const scores = (mode:'surplus' | 'investment') => Object.fromEntries(rankSites(sites, 300, DEFAULT_SETTINGS.weights, mode, 3500).map(r => [r.site.id, r.score]))
    expect(scores('surplus')).toEqual({ gitugu:74.3, lodwar:67.7, nanyuki:66.5, kericho:63, olkaria:60.1, ruiru:42.7 })
    expect(scores('investment')).toEqual({ lodwar:67.7, nanyuki:63.5, kericho:56.3, gitugu:55.7, olkaria:68.9, ruiru:56.1 })
  })
  it('reports a score breakdown that rebuilds the engine score', () => {
    for (const result of rankSites(sites, 300, { renewable:10, neglect:5, jobs:80, infrastructure:33, topography:1 }, 'surplus', 3500)) {
      const sum = SCORE_FACTORS.reduce((total, f) => total + result.breakdown.contributions[f], 0)
      expect(sum).toBeCloseTo(result.breakdown.blended, 10)
      expect(Number((result.breakdown.blended * result.breakdown.lensFit / 100).toFixed(1))).toBe(result.score)
    }
  })
  it('keeps Decision Agent text in step with the exported hour helper', () => {
    const ranked = rankSites(sites, 300, DEFAULT_SETTINGS.weights, 'surplus', 3500)
    const gitugu = ranked.find(r => r.site.id === 'gitugu')!
    expect(coveredHours(gitugu.site, 300)).toEqual([8, 9, 10, 11, 12, 13, 14, 15])
    expect(runDecisionAgent(gitugu, ranked[1], DEFAULT_SETTINGS.weights, 300, 3500).schedule).toContain('08:00, 09:00')
  })
})

describe('assistant answers are grounded in dashboard data', () => {
  const questions = [
    'Is Gitugu suitable?', 'Why does Ruiru fail?', 'How is Gitugu\'s score calculated?', 'How is the score calculated?', 'What is the energy surplus at Lodwar?',
    'What does 300 kW of compute need?', 'How much compute can Nanyuki support?', 'Is the population density OK at Ruiru?', 'What\'s the terrain like at Kericho?',
    'How far is Lodwar from fibre?', 'Compare Gitugu and Ruiru', 'Gitugu vs Nanyuki vs Kericho', 'Which site has the most surplus?', 'Which sites pass?',
    'Why is Lodwar ranked second?', 'Why is Lodwar amber?', 'full analysis for Olkaria', 'What are my settings?', 'When is power available at Kericho?',
    'What does the jobs score mean for Ruiru?', 'Which site is flattest?', 'What is PUE?', 'What are the hard gates?', 'Which is the best site?', 'What data confidence does Lodwar have?'
  ]
  for (const settings of [{}, { targetLoadKw:600, maxPopDensity:4000 }, { mode:'investment' as const, weights:{ renewable:0, neglect:0, jobs:50, infrastructure:10, topography:90 } }]) {
    it(`uses only data, engine and setting values (${JSON.stringify(settings)})`, async () => {
      const snapshot = snapshotFor(settings)
      const provider = createLocalProvider()
      for (const question of questions) {
        const reply = await provider.respond({ message:question, history:[], snapshot })
        expect(isFallback(reply), question).toBe(false)
        const allowed = allowedNumbers([snapshot], question)
        const stray = numbersIn(text(reply)).filter(n => !allowed.has(n))
        expect(stray, `${question} → ${text(reply)}`).toEqual([])
      }
    })
  }
  it('grounds what-if answers in a fresh engine run without touching the dashboard', async () => {
    const snapshot = snapshotFor()
    const reply = await ask('What if the load was 600 kW?', snapshot)
    const after = simulate(snapshot, { targetLoadKw:600 })
    expect(text(reply)).toContain(`New top site: ${after.ranked[0].site.name}`)
    expect(reply.apply).toBeUndefined()
    const stray = numbersIn(text(reply)).filter(n => !allowedNumbers([snapshot, after], '600').has(n))
    expect(stray).toEqual([])
  })
  it('runs weight what-ifs through the engine without applying them', async () => {
    const snapshot = snapshotFor()
    const reply = await ask('What if the jobs weight was 80%?', snapshot)
    const after = simulate(snapshot, { weights:{ ...snapshot.settings.weights, jobs:80 } })
    expect(text(reply)).toContain('jobs & community co-benefits weight 80% (now 15%)')
    expect(text(reply)).toContain(after.ranked[0].site.name)
    expect(reply.apply).toBeUndefined()
    expect(reply.actions?.[0].action).toEqual({ type:'applySettings', settings:{ weights:{ ...snapshot.settings.weights, jobs:80 } } })
  })
  it('quotes the same gate figures as the engine', async () => {
    const reply = await ask('Why does Ruiru fail?')
    expect(text(reply)).toContain('270 kW is 30 kW short of your 300 kW IT load')
    expect(text(reply)).toContain('3,800 people/km² is above your 3,500 people/km² cap')
  })
  it('refuses to guess data GridSight does not hold', async () => {
    for (const question of ['What is the land price at Nanyuki?', 'What is the temperature in Lodwar?', 'How many jobs at Gitugu?', 'What is the latency at Ruiru?']) {
      const reply = await ask(question)
      expect(text(reply)).toMatch(/doesn’t hold/)
      expect(numbersIn(text(reply)).filter(n => n > 100)).toEqual([])
    }
  })
  it('says when a place is not a candidate site instead of answering about another site', async () => {
    for (const question of ['Tell me about Mombasa', 'Is Nairobi suitable?']) expect(text(await ask(question))).toMatch(/couldn’t find/)
  })
  it('does not make investment recommendations', async () => {
    expect(text(await ask('Which site should we invest in?'))).toContain('can’t make an investment recommendation')
  })
})

describe('assistant understands dashboard context', () => {
  it('treats “this site” as the dashboard selection and pronouns as the last site discussed', async () => {
    const provider = createLocalProvider()
    const snapshot = snapshotFor({}, 'kericho')
    expect(text(await ask('Is this site suitable?', snapshot, provider))).toContain('Kericho Small-Hydro & Tea Belt')
    await ask('Tell me about Olkaria', snapshot, provider)
    expect(text(await ask('Why does it fail?', snapshot, provider))).toContain('14° is steeper than the 12° limit')
  })
  it('carries the topic into “what about …” follow-ups', async () => {
    const provider = createLocalProvider()
    await ask('Why does Ruiru fail?', snapshotFor(), provider)
    expect(blockText((await ask('What about Olkaria?', snapshotFor(), provider)).blocks[0])).toContain('Hard gates: Olkaria')
  })
  it('does not carry the previous topic into an explicit new request', async () => {
    const provider = createLocalProvider()
    await ask('How is Ruiru\'s score calculated?', snapshotFor(), provider)
    expect(blockText((await ask('Explain Ruiru Peri-Urban Hub in plain language', snapshotFor(), provider)).blocks[0])).toContain('Ruiru Peri-Urban Hub Kiambu')
    expect(blockText((await ask('Olkaria?', snapshotFor(), provider)).blocks[0])).toContain('Olkaria Geothermal Edge Zone')
  })
  it('explains pass-first ranking when a failing site has the higher score', async () => {
    const reply = await ask('Why is Olkaria ranked below Lodwar?', snapshotFor({ mode:'investment' }))
    expect(text(reply)).toContain('passes every hard gate')
    expect(text(reply)).toContain('even though Olkaria Geothermal Edge Zone has the higher score (68.9 vs 67.7)')
  })
  it('answers from whatever settings the dashboard currently has', async () => {
    expect(text(await ask('Which sites pass?', snapshotFor({ targetLoadKw:600 })))).toContain('2 of 6 sites pass')
    expect(text(await ask('Which sites pass?', snapshotFor()))).toContain('4 of 6 sites pass')
  })
  it('only suggests follow-ups it can answer', async () => {
    const snapshot = snapshotFor()
    const seen = new Set<string>()
    let queue = ['hi', 'Why does Ruiru fail?', 'Compare Gitugu and Lodwar', 'What is the energy surplus at Nanyuki?', 'Which sites pass?', 'Is the density OK at Ruiru?', 'What if the load was 600 kW?', 'What are my settings?']
    for (let round = 0; round < 3; round++) {
      const next:string[] = []
      for (const question of queue) {
        if (seen.has(question)) continue
        seen.add(question)
        const reply = await ask(question, snapshot)
        expect(isFallback(reply), question).toBe(false)
        next.push(...(reply.suggestions ?? []))
      }
      queue = next
    }
    expect(seen.size).toBeGreaterThan(20)
  })
  it('never mutates the dashboard snapshot', async () => {
    const snapshot = snapshotFor()
    const before = JSON.stringify(snapshot)
    for (const question of ['set the load to 900 kW', 'Why does Ruiru fail?', 'What if the cap were 4000?', 'reset weights', 'select Lodwar']) await ask(question, snapshot)
    expect(JSON.stringify(snapshot)).toBe(before)
  })
})

describe('assistant drives the dashboard only through explicit, reversible actions', () => {
  it('snaps commands to what the sliders can show and offers undo', async () => {
    const reply = await ask('set the load to 650 kW')
    expect(reply.apply).toEqual([{ type:'setTargetLoad', kw:700 }])
    expect(text(reply)).toContain('you asked for 650 kW')
    expect(reply.actions?.find(action => action.label === 'Undo')?.action).toEqual({ type:'applySettings', settings:DEFAULT_SETTINGS, reason:'undo' })
  })
  it('handles relative, unit and weight commands', async () => {
    expect((await ask('increase the load by 1 MW')).apply).toEqual([{ type:'setTargetLoad', kw:1300 }])
    expect((await ask('lower the density cap by 500')).apply).toEqual([{ type:'setMaxPopDensity', value:3000 }])
    expect((await ask('set jobs weight to 140%')).apply).toEqual([{ type:'setWeights', weights:{ ...DEFAULT_SETTINGS.weights, jobs:100 } }])
    expect((await ask('switch to new investment sites')).apply).toEqual([{ type:'setMode', mode:'investment' }])
    expect((await ask('select Lodwar')).apply).toEqual([{ type:'selectSite', siteId:'lodwar' }])
  })
  it('undoes the last change on request', async () => {
    const provider = createLocalProvider()
    await ask('set the load to 900 kW', snapshotFor(), provider)
    const undo = await ask('undo', snapshotFor({ targetLoadKw:900 }), provider)
    expect(undo.apply).toEqual([{ type:'applySettings', settings:DEFAULT_SETTINGS, reason:'undo' }])
    expect(text(undo)).toContain('Undid the last change')
  })
  it('does not treat questions as commands', async () => {
    for (const question of ['What is the load?', 'How do I reset the weights?', 'Would Gitugu pass at 500 kW?', 'Show me Ruiru\'s surplus']) expect((await ask(question)).apply).toBeUndefined()
  })
  it('offers gate fixes that the engine confirms are the nearest passing slider values', () => {
    const snapshot = snapshotFor({ targetLoadKw:600, maxPopDensity:3000 })
    for (const result of snapshot.ranked) for (const check of result.feasibility.checks.filter(c => !c.passes)) {
      const fix = gateFix(snapshot, result, check.id)
      if (check.id === 'slope') { expect(fix).toBeNull(); continue }
      expect(fix).not.toBeNull()
      const target = fix!.setting === 'targetLoadKw' ? fix!.value : snapshot.settings.targetLoadKw
      const cap = fix!.setting === 'maxPopDensity' ? fix!.value : snapshot.settings.maxPopDensity
      const passes = (t:number, c:number) => evaluateFeasibility(result.site, t, c).checks.find(g => g.id === check.id)!.passes
      expect(passes(target, cap)).toBe(true)
      if (fix!.setting === 'targetLoadKw') expect(passes(target + TARGET_LOAD_CONTROL.step, cap) && target + TARGET_LOAD_CONTROL.step < snapshot.settings.targetLoadKw).toBe(false)
      else expect(passes(target, cap - DENSITY_CAP_CONTROL.step) && cap - DENSITY_CAP_CONTROL.step > snapshot.settings.maxPopDensity).toBe(false)
    }
  })
})

describe('presentation helpers', () => {
  it('formats modelled hours as readable ranges, including overnight runs', () => {
    expect(hourRanges([8, 9, 10, 11])).toBe('08:00–12:00')
    expect(hourRanges([0, 1, 2, 22, 23])).toBe('22:00–03:00')
    expect(hourRanges([5, 7])).toBe('05:00–06:00, 07:00–08:00')
    expect(hourRanges([])).toBe('none')
  })
})

describe('no external AI dependency, network call or secret in the frontend', () => {
  const sources = import.meta.glob(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts'], { query:'?raw', import:'default', eager:true }) as Record<string, string>
  it('ships no Anthropic/LLM SDK dependency', () => {
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    expect(deps.filter(name => /anthropic|openai|langchain|claude/i.test(name))).toEqual([])
  })
  it('makes no network calls and holds no API keys', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(15)
    for (const [file, source] of Object.entries(sources)) expect(source, file).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|api[_-]?key|anthropic|openai|sk-[a-z0-9]{8,}/i)
  })
  it('keeps gate and score formulas out of the chat module', () => {
    const chat = Object.entries(sources).filter(([file]) => file.startsWith('./') || file.startsWith('../chat/'))
    expect(chat.length).toBeGreaterThan(5)
    for (const [file, source] of chat) expect(source, file).not.toMatch(/surplus_kw\s*[<>]|slope_deg\s*[<>]|population_density_km2\s*[<>]|\*\s*PUE|PUE\s*\*|modeFit|renewable_pct\s*\*|fibre_km\s*\*|unserved_grid_score\s*\*|\b(0?\.35|0?\.3)\s*\+/)
  })
})
