import { describe, expect, it } from 'vitest'
import { sites } from '../../data/sites'
import { DEFAULT_SETTINGS, TARGET_LOAD_CONTROL, controlSteps, type DashboardSettings } from '../../lib/dashboard'
import { buildSimulation, type SourceToggles } from '../model'
import { buildStory, beatAt, type StoryPlan } from '../story/script'
import { dataUriBytes } from './audioEngine'
import { CLIP_DATA } from './narrationData'
import { NARRATION, VOICE_LEAD, VOICE_LINES, VOICE_TAIL, captionAt, captionCues, fitPlanToVoice, lineOnsets, planLineIds, spokenBeat, storyTimeline, voiceLineFor, voiceSeconds, walkthroughVtt, type VoiceLineId } from './voiceover'

const ON:SourceToggles = { solar:true, hydro:true, geothermal:true }
const OFF:SourceToggles = { solar:false, hydro:false, geothermal:false }
const LENSES:DashboardSettings[] = [DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, mode:'investment', maxPopDensity:1200 }, { ...DEFAULT_SETTINGS, maxPopDensity:6000 }, { ...DEFAULT_SETTINGS, maxPopDensity:500 }]
const setup = (siteId:string, itLoadKw:number, settings = DEFAULT_SETTINGS, sources = ON) => {
  const model = buildSimulation({ siteId, itLoadKw, hour:12, sources, settings })
  return { model, plan:buildStory(model, settings, sources) }
}
/** Every combination the walkthrough can be opened with (sites × load steps × lenses × source on/off). */
function* everyPlan() {
  for (const site of sites) for (const load of controlSteps(TARGET_LOAD_CONTROL)) for (const settings of LENSES) for (const sources of [ON, OFF]) yield { ...setup(site.id, load, settings, sources), site, load }
}

describe('Walkthrough narration: honesty and agreement with the engine', () => {
  it('has a spoken line for every beat of every plan, and every line is reachable', () => {
    const used = new Set<VoiceLineId>()
    for (const { plan, model } of everyPlan()) for (const scene of plan.scenes) for (const beat of scene.beats) {
      const id = voiceLineFor(plan, model, scene.id, beat.id)
      expect(id, `${scene.id}/${beat.id}`).not.toBeNull()
      used.add(id!)
    }
    expect([...used].sort()).toEqual(Object.keys(VOICE_LINES).sort())
  })

  it('never says a site passes when the engine says it fails (and vice versa)', () => {
    for (const { plan, model } of everyPlan()) {
      const spoken = plan.scenes.flatMap(scene => scene.beats.map(beat => VOICE_LINES[voiceLineFor(plan, model, scene.id, beat.id)!]))
      const text = spoken.join(' ')
      if (plan.verdict === 'viable') {
        expect(text).toContain('passes every essential check')
        expect(text).not.toMatch(/fails an essential check|does not recommend building|no facility runs here/)
      } else {
        expect(text).toContain('fails an essential check')
        expect(text).not.toMatch(/passes every essential check|computing modules are lifted|could create local jobs/)
      }
      for (const check of model.result.feasibility.checks) {
        const id = voiceLineFor(plan, model, 'analysis', check.id === 'power' ? 'power-gate' : check.id)
        expect(id!.endsWith(check.passes ? '.pass' : '.fail'), `${model.site.id} ${check.id}`).toBe(true)
      }
      if (plan.verdict === 'blocked') expect(voiceLineFor(plan, model, 'build', 'why')).toBe(`build.why.${plan.failing[0]}`)
      if (!model.sourceOnline) expect(voiceLineFor(plan, model, 'energy', 'source')).toBe('energy.source.offline')
      else expect(voiceLineFor(plan, model, 'energy', 'source')).toBe(`energy.source.${model.source}`)
    }
  })

  it('speaks of benefits only as possibilities, names what is not on record, and reads out no figures', () => {
    const lines = Object.values(VOICE_LINES)
    for (const line of lines) {
      expect(line, 'figures belong on screen, sourced and tagged').not.toMatch(/\d/)
      expect(line, 'no promises').not.toMatch(/\bwill (create|bring|provide|deliver|employ|generate)\b|\bguarantee[sd]? (jobs|income|revenue)\b/i)
    }
    const benefits = Object.entries(VOICE_LINES).filter(([id]) => /^benefits\.(jobs|business|skills|infrastructure|revenue|activity)$/.test(id)).map(([, text]) => text)
    expect(benefits.length).toBe(6)
    for (const line of benefits) expect(line).toMatch(/\bcould\b/)
    expect(VOICE_LINES['benefits.jobs']).toMatch(/None are guaranteed/)
    expect(VOICE_LINES['benefits.revenue']).toMatch(/No such agreement exists yet/)
    expect(VOICE_LINES['benefits.activity']).toMatch(/not results/)
    expect(VOICE_LINES['build.prepare']).toMatch(/proposed scenario/)
    expect(VOICE_LINES['energy.surplus']).toMatch(/not a guarantee/)
  })
})

describe('Walkthrough narration: audio files', () => {
  it('has an up-to-date clip for every line (regenerate with scripts/narration if this fails)', () => {
    expect(Object.keys(NARRATION.lines).sort()).toEqual(Object.keys(VOICE_LINES).sort())
    for (const [id, text] of Object.entries(VOICE_LINES)) {
      const clip = NARRATION.lines[id]
      expect(clip.text, `${id}: clip text differs from the script`).toBe(text)
      expect(clip.duration).toBeGreaterThan(1.5)
      expect(clip.duration).toBeLessThan(10)
      // Bundled inline (no runtime fetch), and real MP3 audio: an ID3 tag or an MPEG frame sync at the start.
      // (The production build inlines a data URI; the test runner may resolve the module to the file's path instead.)
      const uri = CLIP_DATA[`./narration/${clip.file}`]
      expect(uri, clip.file).toBeTruthy()
      if (!uri.startsWith('data:')) { expect(uri).toContain(clip.file); continue }
      expect(uri).toMatch(/^data:audio\/mpeg;base64,/)
      const head = new Uint8Array(dataUriBytes(uri)).subarray(0, 3)
      expect(head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33 || (head[0] === 0xFF && (head[1] & 0xE0) === 0xE0), clip.file).toBe(true)
    }
    expect(Object.keys(CLIP_DATA).length, 'no stray clips').toBe(Object.keys(VOICE_LINES).length)
    expect(NARRATION.voice).toMatch(/Kokoro-82M .*Apache-2\.0/)
  })
})

describe('Walkthrough narration: timing', () => {
  it('fits every spoken line inside its beat once paced to the voice, and only ever lengthens beats', () => {
    let stretched = 0, checked = 0
    for (const { plan, model } of everyPlan()) {
      const fitted = fitPlanToVoice(plan, model)
      fitted.scenes.forEach((scene, i) => {
        const original = plan.scenes[i]
        expect(scene.beats.map(b => b.id)).toEqual(original.beats.map(b => b.id))
        expect(scene.duration).toBeGreaterThanOrEqual(original.duration)
        scene.beats.forEach((beat, k) => {
          const length = (scene.beats[k + 1]?.at ?? scene.duration) - beat.at
          const before = (original.beats[k + 1]?.at ?? original.duration) - original.beats[k].at
          expect(length).toBeGreaterThanOrEqual(before - 1e-9)
          const need = voiceSeconds(voiceLineFor(fitted, model, scene.id, beat.id))
          expect(length + 1e-6, `${model.site.id} ${scene.id}/${beat.id}`).toBeGreaterThanOrEqual(need)
          expect(beatAt(scene, beat.at)).toBe(beat)
          checked++
          if (length > before + 1e-9) stretched++
        })
      })
      expect(fitPlanToVoice(fitted, model), 'fitting is idempotent').toBe(fitted)
    }
    // The script was written to the existing pacing: only a few beats need extra time.
    expect(stretched / checked).toBeLessThan(.25)
  })

  it('keeps the default (unvoiced) pacing untouched', () => {
    const { plan } = setup('gitugu', 300)
    const copy = JSON.parse(JSON.stringify(plan)) as StoryPlan
    fitPlanToVoice(plan, setup('gitugu', 300).model)
    expect(plan).toEqual(copy)
  })

  it('adds at most a few seconds to the whole walkthrough', () => {
    for (const site of sites) for (const load of [100, 300, 700, 2000]) {
      const { plan, model } = setup(site.id, load)
      const extra = storyTimeline(fitPlanToVoice(plan, model)).total - storyTimeline(plan).total
      expect(extra).toBeGreaterThanOrEqual(0)
      expect(extra, `${site.id} @ ${load}`).toBeLessThan(15)
    }
  })
})

describe('Walkthrough narration: captions', () => {
  it('splits lines at sentence breaks into cues that cover the clip in order', () => {
    const cues = captionCues('First, energy availability. Is there enough spare energy for the computing load? Here, there is.', 5.6)
    expect(cues.map(c => c.text)).toEqual(['First, energy availability.', 'Is there enough spare energy for the computing load? Here, there is.'])
    expect(cues[0].start).toBe(0)
    expect(cues[cues.length - 1].end).toBeCloseTo(5.6)
    cues.forEach((c, i) => { expect(c.end).toBeGreaterThan(c.start); if (i) expect(c.start).toBeCloseTo(cues[i - 1].end) })
    for (const text of Object.values(VOICE_LINES)) for (const cue of captionCues(text, 5)) expect(cue.text.length).toBeLessThanOrEqual(90)
  })

  it('shows the words being spoken: the caption at any moment is part of that beat’s line', () => {
    const { plan, model } = setup('gitugu', 300)
    const fitted = fitPlanToVoice(plan, model)
    fitted.scenes.forEach((scene, i) => scene.beats.forEach(beat => {
      const spoken = spokenBeat(fitted, model, i, beat)
      const clip = spoken.clip!
      for (const offset of [0, .5, clip.duration / 2, clip.duration - .1]) {
        const caption = captionAt(fitted, model, i, beat.at + VOICE_LEAD + offset)
        expect(spoken.text).toContain(caption)
      }
    }))
  })

  it('exports WebVTT with one cue per caption, in order, offset for the title card', () => {
    const { plan, model } = setup('ruiru', 300)
    const fitted = fitPlanToVoice(plan, model)
    const vtt = walkthroughVtt(fitted, model, 4)
    expect(vtt.startsWith('WEBVTT')).toBe(true)
    const times = [...vtt.matchAll(/(\d\d):(\d\d):(\d\d)\.(\d{3}) --> (\d\d):(\d\d):(\d\d)\.(\d{3})/g)].map(m => [+m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000, +m[5] * 3600 + +m[6] * 60 + +m[7] + +m[8] / 1000])
    expect(times.length).toBeGreaterThan(20)
    expect(times[0][0]).toBeCloseTo(4 + VOICE_LEAD, 2)
    times.forEach(([a, b], i) => { expect(b).toBeGreaterThan(a); if (i) expect(a).toBeGreaterThanOrEqual(times[i - 1][1] - .002) })
    expect(times[times.length - 1][1]).toBeLessThanOrEqual(4 + storyTimeline(fitted).total + .01)
    expect(vtt).toContain('fails an essential check')
  })

  it('preloads exactly the lines a plan can speak', () => {
    const { plan, model } = setup('gitugu', 300)
    const ids = planLineIds(plan, model)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('analysis.verdict.viable')
    expect(ids).not.toContain('analysis.verdict.blocked')
    expect(VOICE_TAIL).toBeGreaterThan(0)
  })

  it('lists when every line starts (used to schedule narration ahead while recording), each inside its own beat', () => {
    for (const [siteId, load] of [['gitugu', 300], ['ruiru', 300], ['gitugu', 500]] as const) {
      const { plan:base, model } = setup(siteId, load)
      const plan = fitPlanToVoice(base, model), { starts } = storyTimeline(plan), onsets = lineOnsets(plan, model)
      expect(onsets.length).toBe(plan.scenes.reduce((n, scene) => n + scene.beats.length, 0))
      onsets.forEach((onset, i) => {
        const scene = plan.scenes[onset.sceneIndex], t = onset.at - starts[onset.sceneIndex]
        expect(beatAt(scene, t).id).toBe(onset.beatId)
        expect(spokenBeat(plan, model, onset.sceneIndex, beatAt(scene, t)).lineId).toBe(onset.lineId)
        if (i) expect(onset.at).toBeGreaterThan(onsets[i - 1].at + voiceSeconds(onsets[i - 1].lineId))
      })
    }
  })
})
