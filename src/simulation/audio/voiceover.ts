// Spoken narration for "See GridSight in Action". Pure (no Web Audio, no DOM) so it can be tested.
//
// The walkthrough's on-screen card carries the exact figures (dataset values and engine results). The voice explains
// what each beat means in plain English, so it never reads out numbers that could go stale. It does follow the
// engine's verdict: every beat that states an outcome has a variant per outcome, chosen from the same SimulationModel
// and StoryPlan the card uses, so the voice can't say a site passes when the engine says it fails. Benefits are always
// "could", never "will", and anything not on record is called out as such.
//
// Audio for these lines is generated offline (scripts/narration) into ./narration, with a manifest that records each
// clip's text and duration. Tests fail if a line here changes without regenerating its clip.
import type { SimulationModel } from '../model'
import { beatAt, type BeatId, type StoryBeat, type StoryPlan, type StoryScene, type StorySceneId } from '../story/script'
import manifest from './narration/manifest.json'

export const VOICE_LINES = {
  // Scene 1: the community.
  'community.arrive':'This story begins with a community that is already here: families, shops, a school and a clinic.',
  'community.people':'Every one of them depends on reliable electricity, and their needs always come first.',
  'community.existing.online':'Today, a local renewable power plant already supplies their electricity.',
  'community.existing.offline':'In this scenario, the local renewable plant is switched off, so nothing is generated.',
  // Scene 2: renewable generation, community demand first, then potential surplus.
  'energy.source.solar':'Solar panels turn sunlight into clean electricity, which flows to a local substation.',
  'energy.source.hydro':'Water flowing through a small hydro plant spins turbines that generate clean electricity.',
  'energy.source.geothermal':'Steam from deep underground drives turbines that generate clean electricity, day and night.',
  'energy.source.offline':'With the plant switched off in this scenario, no clean electricity is generated.',
  'energy.served':'That electricity serves homes, businesses, the school and the clinic first.',
  'energy.split':'Only after community demand and existing commitments are covered can any energy count as potential surplus.',
  'energy.surplus':'That surplus is a possibility, not a guarantee. Nothing is contracted, and nothing has been built.',
  // Scene 3: GridSight's assessment.
  'analysis.energy':'Now GridSight goes to work, comparing the clean energy available with what the community needs.',
  'analysis.power-gate.pass':'First, energy availability. Is there enough spare energy for the computing load? Here, there is.',
  'analysis.power-gate.fail':'First, energy availability. Is there enough spare energy for the computing load? Here, there isn’t.',
  'analysis.density.pass':'Next, population density. There’s room for a safe buffer.',
  'analysis.density.fail':'Next, population density. It’s too crowded for a safe buffer.',
  'analysis.slope.pass':'Then the terrain. The ground here is gentle enough to build on safely.',
  'analysis.slope.fail':'Then the terrain. The ground here is too steep to build on safely.',
  'analysis.connectivity':'GridSight also checks connectivity: how far the site is from fibre-optic internet and the power grid.',
  'analysis.compute':'It works out how much power the computers, and the cooling they need, would really draw, hour by hour.',
  'analysis.verdict.viable':'The result: this site passes every essential check. That’s a screening result, not an engineering approval.',
  'analysis.verdict.blocked':'The result: this site fails an essential check, so GridSight stops here.',
  // Scene 4: a proposed build (passing sites) or why nothing is built (failing sites).
  'build.prepare':'So how could a small AI data centre be built here? This is a proposed scenario. Nothing exists yet.',
  'build.modules':'Prefabricated computing modules are lifted into place, sized to the computing load.',
  'build.storage':'Battery storage helps to smooth out the supply.',
  'build.power':'A short power line connects the facility. It can only use surplus energy, after the community is served.',
  'build.fibre':'A fibre-optic cable links the facility to the wider internet.',
  'build.cooling':'And a cooling system keeps the servers at a safe temperature.',
  'build.hold':'Because this site fails an essential check, GridSight does not recommend building here.',
  'build.why.power':'There isn’t enough spare clean energy for this load.',
  'build.why.density':'Too many people live here for a safe land buffer.',
  'build.why.slope':'The ground here is too steep to build on safely.',
  'build.change.load':'A smaller computing load would pass here. Try it, and the story will follow.',
  'build.change.site':'Another site passes at this load. You can replay the story there.',
  'build.change.none':'No site passes at this load. Try a smaller computing load.',
  // Scene 5: operation (passing sites) or why it can't run (failing sites).
  'operate.power-in':'Once running, surplus renewable energy flows into the facility, always after the community is served.',
  'operate.racks':'Inside, servers switch on to run AI applications closer to the people who use them.',
  'operate.cooling-on':'Cooling keeps the equipment running safely.',
  'operate.data':'Fibre carries requests in, and sends the answers back out.',
  'operate.no-power.gates':'This site fails an essential check, so no facility runs here. It stays a blueprint.',
  'operate.no-power.power':'There isn’t enough spare energy, so no servers run here.',
  'operate.community-first':'The community’s electricity stays first. A data centre never takes priority over homes, schools and clinics.',
  // Scene 6: potential community opportunities (never commitments).
  'benefits.jobs':'A project like this could create local jobs, in construction, maintenance and operations. None are guaranteed.',
  'benefits.business':'Local suppliers, transport and food vendors could benefit too, if work is sourced locally.',
  'benefits.skills':'Training could build technical skills in the community, but only if a training partner commits to it.',
  'benefits.infrastructure':'Investment in fibre and grid upgrades could also reach schools and clinics, where agreements allow.',
  'benefits.revenue':'And a steady customer for surplus energy could help the renewable project stay sustainable. No such agreement exists yet.',
  'benefits.activity':'More activity could reach local shops and markets. These are possibilities to confirm with the community, not results.',
  'benefits.unchanged':'With no project here, GridSight does not project any community benefits.',
  'benefits.condition':'Try another site, or a smaller computing load.',
  // Scene 7: the bigger picture.
  'picture.wide.viable':'GridSight connects energy intelligence, digital infrastructure investment and community development in one picture.',
  'picture.wide.blocked':'GridSight shows where clean energy, digital infrastructure and community development could work together, and where they can’t.',
  'picture.summary':'Community needs first. Only potential surplus for computing. And a clear label on every figure. That is GridSight AI.'
} as const
export type VoiceLineId = keyof typeof VOICE_LINES

export interface VoiceClip { text:string; file:string; duration:number }
interface Manifest { voice:string; generator:string; lines:Record<string, VoiceClip> }
export const NARRATION = manifest as Manifest

/** Seconds of quiet after a beat starts before the voice comes in (lets the camera move first). */
export const VOICE_LEAD = .35
/** Minimum quiet after a clip before the next beat starts. */
export const VOICE_TAIL = .45

const gate = (model:SimulationModel, id:'power' | 'density' | 'slope') => model.result.feasibility.checks.find(check => check.id === id)?.passes ? 'pass' : 'fail'

/** The spoken line for a beat, chosen from the same engine results the walkthrough card shows. */
export function voiceLineFor(plan:StoryPlan, model:SimulationModel, sceneId:StorySceneId, beatId:BeatId):VoiceLineId | null {
  const key = (suffix?:string) => (suffix ? `${sceneId}.${beatId}.${suffix}` : `${sceneId}.${beatId}`) as VoiceLineId
  switch (`${sceneId}.${beatId}`) {
    case 'community.existing': return key(model.sourceOnline ? 'online' : 'offline')
    case 'energy.source': return key(model.sourceOnline ? model.source : 'offline')
    case 'analysis.power-gate': return key(gate(model, 'power'))
    case 'analysis.density': return key(gate(model, 'density'))
    case 'analysis.slope': return key(gate(model, 'slope'))
    case 'analysis.verdict': return key(plan.verdict)
    case 'build.why': { const first = plan.failing[0]; return first ? key(first) : null }
    case 'build.change': return key(plan.maxPassingLoadKw !== null ? 'load' : plan.suggestion ? 'site' : 'none')
    case 'operate.no-power': return key(gate(model, 'power') === 'pass' ? 'gates' : 'power')
    case 'picture.wide': return key(plan.verdict)
  }
  const id = key()
  return id in VOICE_LINES ? id : null
}

export const clipFor = (id:VoiceLineId | null):VoiceClip | null => (id && NARRATION.lines[id]) || null

/** How long a beat must last for its line to be spoken in full (0 when it has no line). */
export function voiceSeconds(id:VoiceLineId | null):number {
  const clip = clipFor(id)
  return clip ? VOICE_LEAD + clip.duration + VOICE_TAIL : 0
}

/**
 * Stretches beats whose spoken line is longer than the beat, shifting every later beat and the scene's duration, so
 * the voice, captions and the director's visual events stay in step. Beats are never shortened. Used only while the
 * voice is audible, so default pacing (and the existing timing tests) are unchanged.
 */
export function fitPlanToVoice(plan:StoryPlan, model:SimulationModel):StoryPlan {
  // Works in tenths of a second (beat starts are multiples of 0.5 s), so repeated fitting is exact and idempotent.
  let changed = false
  const scenes = plan.scenes.map(scene => {
    const lengths = scene.beats.map((beat, i) => Math.round(((scene.beats[i + 1]?.at ?? scene.duration) - beat.at) * 10))
    const needed = scene.beats.map(beat => Math.ceil(voiceSeconds(voiceLineFor(plan, model, scene.id, beat.id)) * 10 - 1e-6))
    if (lengths.every((length, i) => length >= needed[i])) return scene
    changed = true
    let at = 0
    const beats = scene.beats.map((beat, i) => { const next = { ...beat, at:at / 10 }; at += Math.max(lengths[i], needed[i]); return next })
    return { ...scene, beats, duration:at / 10 }
  })
  return changed ? { ...plan, scenes } : plan
}

export interface Cue { start:number; end:number; text:string }
/**
 * Splits a spoken line into caption cues at sentence (or clause) breaks, timed in proportion to their length across
 * the clip. Keeps each cue short enough for two caption lines.
 */
export function captionCues(text:string, duration:number, maxChars = 84):Cue[] {
  const sentences = text.match(/[^.!?:]+[.!?:]+["’”]?|[^.!?:]+$/g)?.map(s => s.trim()).filter(Boolean) ?? [text]
  const chunks:string[] = []
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) { chunks.push(sentence); continue }
    // Long sentence: break at commas, keeping chunks under the limit where possible.
    let current = ''
    for (const part of sentence.split(/(?<=,)\s+/)) {
      if (current && (current + ' ' + part).length > maxChars) { chunks.push(current); current = part }
      else current = current ? `${current} ${part}` : part
    }
    if (current) chunks.push(current)
  }
  // Still too long (no usable commas): split at word boundaries into near-equal parts.
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].length <= maxChars) continue
    const words = chunks[i].split(' '), parts = Math.ceil(chunks[i].length / maxChars), target = chunks[i].length / parts
    const pieces:string[] = []
    let current = ''
    for (const word of words) {
      if (current && current.length + 1 + word.length > target && pieces.length < parts - 1) { pieces.push(current); current = word }
      else current = current ? `${current} ${word}` : word
    }
    pieces.push(current)
    chunks.splice(i, 1, ...pieces); i += pieces.length - 1
  }
  // Merge very short neighbours ("Here, there is.") into the previous cue when it still fits.
  const merged = chunks.reduce<string[]>((out, chunk) => {
    const last = out[out.length - 1]
    if (last && chunk.length < 24 && (last + ' ' + chunk).length <= maxChars) out[out.length - 1] = `${last} ${chunk}`
    else out.push(chunk)
    return out
  }, [])
  const total = merged.reduce((sum, chunk) => sum + chunk.length, 0) || 1
  let start = 0
  return merged.map(chunk => { const end = start + duration * chunk.length / total; const cue = { start, end, text:chunk }; start = end; return cue })
}

export interface SpokenBeat { scene:StoryScene; sceneIndex:number; beat:StoryBeat; lineId:VoiceLineId | null; text:string; clip:VoiceClip | null; cues:Cue[] }
/** Everything the captions, audio and exporter need for one beat. */
export function spokenBeat(plan:StoryPlan, model:SimulationModel, sceneIndex:number, beat:StoryBeat):SpokenBeat {
  const scene = plan.scenes[sceneIndex]
  const lineId = voiceLineFor(plan, model, scene.id, beat.id)
  const clip = clipFor(lineId)
  const text = lineId ? VOICE_LINES[lineId] : ''
  const duration = clip?.duration ?? Math.max(1.5, text.split(/\s+/).length / 2.75)
  return { scene, sceneIndex, beat, lineId, text, clip, cues:text ? captionCues(text, duration) : [] }
}

/**
 * The caption on screen at `t` seconds into scene `index`: the cue being spoken. The first cue appears with the beat
 * (a head start for readers) and the last stays up until the beat ends. Shared by the on-page captions, the exported
 * video and the WebVTT file, so all three match.
 */
export function captionAt(plan:StoryPlan, model:SimulationModel, index:number, t:number):string {
  const scene = plan.scenes[index]
  if (!scene) return ''
  const line = spokenBeat(plan, model, index, beatAt(scene, t))
  if (!line.cues.length) return ''
  const local = t - line.beat.at - VOICE_LEAD
  return (line.cues.find(cue => local < cue.end) ?? line.cues[line.cues.length - 1]).text
}

/** Seconds into the walkthrough where each scene starts, plus the total. */
export function storyTimeline(plan:StoryPlan):{ starts:number[]; total:number } {
  const starts:number[] = []
  let total = 0
  for (const scene of plan.scenes) { starts.push(total); total += scene.duration }
  return { starts, total }
}

export interface LineOnset { sceneIndex:number; beatId:BeatId; lineId:VoiceLineId; at:number }
/** When each spoken line starts, in seconds from the start of the walkthrough (each beat's start plus VOICE_LEAD). */
export function lineOnsets(plan:StoryPlan, model:SimulationModel):LineOnset[] {
  const { starts } = storyTimeline(plan), onsets:LineOnset[] = []
  plan.scenes.forEach((scene, sceneIndex) => scene.beats.forEach(beat => {
    const lineId = voiceLineFor(plan, model, scene.id, beat.id)
    if (lineId) onsets.push({ sceneIndex, beatId:beat.id, lineId, at:starts[sceneIndex] + beat.at + VOICE_LEAD })
  }))
  return onsets
}

const vttTime = (seconds:number) => {
  const ms = Math.max(0, Math.round(seconds * 1000)), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`
}
/** WebVTT captions for the whole walkthrough, offset by `preroll` seconds (the exported video's title card). */
export function walkthroughVtt(plan:StoryPlan, model:SimulationModel, preroll = 0):string {
  const { starts } = storyTimeline(plan)
  const lines = ['WEBVTT', '', `NOTE GridSight AI: "See GridSight in Action" narration for ${plan.siteName}. Figures on screen come from GridSight data and engine results; scenes are illustrative.`, '']
  let n = 1
  plan.scenes.forEach((scene, i) => scene.beats.forEach(beat => {
    const spoken = spokenBeat(plan, model, i, beat)
    for (const cue of spoken.cues) {
      const at = preroll + starts[i] + beat.at + VOICE_LEAD
      lines.push(String(n++), `${vttTime(at + cue.start)} --> ${vttTime(at + cue.end)}`, cue.text, '')
    }
  }))
  return lines.join('\n')
}

/** Every spoken line a plan can play (for preloading before playback or recording). */
export function planLineIds(plan:StoryPlan, model:SimulationModel):VoiceLineId[] {
  const ids = new Set<VoiceLineId>()
  plan.scenes.forEach(scene => scene.beats.forEach(beat => { const id = voiceLineFor(plan, model, scene.id, beat.id); if (id) ids.add(id) }))
  return [...ids]
}
