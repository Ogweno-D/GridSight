// Original generative background score for the walkthrough, synthesised live with Web Audio (no audio files, so no
// licensing questions). A slow D-major progression on a soft pad, with layers that fade in and out per scene: a sub
// bass for energy and operation, a gentle plucked arpeggio for GridSight's analysis, light percussion for construction.
// Deterministic (seeded), so every playthrough and every exported video sounds the same.
import type { StorySceneId } from '../story/script'

const midi = (note:number) => 440 * 2 ** ((note - 69) / 12)
// Dmaj9, Bm9, Gmaj9, Asus4 → A (voicings around middle C), root notes for the bass.
const CHORDS = [
  { notes:[50, 57, 61, 64, 66], root:38 },
  { notes:[47, 54, 57, 61, 62], root:35 },
  { notes:[43, 50, 54, 57, 62], root:43 },
  { notes:[45, 52, 57, 59, 62], root:45 }
]
const BAR = 60 / 68 * 4 // seconds per bar at 68 bpm
const CHORD_BARS = 2

/** Layer levels (0..1) per scene. */
const MOODS:Record<StorySceneId | 'idle' | 'title', { pad:number; bass:number; arp:number; perc:number; bright:number }> = {
  idle:{ pad:0, bass:0, arp:0, perc:0, bright:.4 },
  title:{ pad:.85, bass:.25, arp:0, perc:0, bright:.45 },
  community:{ pad:.9, bass:0, arp:0, perc:0, bright:.4 },
  energy:{ pad:.85, bass:.5, arp:.15, perc:0, bright:.5 },
  analysis:{ pad:.7, bass:.35, arp:.7, perc:0, bright:.55 },
  build:{ pad:.7, bass:.5, arp:.3, perc:.55, bright:.55 },
  operate:{ pad:.75, bass:.6, arp:.55, perc:.25, bright:.6 },
  benefits:{ pad:.9, bass:.45, arp:.35, perc:0, bright:.7 },
  picture:{ pad:1, bass:.55, arp:.4, perc:0, bright:.65 }
}
export type Mood = keyof typeof MOODS

function mulberry32(seed:number) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}

export class Score {
  private readonly ctx:BaseAudioContext
  private readonly layers:Record<'pad' | 'bass' | 'arp' | 'perc', GainNode>
  private readonly filter:BiquadFilterNode
  private readonly noise:AudioBuffer
  private timer:ReturnType<typeof setInterval> | null = null
  private nextBar = 0
  private bar = 0
  private random = mulberry32(20261216)
  private mood:Mood = 'idle'

  constructor(ctx:BaseAudioContext, output:AudioNode, reverb:AudioNode) {
    this.ctx = ctx
    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'lowpass'; this.filter.frequency.value = 1100; this.filter.Q.value = .4
    const dry = ctx.createGain(); dry.gain.value = .8
    const wet = ctx.createGain(); wet.gain.value = .55
    this.filter.connect(dry).connect(output)
    this.filter.connect(wet).connect(reverb)
    const layer = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.filter); return g }
    this.layers = { pad:layer(), bass:layer(), arp:layer(), perc:layer() }
    // Bass skips the low-pass brightness changes (it lives below them anyway) and the reverb.
    this.layers.bass.disconnect(); this.layers.bass.connect(dry)
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }

  /** Starts scheduling (bars are scheduled ~2 s ahead, so background-tab timer throttling doesn't cause gaps). */
  start() {
    if (this.timer) return
    this.random = mulberry32(20261216); this.bar = 0
    this.nextBar = this.ctx.currentTime + .1
    this.timer = setInterval(() => this.schedule(), 250)
    this.schedule()
  }

  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.setMood('idle', .8) }

  setMood(mood:Mood, fade = 2.5) {
    this.mood = mood
    const target = MOODS[mood], now = this.ctx.currentTime
    for (const name of ['pad', 'bass', 'arp', 'perc'] as const) {
      const param = this.layers[name].gain
      param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); param.linearRampToValueAtTime(target[name], now + fade)
    }
    const f = this.filter.frequency
    f.cancelScheduledValues(now); f.setValueAtTime(f.value, now); f.exponentialRampToValueAtTime(600 + 1500 * target.bright, now + fade)
  }

  private schedule() {
    while (this.nextBar < this.ctx.currentTime + 2) { this.scheduleBar(this.nextBar, this.bar); this.bar++; this.nextBar += BAR }
  }

  private scheduleBar(at:number, bar:number) {
    const chord = CHORDS[Math.floor(bar / CHORD_BARS) % CHORDS.length]
    const firstOfChord = bar % CHORD_BARS === 0
    if (firstOfChord) {
      const length = BAR * CHORD_BARS
      chord.notes.forEach((note, i) => this.pad(midi(note), at, length + 1.5, i))
      this.bass(midi(chord.root), at, length)
    }
    // Arpeggio: eighth notes over the chord tones, sparse and seeded.
    for (let step = 0; step < 8; step++) {
      const play = this.random() < (step % 2 === 0 ? .7 : .35)
      const note = chord.notes[Math.floor(this.random() * chord.notes.length)] + 12 * (this.random() < .35 ? 2 : 1)
      if (play) this.pluck(midi(note), at + step * BAR / 8)
    }
    // Light percussion: soft shaker on off-beats.
    for (let step = 1; step < 8; step += 2) this.shaker(at + step * BAR / 8, step === 5 ? .9 : .55)
  }

  private pad(freq:number, at:number, length:number, voice:number) {
    const ctx = this.ctx, env = ctx.createGain()
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(.05, at + 1.8)
    env.gain.setValueAtTime(.05, at + length - 2.2)
    env.gain.linearRampToValueAtTime(0, at + length)
    env.connect(this.layers.pad)
    for (const [type, detune, level] of [['triangle', -6, 1], ['sawtooth', 7, .22]] as const) {
      const osc = ctx.createOscillator(), g = ctx.createGain()
      osc.type = type; osc.frequency.value = freq; osc.detune.value = detune + (voice % 2 ? 3 : -3)
      g.gain.value = level
      osc.connect(g).connect(env)
      osc.start(at); osc.stop(at + length + .05)
    }
  }

  private bass(freq:number, at:number, length:number) {
    const ctx = this.ctx, osc = ctx.createOscillator(), env = ctx.createGain()
    osc.type = 'sine'; osc.frequency.value = freq
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(.16, at + .9)
    env.gain.setValueAtTime(.16, at + length - 1); env.gain.linearRampToValueAtTime(0, at + length + .2)
    osc.connect(env).connect(this.layers.bass)
    osc.start(at); osc.stop(at + length + .3)
  }

  private pluck(freq:number, at:number) {
    const ctx = this.ctx, osc = ctx.createOscillator(), env = ctx.createGain()
    osc.type = 'sine'; osc.frequency.value = freq
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(.045, at + .012); env.gain.exponentialRampToValueAtTime(.0005, at + 1.4)
    osc.connect(env).connect(this.layers.arp)
    osc.start(at); osc.stop(at + 1.5)
  }

  private shaker(at:number, level:number) {
    const ctx = this.ctx, src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), env = ctx.createGain()
    src.buffer = this.noise; hp.type = 'highpass'; hp.frequency.value = 6500
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(.03 * level, at + .005); env.gain.exponentialRampToValueAtTime(.0003, at + .09)
    src.connect(hp).connect(env).connect(this.layers.perc)
    src.start(at, this.random() * .8, .12)
  }

  get currentMood() { return this.mood }
}
