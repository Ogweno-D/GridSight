// Draws each frame of the exported video: the walkthrough's own WebGL canvas (the actual rendered scene, letterboxed,
// never stretched), its HTML labels redrawn from their on-screen boxes, and a broadcast-style overlay with the scene,
// the caption, the spoken subtitles and the same tagged facts the walkthrough card shows. A title card opens the video
// and an end card closes it. Nothing here computes figures: everything comes from the StoryPlan and SimulationModel.
import type { SimulationModel } from '../model'
import { formatKw } from '../model'
import { beatAt, type FactTag, type StoryFact, type StoryPlan } from '../story/script'
import { captionAt } from '../audio/voiceover'

export interface Surface { canvas:HTMLCanvasElement; labels:HTMLElement; container:HTMLElement }
export type Phase = 'title' | 'story' | 'end'
export interface FrameInfo {
  phase:Phase; phaseT:number; plan:StoryPlan; model:SimulationModel; index:number; t:number
  captions:boolean; progress:number; titleSeconds:number; endSeconds:number; recordedOn:string
  /** Night sky behind the (transparent) WebGL canvas, matching the stage's CSS background. */
  night:boolean
}

/** Share of the frame height covered by the caption band; shots are framed above it. */
export const BAND = .27
const FONT = 'Manrope, "Segoe UI", Arial, sans-serif'
const COLOURS = { ink:'#f1faf7', muted:'#a8bcbf', green:'#4ce0a5', amber:'#f1c37a', red:'#f08a82', blue:'#8fc8e6', panel:'rgba(10,18,24,0.86)', line:'#2b3d46' }
const TAGS:Record<FactTag, { text:string; colour:string }> = {
  dataset:{ text:'Dataset', colour:'#86e6bf' }, engine:{ text:'Engine', colour:'#8fc8e6' }, input:{ text:'Your input', colour:'#cfd8dc' },
  derived:{ text:'Derived', colour:'#9fdcd0' }, scenario:{ text:'Scenario', colour:'#f1c37a' }, illustrative:{ text:'Illustrative', colour:'#c5b8f5' }, potential:{ text:'Potential', colour:'#f1c37a' }
}
const STEP_COLOURS = { pending:'#56676e', pass:'#2fb37a', fail:'#e15f57', info:'#3f86a8' } as const

const clamp01 = (v:number) => Math.max(0, Math.min(1, v))

/** Greedy word wrap; returns at most `maxLines` lines (the last one ellipsised if needed). */
export function wrapText(measure:(text:string) => number, text:string, width:number, maxLines = 2):string[] {
  const words = text.split(/\s+/).filter(Boolean), lines:string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (measure(next) <= width || !current) current = next
    else { lines.push(current); current = word }
  }
  if (current) lines.push(current)
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  let last = kept[maxLines - 1]
  while (last && measure(`${last}…`) > width) last = last.split(' ').slice(0, -1).join(' ')
  kept[maxLines - 1] = `${last}…`
  return kept
}

export class Compositor {
  readonly canvas:HTMLCanvasElement
  private readonly ctx:CanvasRenderingContext2D
  readonly width:number
  readonly height:number
  private readonly s:number
  private readonly styles = new WeakMap<Element, { key:string; style:CSSStyleDeclaration }>()

  constructor(width:number, height:number) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = width; this.canvas.height = height
    this.canvas.className = 'sim-export-preview'
    this.canvas.setAttribute('aria-hidden', 'true')
    const ctx = this.canvas.getContext('2d', { alpha:false })
    if (!ctx) throw new Error('2D canvas unavailable')
    this.ctx = ctx; this.width = width; this.height = height; this.s = width / 1920
  }

  private font(size:number, weight = 600) { return `${weight} ${Math.round(size * this.s)}px ${FONT}` }

  draw(surface:Surface | null, info:FrameInfo) {
    const { ctx, width:W, height:H } = this
    ctx.save()
    this.drawSky(info.night)
    if (surface) { this.drawScene(surface); this.drawLabels(surface) }
    if (info.phase === 'story') this.drawStory(info)
    if (info.phase === 'title') { this.drawStory(info, true); this.drawTitle(info) }
    if (info.phase === 'end') { this.drawStory(info, true); this.drawEnd(info) }
    // Whole-video progress, a thin line along the bottom edge.
    ctx.fillStyle = '#1b2a31'; ctx.fillRect(0, H - 6 * this.s, W, 6 * this.s)
    ctx.fillStyle = COLOURS.green; ctx.fillRect(0, H - 6 * this.s, W * clamp01(info.progress), 6 * this.s)
    ctx.restore()
  }

  /** The stage's CSS background (an ellipse gradient, farthest-corner), which shows through the transparent canvas. */
  private drawSky(night:boolean) {
    const { ctx, width:W, height:H } = this
    const [cy, stops] = night ? [.34, ['#18243c', '#0e1626', '#070b12', .5]] as const : [.38, ['#1d3644', '#132530', '#0b1218', .46]] as const
    const x = W / 2, y = H * cy, rx = Math.max(x, W - x) * Math.SQRT2, ry = Math.max(y, H - y) * Math.SQRT2
    ctx.save()
    ctx.translate(x, y); ctx.scale(rx / ry, 1)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry)
    g.addColorStop(0, stops[0]); g.addColorStop(stops[3], stops[1]); g.addColorStop(1, stops[2])
    ctx.fillStyle = g; ctx.fillRect(-x * ry / rx - 1, -y - 1, W * ry / rx + 2, H + 2)
    ctx.restore()
  }

  /** The scene's own canvas, fitted inside the frame without distortion. */
  private drawScene({ canvas }:Surface) {
    if (!canvas.width || !canvas.height) return
    const scale = Math.min(this.width / canvas.width, this.height / canvas.height)
    const w = canvas.width * scale, h = canvas.height * scale
    try { this.ctx.drawImage(canvas, (this.width - w) / 2, (this.height - h) / 2, w, h) } catch { /* context lost mid-frame */ }
  }

  private style(element:Element, key:string) {
    const cached = this.styles.get(element)
    if (cached && cached.key === key) return cached.style
    const style = getComputedStyle(element)
    this.styles.set(element, { key, style })
    return style
  }

  /** Redraws the scene's HTML labels (CSS2DRenderer) from their boxes on screen. */
  private drawLabels({ labels, container, canvas }:Surface) {
    const ctx = this.ctx, box = container.getBoundingClientRect()
    if (!box.width || !box.height) return
    const view = canvas.getBoundingClientRect()
    const scale = Math.min(this.width / view.width, this.height / view.height)
    const ox = (this.width - view.width * scale) / 2 - (view.left - box.left) * scale, oy = (this.height - view.height * scale) / 2 - (view.top - box.top) * scale
    for (const element of labels.querySelectorAll<HTMLElement>('.sim-label')) {
      if (element.style.display === 'none') continue
      const r = element.getBoundingClientRect()
      if (!r.width || !r.height) continue
      const key = `${element.className}|${element.dataset.tone ?? ''}`
      const style = this.style(element, key)
      const opacity = parseFloat(style.opacity || '1')
      if (opacity <= .01) continue
      const x = ox + (r.left - box.left) * scale, y = oy + (r.top - box.top) * scale, w = r.width * scale, h = r.height * scale
      ctx.save()
      ctx.globalAlpha = opacity
      ctx.beginPath(); ctx.roundRect(x, y, w, h, parseFloat(style.borderTopLeftRadius || '6') * scale)
      ctx.fillStyle = style.backgroundColor || COLOURS.panel; ctx.fill()
      ctx.lineWidth = Math.max(1, parseFloat(style.borderTopWidth || '1') * scale)
      ctx.setLineDash(style.borderTopStyle === 'dashed' ? [4 * scale, 3 * scale] : [])
      ctx.strokeStyle = style.borderTopColor || COLOURS.line; ctx.stroke(); ctx.setLineDash([])
      for (const child of element.children as HTMLCollectionOf<HTMLElement>) {
        if (child.hidden || !child.textContent) continue
        const cr = child.getBoundingClientRect()
        if (!cr.width) continue
        const cs = this.style(child, `${key}|${child.tagName}`)
        ctx.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * scale}px ${FONT}`
        ctx.fillStyle = cs.color; ctx.textBaseline = 'middle'
        ctx.fillText(child.textContent, ox + (cr.left - box.left) * scale, oy + (cr.top - box.top + cr.height / 2) * scale)
      }
      ctx.restore()
    }
  }

  private pill(x:number, y:number, text:string, colour:string, size:number, fill = 'rgba(0,0,0,0.35)') {
    const ctx = this.ctx, s = this.s
    ctx.font = this.font(size, 700)
    const w = ctx.measureText(text).width + 16 * s, h = (size + 10) * s
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 5 * s); ctx.fillStyle = fill; ctx.fill()
    ctx.lineWidth = 1.5 * s; ctx.strokeStyle = colour; ctx.stroke()
    ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 8 * s, y + h / 2)
    return w
  }

  private tagText(tag:FactTag, confidence:string) {
    if (tag !== 'dataset') return TAGS[tag]
    return confidence === 'Confirmed' ? { text:'Verified', colour:'#86e6bf' } : { text:`Dataset · ${confidence}`, colour:'#86e6bf' }
  }

  private drawStory(info:FrameInfo, quiet = false) {
    const { ctx, width:W, height:H, s } = this
    const { plan, model, index } = info
    const scene = plan.scenes[Math.min(index, plan.scenes.length - 1)]
    const t = info.phase === 'title' ? 0 : info.phase === 'end' ? scene.duration : info.t
    const beat = beatAt(scene, t)

    // Brand, top left.
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = COLOURS.green; ctx.beginPath(); ctx.arc(60 * s, 62 * s, 9 * s, 0, Math.PI * 2); ctx.fill()
    ctx.font = this.font(34, 800); ctx.fillStyle = COLOURS.ink; ctx.fillText('GridSight', 80 * s, 74 * s)
    const brandW = ctx.measureText('GridSight ').width
    ctx.fillStyle = COLOURS.green; ctx.fillText('AI', 80 * s + brandW, 74 * s)
    ctx.font = this.font(19, 600); ctx.fillStyle = COLOURS.muted; ctx.fillText('Conceptual 3D simulation · See GridSight in Action', 82 * s, 104 * s)

    // Site and engine verdict, top right.
    const viable = plan.verdict === 'viable'
    const verdict = viable ? `Passes all hard gates at ${formatKw(model.itLoadKw)}` : `Fails a hard gate at ${formatKw(model.itLoadKw)}`
    ctx.textAlign = 'right'
    ctx.font = this.font(28, 800); ctx.fillStyle = COLOURS.ink; ctx.fillText(model.site.name, W - 60 * s, 70 * s)
    ctx.font = this.font(21, 700); ctx.fillStyle = viable ? COLOURS.green : COLOURS.amber; ctx.fillText(verdict, W - 60 * s, 100 * s)
    ctx.font = this.font(17, 600); ctx.fillStyle = COLOURS.muted; ctx.fillText(`${model.site.county} · data confidence: ${plan.confidence}`, W - 60 * s, 126 * s)
    ctx.textAlign = 'left'
    if (quiet) return

    // GridSight's seven checks while scene 3 runs.
    if (scene.id === 'analysis') {
      ctx.font = this.font(19, 700)
      const widths = plan.steps.map(step => ctx.measureText(step.label).width + 54 * s), gap = 10 * s
      let x = (W - widths.reduce((a, b) => a + b, 0) - gap * (widths.length - 1)) / 2
      plan.steps.forEach((step, k) => {
        const at = scene.beats.find(b => b.id === step.id)?.at ?? 0, state = t >= at ? step.status : 'pending'
        const y = 150 * s, h = 42 * s, w = widths[k]
        ctx.beginPath(); ctx.roundRect(x, y, w, h, 21 * s); ctx.fillStyle = beat.id === step.id ? 'rgba(20,40,48,0.95)' : COLOURS.panel; ctx.fill()
        ctx.lineWidth = 2 * s; ctx.strokeStyle = STEP_COLOURS[state]; ctx.stroke()
        ctx.fillStyle = STEP_COLOURS[state]; ctx.beginPath(); ctx.arc(x + 21 * s, y + h / 2, 12 * s, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = this.font(15, 800)
        ctx.fillText(state === 'pass' ? '✓' : state === 'fail' ? '✕' : state === 'info' ? 'i' : String(k + 1), x + 21 * s, y + h / 2 + 1 * s)
        ctx.textAlign = 'left'; ctx.font = this.font(19, 700); ctx.fillStyle = state === 'pending' ? COLOURS.muted : COLOURS.ink
        ctx.fillText(step.label, x + 40 * s, y + h / 2 + 1 * s)
        x += w + gap
      })
      ctx.textBaseline = 'alphabetic'
    }

    // Caption band.
    const top = H * (1 - BAND)
    const gradient = ctx.createLinearGradient(0, top - 40 * s, 0, H)
    gradient.addColorStop(0, 'rgba(6,11,15,0)'); gradient.addColorStop(.18, 'rgba(6,11,15,0.9)'); gradient.addColorStop(1, 'rgba(6,11,15,0.96)')
    ctx.fillStyle = gradient; ctx.fillRect(0, top - 40 * s, W, H - top + 40 * s)
    const left = 64 * s, maxWidth = W - 128 * s
    let y = top + 34 * s
    ctx.font = this.font(21, 800); ctx.fillStyle = COLOURS.green
    const kicker = `SCENE ${index + 1} OF ${plan.scenes.length} · ${scene.title.toUpperCase()}`
    ctx.fillText(kicker, left, y)
    if (scene.notice) {
      const kw = ctx.measureText(kicker).width
      ctx.font = this.font(19, 700); ctx.fillStyle = COLOURS.amber
      ctx.fillText(wrapText(text => ctx.measureText(text).width, scene.notice, maxWidth - kw - 30 * s, 1)[0], left + kw + 30 * s, y)
    }
    ctx.font = this.font(40, 800); ctx.fillStyle = COLOURS.ink
    for (const line of wrapText(text => ctx.measureText(text).width, beat.caption, maxWidth, 2)) { y += 50 * s; ctx.fillText(line, left, y) }
    // Facts with the same provenance tags as the walkthrough card.
    y += 26 * s
    let x = left
    for (const fact of beat.facts.slice(0, 4) as StoryFact[]) {
      const tag = this.tagText(fact.tag, plan.confidence)
      ctx.font = this.font(20, 600); const labelW = ctx.measureText(`${fact.label}  `).width
      ctx.font = this.font(20, 800); const valueW = ctx.measureText(fact.value).width
      ctx.font = this.font(15, 700); const tagW = ctx.measureText(tag.text).width + 16 * s
      const w = labelW + valueW + tagW + 34 * s, h = 44 * s
      if (x + w > left + maxWidth) break
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 7 * s); ctx.fillStyle = 'rgba(20,32,39,0.92)'; ctx.fill()
      ctx.lineWidth = 1.5 * s; ctx.strokeStyle = fact.tone === 'fail' ? COLOURS.red : fact.tone === 'pass' ? '#2fb37a' : COLOURS.line; ctx.stroke()
      ctx.textBaseline = 'middle'
      ctx.font = this.font(20, 600); ctx.fillStyle = COLOURS.muted; ctx.fillText(fact.label, x + 12 * s, y + h / 2)
      ctx.font = this.font(20, 800); ctx.fillStyle = fact.tone === 'fail' ? COLOURS.red : COLOURS.ink; ctx.fillText(fact.value, x + 12 * s + labelW, y + h / 2)
      this.pill(x + 12 * s + labelW + valueW + 10 * s, y + 8 * s, tag.text, tag.colour, 15)
      ctx.textBaseline = 'alphabetic'
      x += w + 12 * s
    }

    // Spoken subtitles, centred just above the band.
    if (info.captions) {
      const text = captionAt(plan, model, index, t)
      if (text) {
        ctx.font = this.font(34, 700)
        const lines = wrapText(line => ctx.measureText(line).width, text, 1480 * s, 2)
        const lineH = 46 * s, boxH = lines.length * lineH + 22 * s, boxW = Math.max(...lines.map(line => ctx.measureText(line).width)) + 48 * s
        const by = top - 40 * s - boxH
        ctx.beginPath(); ctx.roundRect((W - boxW) / 2, by, boxW, boxH, 10 * s); ctx.fillStyle = 'rgba(3,6,9,0.82)'; ctx.fill()
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        lines.forEach((line, i) => ctx.fillText(line, W / 2, by + 11 * s + lineH * (i + .5)))
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
      }
    }
  }

  private card(alpha:number) {
    const { ctx, width:W, height:H } = this
    ctx.fillStyle = `rgba(6,11,15,${.84 * alpha})`; ctx.fillRect(0, 0, W, H)
  }

  private centred(text:string, y:number, size:number, weight:number, colour:string, alpha:number, maxWidth = 1500) {
    const ctx = this.ctx
    ctx.font = this.font(size, weight); ctx.fillStyle = colour; ctx.globalAlpha = alpha; ctx.textAlign = 'center'
    let yy = y
    for (const line of wrapText(t => ctx.measureText(t).width, text, maxWidth * this.s, 3)) { ctx.fillText(line, this.width / 2, yy); yy += size * 1.35 * this.s }
    ctx.textAlign = 'left'; ctx.globalAlpha = 1
    return yy
  }

  private drawTitle(info:FrameInfo) {
    const { s } = this, k = info.phaseT, out = clamp01((info.titleSeconds - k) / .8)
    this.card(out)
    const a = out
    const { model, plan } = info
    this.ctx.font = this.font(104, 800)
    const gw = this.ctx.measureText('GridSight ').width, aw = this.ctx.measureText('AI').width
    const x = (this.width - gw - aw) / 2
    this.ctx.globalAlpha = a; this.ctx.fillStyle = COLOURS.ink; this.ctx.fillText('GridSight ', x, 400 * s)
    this.ctx.fillStyle = COLOURS.green; this.ctx.fillText('AI', x + gw, 400 * s); this.ctx.globalAlpha = 1
    let y = this.centred('See GridSight in Action', 480 * s, 40, 700, COLOURS.ink, a)
    y = this.centred('Renewable energy, AI infrastructure and community development', y + 8 * s, 28, 600, COLOURS.muted, a)
    this.centred(`${model.site.name} · ${model.site.county} · ${formatKw(model.itLoadKw)} compute demand`, y + 40 * s, 26, 700, COLOURS.green, a)
    this.centred(`Conceptual simulation. Figures come from GridSight’s site dataset (${plan.confidence}) and its decision engine; buildings, people and benefits are illustrative.`, 900 * s, 21, 600, COLOURS.muted, a, 1400)
  }

  private drawEnd(info:FrameInfo) {
    const { s } = this, a = clamp01(info.phaseT / .9)
    this.card(a)
    const { plan, model } = info
    let y = this.centred('GridSight AI', 300 * s, 84, 800, COLOURS.ink, a)
    y = this.centred('Finding where renewable energy, AI infrastructure and community development could work together.', y + 6 * s, 30, 600, COLOURS.muted, a, 1400)
    const verdict = plan.summary.find(fact => fact.label === 'Screening result')
    const rank = plan.summary.find(fact => fact.label.startsWith('Rank and score'))
    const lines = [
      `${model.site.name}: ${verdict?.value ?? ''}`,
      rank ? `${rank.label}: ${rank.value}` : '',
      `Potential surplus ${formatKw(model.surplusKw)} (not guaranteed) · requested IT load ${formatKw(model.itLoadKw)}`
    ].filter(Boolean)
    y += 30 * s
    for (const line of lines) y = this.centred(line, y, 28, 700, COLOURS.ink, a)
    this.centred(`Prototype demonstration recorded ${info.recordedOn}. Figures: GridSight dataset (${plan.confidence}) and engine results for these settings. Buildings, construction, people and benefit scenes are illustrative; potential benefits are not commitments or verified outcomes.`, 860 * s, 20, 600, COLOURS.muted, a, 1500)
  }
}
