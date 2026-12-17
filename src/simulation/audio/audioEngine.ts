// Web Audio engine for the walkthrough: narration clips, the generative score and ambience, mixed and balanced.
//
//   voice ───────────────────┐
//   music → duck ──────────────┤→ mix → fade → compressor ─┬→ monitor (volume, mute) → speakers
//   effects → duck ────────────┘                           └→ recorder tap (MediaStream, for video export)
//
// The recorder tap sits before the volume/mute stage, so muting the page while a video is exported doesn't silence the
// video. Music and effects duck under the voice. Everything is created lazily on the first user gesture (browsers
// block audio until then).
import { Ambience } from './ambience'
import { Score, type Mood } from './music'
import { NARRATION, type VoiceLineId } from './voiceover'
import type { SourceKind } from '../model'
import type { StorySceneId } from '../story/script'

let narration:Promise<Record<string, string>> | null = null
/** Loads the bundled narration chunk once (safe to call early, e.g. when the 3D page opens). */
export const loadNarration = () => narration ??= import('./narrationData').then(module => module.CLIP_DATA).catch(error => { narration = null; throw error })
/** A base64 data URI (from Vite's ?inline) as raw bytes. */
export function dataUriBytes(uri:string):ArrayBuffer {
  const binary = atob(uri.slice(uri.indexOf(',') + 1)), bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

export interface AudioPrefs { muted:boolean; volume:number; narration:boolean; music:boolean; effects:boolean; captions:boolean }
export const DEFAULT_PREFS:AudioPrefs = { muted:false, volume:.8, narration:true, music:true, effects:true, captions:true }

/** Bus levels: the voice is the reference; music sits ~14 dB under it before ducking, effects lower still. */
export const LEVELS = { voice:1, music:.2, effects:.32, duckMusic:.42, duckEffects:.55 } as const
/** −2.5 dB after the compressor: measured on exported videos, the mix lands near −16 LUFS integrated. */
export const MASTER_TRIM = .75

export type EngineState = 'locked' | 'running' | 'suspended' | 'unsupported'
type Listener = () => void

export function audioSupported():boolean {
  return typeof window !== 'undefined' && typeof (window.AudioContext ?? (window as unknown as { webkitAudioContext?:typeof AudioContext }).webkitAudioContext) === 'function'
}

function impulse(ctx:BaseAudioContext, seconds = 2.6, decay = 3) {
  const length = Math.floor(ctx.sampleRate * seconds), buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let c = 0; c < 2; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay }
  return buffer
}

interface Voice { source:AudioBufferSourceNode; gain:GainNode; id:VoiceLineId; key:string }

export class StoryAudioEngine {
  readonly ctx:AudioContext
  private readonly fade:GainNode
  private readonly monitor:GainNode
  private readonly compressor:DynamicsCompressorNode
  /** Output trim after the compressor (which adds its own make-up gain): about −16 LUFS with peaks near −3 dBTP. */
  private readonly master:GainNode
  private readonly buses:{ voice:GainNode; music:GainNode; musicDuck:GainNode; effects:GainNode; effectsDuck:GainNode }
  private readonly score:Score
  private readonly ambience:Ambience
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>()
  private voice:Voice | null = null
  /** A line scheduled to start at a known time on the audio clock (video export), not yet speaking. */
  private queued:(Voice & { at:number; timer:ReturnType<typeof setTimeout> }) | null = null
  private tap:MediaStreamAudioDestinationNode | null = null
  private readonly listeners = new Set<Listener>()
  private prefs:AudioPrefs = DEFAULT_PREFS
  private wantRunning = false
  private pendingKey:{ key:string } | null = null
  speaking:VoiceLineId | null = null
  failed = new Set<string>()

  constructor() {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext:typeof AudioContext }).webkitAudioContext
    this.ctx = new Ctor({ latencyHint:'interactive' })
    const ctx = this.ctx
    const gain = (value:number) => { const g = ctx.createGain(); g.gain.value = value; return g }
    const mix = gain(1)
    this.fade = gain(0)
    this.compressor = ctx.createDynamicsCompressor()
    this.compressor.threshold.value = -14; this.compressor.knee.value = 10; this.compressor.ratio.value = 3.5
    this.compressor.attack.value = .01; this.compressor.release.value = .25
    this.master = gain(MASTER_TRIM)
    this.monitor = gain(1)
    mix.connect(this.fade).connect(this.compressor).connect(this.master).connect(this.monitor).connect(ctx.destination)
    this.buses = { voice:gain(LEVELS.voice), music:gain(LEVELS.music), musicDuck:gain(1), effects:gain(LEVELS.effects), effectsDuck:gain(1) }
    this.buses.voice.connect(mix)
    this.buses.music.connect(this.buses.musicDuck).connect(mix)
    this.buses.effects.connect(this.buses.effectsDuck).connect(mix)
    const reverb = ctx.createConvolver(); reverb.buffer = impulse(ctx); reverb.connect(this.buses.music)
    this.score = new Score(ctx, this.buses.music, reverb)
    this.ambience = new Ambience(ctx, this.buses.effects)
    ctx.addEventListener?.('statechange', () => this.emit())
  }

  get state():EngineState { return this.ctx.state === 'running' ? 'running' : this.wantRunning ? 'locked' : 'suspended' }

  subscribe(listener:Listener) { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  private emit() { this.listeners.forEach(listener => listener()) }

  /** Call from a click/keypress: browsers only allow audio to start inside a user gesture. */
  async unlock():Promise<boolean> {
    this.wantRunning = true
    try { await this.ctx.resume() } catch { /* stays locked */ }
    this.emit()
    return this.ctx.state === 'running'
  }

  async pause() { this.wantRunning = false; try { await this.ctx.suspend() } catch { /* ignore */ } this.emit() }
  async resume() { return this.unlock() }

  setPrefs(prefs:AudioPrefs) {
    this.prefs = prefs
    const now = this.ctx.currentTime
    const ramp = (param:AudioParam, value:number, time = .25) => { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); param.linearRampToValueAtTime(value, now + time) }
    ramp(this.monitor.gain, prefs.muted ? 0 : prefs.volume ** 1.6, .12)
    ramp(this.buses.voice.gain, prefs.narration ? LEVELS.voice : 0)
    ramp(this.buses.music.gain, prefs.music ? LEVELS.music : 0, .6)
    ramp(this.buses.effects.gain, prefs.effects ? LEVELS.effects : 0, .4)
  }

  /** Fades the whole mix (speakers and recorder) in or out. */
  fadeTo(level:number, seconds:number) {
    const now = this.ctx.currentTime, g = this.fade.gain
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(level, now + Math.max(.01, seconds))
  }

  /** Starts the score and ambience for a walkthrough scene (or the exported video's title card). */
  setScene(scene:StorySceneId | 'title', source:SourceKind, transition = true) {
    const first = this.score.currentMood === 'idle'
    this.score.start()
    this.score.setMood(scene as Mood, first ? 3 : 2.5)
    this.ambience.setScene(scene, source)
    if (transition && !first && this.prefs.effects) this.ambience.whoosh()
  }

  cue(kind:'pass' | 'fail' | 'info') { if (this.prefs.effects) this.ambience.cue(kind) }

  /** Decodes clips ahead of time (they are bundled with the app; nothing is requested from a service). */
  preload(ids:Iterable<VoiceLineId>):Promise<unknown> {
    return Promise.all([...ids].map(id => this.buffer(id)))
  }

  private buffer(id:VoiceLineId):Promise<AudioBuffer | null> {
    const cached = this.buffers.get(id)
    if (cached) return cached
    const clip = NARRATION.lines[id]
    const pending = !clip ? Promise.resolve(null) : loadNarration().then(data => {
      const uri = data[`./narration/${clip.file}`]
      if (!uri) throw new Error(`missing clip ${clip.file}`)
      const bytes = dataUriBytes(uri)
      return new Promise<AudioBuffer>((resolve, reject) => { const p = this.ctx.decodeAudioData(bytes, resolve, reject); if (p && typeof p.then === 'function') p.then(resolve, reject) })
    })
      .catch(() => { this.failed.add(id); this.buffers.delete(id); this.emit(); return null })
    this.buffers.set(id, pending)
    return pending
  }

  isLoaded(id:VoiceLineId) { return this.buffers.has(id) && !this.failed.has(id) }

  /**
   * Plays a line, starting `offset` seconds in (so resuming or joining mid-beat stays in sync). `key` identifies the
   * beat instance: calling again with the same key is a no-op. With `delay` > 0 the line is scheduled that many seconds
   * ahead on the audio clock (sample-accurate, whatever the frame rate) and the current line, if any, is left to finish.
   * Resolves false if the clip couldn't be played.
   */
  async speak(id:VoiceLineId, key:string, offset = 0, delay = 0):Promise<boolean> {
    if (this.voice?.key === key || this.queued?.key === key) return true
    if (delay > 0) this.dropQueued(); else this.hush()
    const marker = { key }
    this.pendingKey = marker
    const startAt = this.ctx.currentTime + Math.max(0, delay)
    const buffer = await this.buffer(id)
    if (!buffer || this.pendingKey !== marker) return false
    // If decoding took longer than the delay, start now and skip what was missed.
    const now = this.ctx.currentTime, at = Math.max(now, startAt), skip = Math.max(0, offset) + Math.max(0, now - startAt)
    if (skip >= buffer.duration - .05) return false
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain()
    source.buffer = buffer
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(1, at + (skip > 0 ? .12 : .03))
    source.connect(gain).connect(this.buses.voice)
    source.start(at, skip)
    const entry:Voice = { source, gain, id, key }
    source.onended = () => {
      if (this.voice?.source !== source) return
      this.voice = null; this.speaking = null
      if (this.queued) this.duckAt(this.queued.at); else this.duck(false)
      this.emit()
    }
    if (at - now > .02) {
      // Duck the music for the line now (on the audio clock); the status flips to "speaking" when it starts.
      this.duckAt(at)
      this.queued = { ...entry, at, timer:setTimeout(() => { if (this.queued?.source === source) { this.queued = null; this.begin(entry, false) } }, (at - now) * 1000) }
    } else this.begin(entry, true)
    return true
  }

  private begin(entry:Voice, duck:boolean) {
    const previous = this.voice
    if (previous) this.fadeOut(previous)
    this.voice = entry
    this.speaking = entry.id
    if (duck) this.duck(true)
    this.emit()
  }

  private fadeOut(voice:Voice) {
    const now = this.ctx.currentTime
    voice.gain.gain.cancelScheduledValues(now); voice.gain.gain.setValueAtTime(voice.gain.gain.value, now); voice.gain.gain.linearRampToValueAtTime(0, now + .08)
    try { voice.source.stop(now + .1) } catch { /* already stopped */ }
  }

  private dropQueued() {
    const queued = this.queued
    if (!queued) return
    this.queued = null
    clearTimeout(queued.timer)
    try { queued.source.stop() } catch { /* not started */ }
    queued.source.disconnect()
  }

  /** Stops the current line with a short fade (and drops a scheduled one). */
  hush() {
    this.pendingKey = null
    const hadQueued = Boolean(this.queued)
    this.dropQueued()
    const current = this.voice
    if (!current) { if (hadQueued) this.duck(false); return }
    this.fadeOut(current)
    this.voice = null; this.speaking = null; this.duck(false); this.emit()
  }

  private duck(on:boolean) {
    const now = this.ctx.currentTime
    for (const [param, level] of [[this.buses.musicDuck.gain, LEVELS.duckMusic], [this.buses.effectsDuck.gain, LEVELS.duckEffects]] as const) {
      param.cancelScheduledValues(now); param.setValueAtTime(param.value, now)
      param.linearRampToValueAtTime(on ? level : 1, now + (on ? .25 : .9))
    }
  }

  /** Ducks music and effects for a line starting at `at` (audio clock), holding the duck if a line is still playing. */
  private duckAt(at:number) {
    const now = this.ctx.currentTime
    for (const [param, level] of [[this.buses.musicDuck.gain, LEVELS.duckMusic], [this.buses.effectsDuck.gain, LEVELS.duckEffects]] as const) {
      param.cancelScheduledValues(now); param.setValueAtTime(param.value, now)
      if (!this.voice && at - now > .3) param.linearRampToValueAtTime(1, at - .25)
      param.linearRampToValueAtTime(level, Math.max(now + .05, at + .1))
    }
  }

  /** Stops music, ambience and voice (with fades); the context stays alive for the next play. */
  stopAll() { this.hush(); this.score.stop(); this.ambience.stop() }

  /** A MediaStream of the final mix for MediaRecorder (independent of the page's volume and mute). */
  captureStream():MediaStream | null {
    if (typeof this.ctx.createMediaStreamDestination !== 'function') return null
    if (!this.tap) { this.tap = this.ctx.createMediaStreamDestination(); this.master.connect(this.tap) }
    return this.tap.stream
  }

  releaseCapture() { if (this.tap) { try { this.master.disconnect(this.tap) } catch { /* ignore */ } this.tap = null } }

  dispose() {
    this.stopAll(); this.ambience.dispose(); this.listeners.clear()
    void this.ctx.close().catch(() => {})
  }
}
