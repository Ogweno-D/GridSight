// Subtle environmental sound for the walkthrough, synthesised with Web Audio (no audio files): light wind outdoors,
// running water near a hydro plant, a low electrical hum and server fans around the facility, occasional construction
// taps while it is built, soft confirmation tones as GridSight's checks pass or fail, and a gentle whoosh between scenes.
// Levels are deliberately low: effects sit under the music, which sits under the narration.
import type { SourceKind } from '../model'
import type { BeatId, StorySceneId } from '../story/script'

type Bed = 'wind' | 'water' | 'hum' | 'fans'
const BEDS:Record<StorySceneId | 'idle' | 'title', Partial<Record<Bed, number>>> = {
  idle:{}, title:{ wind:.5 },
  community:{ wind:1 }, energy:{ wind:.7, hum:.35 }, analysis:{ wind:.4 }, build:{ wind:.6 },
  operate:{ wind:.3, hum:.8, fans:.8 }, benefits:{ wind:.8 }, picture:{ wind:.8, hum:.2 }
}

export class Ambience {
  private readonly ctx:BaseAudioContext
  private readonly out:AudioNode
  private readonly beds:Record<Bed, GainNode>
  private readonly sources:AudioScheduledSourceNode[] = []
  private readonly noise:AudioBuffer
  private construction:ReturnType<typeof setInterval> | null = null
  private started = false

  constructor(ctx:BaseAudioContext, output:AudioNode) {
    this.ctx = ctx; this.out = output
    // Two seconds of pink-ish noise, looped.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    let b0 = 0, b1 = 0, b2 = 0
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1
      b0 = .99765 * b0 + white * .099; b1 = .963 * b1 + white * .2965; b2 = .57 * b2 + white * 1.0526
      data[i] = (b0 + b1 + b2 + white * .1848) * .2
    }
    const gain = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(output); return g }
    this.beds = { wind:gain(), water:gain(), hum:gain(), fans:gain() }
  }

  private start() {
    if (this.started) return
    this.started = true
    const ctx = this.ctx
    const loop = (filters:BiquadFilterNode[], to:AudioNode, rate = 1) => {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true; src.playbackRate.value = rate
      let node:AudioNode = src
      for (const f of filters) { node.connect(f); node = f }
      node.connect(to); src.start(); this.sources.push(src)
      return src
    }
    const filter = (type:BiquadFilterType, frequency:number, Q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = Q; return f }
    // Wind: low band-passed noise with a slow swell.
    const windLevel = ctx.createGain(); windLevel.gain.value = .5; windLevel.connect(this.beds.wind)
    const swell = ctx.createOscillator(), swellDepth = ctx.createGain()
    swell.frequency.value = .08; swellDepth.gain.value = .3; swell.connect(swellDepth).connect(windLevel.gain); swell.start(); this.sources.push(swell)
    loop([filter('bandpass', 380, .6)], windLevel, .7)
    // Water: brighter, busier noise.
    const waterLevel = ctx.createGain(); waterLevel.gain.value = .4; waterLevel.connect(this.beds.water)
    loop([filter('highpass', 500), filter('bandpass', 1400, .5)], waterLevel, 1.15)
    // Hum: mains-style harmonics, very quiet.
    for (const [freq, level] of [[100, .05], [200, .025], [300, .012]] as const) {
      const osc = ctx.createOscillator(), g = ctx.createGain()
      osc.frequency.value = freq; g.gain.value = level; osc.connect(g).connect(this.beds.hum); osc.start(); this.sources.push(osc)
    }
    // Fans: soft broadband air.
    const fanLevel = ctx.createGain(); fanLevel.gain.value = .22; fanLevel.connect(this.beds.fans)
    loop([filter('highpass', 900), filter('lowpass', 5000)], fanLevel, 1)
  }

  /** Fades the beds to a scene's mix. `source` adds running water when the site's dataset profile is hydro. */
  setScene(scene:StorySceneId | 'idle' | 'title', source:SourceKind | null, fade = 2) {
    if (scene !== 'idle') this.start()
    const mix = { ...BEDS[scene] }
    if (source === 'hydro' && (scene === 'energy' || scene === 'community' || scene === 'picture')) mix.water = scene === 'energy' ? .9 : .4
    const now = this.ctx.currentTime
    for (const bed of Object.keys(this.beds) as Bed[]) {
      const param = this.beds[bed].gain
      param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); param.linearRampToValueAtTime(mix[bed] ?? 0, now + fade)
    }
    if (scene === 'build') this.startConstruction(); else this.stopConstruction()
  }

  private startConstruction() {
    if (this.construction) return
    let step = 0
    this.construction = setInterval(() => { step++; if (step % 3 !== 1) this.tap(this.ctx.currentTime + .05, step % 2 ? 1 : .7) }, 900)
  }
  private stopConstruction() { if (this.construction) clearInterval(this.construction); this.construction = null }

  /** A soft metallic tap (construction). */
  private tap(at:number, level:number) {
    const ctx = this.ctx, env = ctx.createGain()
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(.05 * level, at + .004); env.gain.exponentialRampToValueAtTime(.0004, at + .35)
    env.connect(this.out)
    for (const ratio of [1, 2.76, 5.4]) {
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 520 * ratio
      const g = ctx.createGain(); g.gain.value = 1 / ratio; osc.connect(g).connect(env); osc.start(at); osc.stop(at + .4)
    }
  }

  /** Short tones for GridSight's checks: rising for a pass, falling for a fail, a single soft note for information. */
  cue(kind:'pass' | 'fail' | 'info') {
    const ctx = this.ctx, at = ctx.currentTime + .02
    const notes = kind === 'pass' ? [76, 81] : kind === 'fail' ? [69, 64] : [74]
    notes.forEach((note, i) => {
      const t = at + i * .11, osc = ctx.createOscillator(), env = ctx.createGain()
      osc.type = kind === 'fail' ? 'triangle' : 'sine'; osc.frequency.value = 440 * 2 ** ((note - 69) / 12)
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(.07, t + .01); env.gain.exponentialRampToValueAtTime(.0005, t + .32)
      osc.connect(env).connect(this.out); osc.start(t); osc.stop(t + .35)
    })
  }

  /** A gentle filtered-noise sweep between scenes. */
  whoosh() {
    const ctx = this.ctx, at = ctx.currentTime + .02, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), env = ctx.createGain()
    src.buffer = this.noise; bp.type = 'bandpass'; bp.Q.value = 1.4
    bp.frequency.setValueAtTime(260, at); bp.frequency.exponentialRampToValueAtTime(2600, at + .7)
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(.22, at + .35); env.gain.linearRampToValueAtTime(0, at + .85)
    src.connect(bp).connect(env).connect(this.out); src.start(at, 0, 1)
  }

  stop() {
    this.stopConstruction()
    this.setScene('idle', null, .6)
  }

  dispose() {
    this.stopConstruction()
    for (const src of this.sources) { try { src.stop() } catch { /* already stopped */ } }
    this.sources.length = 0
  }

  /** Beats whose start gets a check tone. */
  static readonly CHECK_BEATS:ReadonlySet<BeatId> = new Set(['power-gate', 'density', 'slope', 'verdict'])
}
