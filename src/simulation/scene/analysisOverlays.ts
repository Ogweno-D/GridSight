// "GridSight at work" overlays for the walkthrough. Each one draws a figure the engine or dataset already holds
// (passed in by the director from the SimulationModel) onto the landscape:
//   energy column  – generation split into community demand, capacity not counted as surplus and potential surplus,
//                    with the requested IT load stood against the surplus (the power gate);
//   density field  – hex shading over the settlement, graded by the site's density against the cap (density gate);
//   slope gauge    – a slab tilted to the site's measured slope beside one at the limit (slope gate);
//   hours ring     – 24 segments round the pad, lit for the engine's covered hours at the requested load;
//   blueprint      – ghost outlines of the proposed facility (cyan if the site passes, red if it fails);
//   verdict        – ground glow and badge with the engine's verdict.
// Shapes, sizes and placement are illustrative; heights and angles are drawn from the real figures.
import * as THREE from 'three'
import { COLUMN_AT, COMMUNITY_HUB, PADS } from './layout'
import { dynamic, seeded } from './kit'
import { sceneLabel, type LabelTone, type SceneLabel } from './labels'
import { groundAt } from './terrain'
import { zoneGlow } from './facilities'
import { FLOW_COLOURS } from '../palette'

const ease = (p:number) => { const t = Math.max(0, Math.min(1, p)); return t * t * (3 - 2 * t) }
const glowMaterial = (colour:string, opacity = 1) => new THREE.MeshStandardMaterial({ color:colour, emissive:colour, emissiveIntensity:.35, roughness:.5, transparent:opacity < 1, opacity })
const label = (parent:THREE.Object3D, title:string, x:number, y:number, z:number, variant = '') => { const l = sceneLabel(title, '', 'plain', variant); l.object.position.set(x, y, z); parent.add(l.object); return l }
const show = (l:SceneLabel, visible:boolean, title?:string, detail?:string, tone?:LabelTone) => { l.object.visible = visible; if (visible && title !== undefined) l.setText(title, detail, tone) }

// ── Energy column ─────────────────────────────────────────────────────────────────────────────────────
export interface ColumnFigures { capacityKw:number; communityKw:number; heldKw:number; surplusKw:number; itKw:number; remainingKw:number; text:{ capacity:string; community:string; held:string; surplus:string; it:string; over:string } }
export interface ColumnShow { frame:number; community:number; held:number; surplus:number; it:number; /** Label only the surplus segment. */ focus?:'surplus'; /** Camera zoom: keeps label spacing constant on screen. */ zoom?:number }
export interface EnergyColumn { group:THREE.Group; set(figures:ColumnFigures, shown:ColumnShow):void }

const COLUMN_HEIGHT = 11, LABEL_GAP = 2.4, LABEL_GAP_ZOOM = 2.1

export function createEnergyColumn():EnergyColumn {
  const [cx, cz] = COLUMN_AT, y = groundAt(cx, cz)
  const group = dynamic(new THREE.Group()); group.position.set(cx, y, cz); group.visible = false
  const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)
  const segment = (colour:string, width:number, x:number, opacity = 1) => { const mesh = new THREE.Mesh(unit, glowMaterial(colour, opacity)); mesh.scale.set(width, .001, width); mesh.position.x = x; mesh.castShadow = true; group.add(mesh); return mesh }
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.6, .25, 2.6), new THREE.MeshStandardMaterial({ color:'#1b262d', roughness:.7 })); plinth.position.set(.8, .12, 0); group.add(plinth)
  const community = segment(FLOW_COLOURS.community, 1.7, 0), held = segment('#6b7b84', 1.7, 0), surplus = segment(FLOW_COLOURS.potential, 1.7, 0)
  const it = segment(FLOW_COLOURS.supply, 1.05, 1.95), over = segment(FLOW_COLOURS.shortfall, 1.05, 1.95, .85)
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(unit), new THREE.LineBasicMaterial({ color:'#cfe9df', transparent:true, opacity:.7 }))
  frame.scale.set(1.85, .001, 1.85); group.add(frame)
  const labels = { community:label(group, '', 0, 0, 0), held:label(group, '', 0, 0, 0), surplus:label(group, '', 0, 0, 0), capacity:label(group, '', 0, 0, 0), it:label(group, '', 0, 0, 0) }
  for (const l of Object.values(labels)) l.object.center.set(1, .5)
  labels.it.object.center.set(0, .5)
  const set = (f:ColumnFigures, s:ColumnShow) => {
    group.visible = s.frame > .01
    if (!group.visible) return
    const k = COLUMN_HEIGHT / Math.max(1, f.capacityKw, f.communityKw + f.heldKw + f.itKw)
    const hc = f.communityKw * k * ease(s.community), hh = f.heldKw * k * ease(s.held), hs = f.surplusKw * k * ease(s.surplus)
    community.scale.y = Math.max(.001, hc); held.position.y = hc; held.scale.y = Math.max(.001, hh); surplus.position.y = hc + hh; surplus.scale.y = Math.max(.001, hs)
    const top = f.capacityKw * k * ease(s.frame)
    frame.scale.y = Math.max(.001, top); frame.material.opacity = .7 * ease(s.frame)
    // The requested load stands beside the surplus, from the same base: what pokes above it is the shortfall.
    const base = (f.communityKw + f.heldKw) * k, shortKw = Math.max(0, -f.remainingKw), grow = ease(s.it)
    const within = (f.itKw - shortKw) * k * grow, beyond = shortKw * k * grow
    it.position.y = base; it.scale.y = Math.max(.001, within); it.visible = s.it > .01
    over.position.y = base + within; over.scale.y = Math.max(.001, beyond); over.visible = s.it > .01 && shortKw > 0
    // Left-hand labels sit at their segment's middle, pushed apart (bottom up) so they never overlap.
    const only = s.focus === 'surplus'
    const left:[SceneLabel, boolean, number][] = [
      [labels.community, !only && s.community > .6, hc / 2], [labels.held, !only && s.held > .6 && f.heldKw > 0, hc + hh / 2],
      [labels.surplus, s.surplus > .6, hc + hh + hs / 2], [labels.capacity, !only && s.frame > .6, top + .6]]
    const gap = LABEL_GAP * LABEL_GAP_ZOOM / Math.max(.5, s.zoom ?? LABEL_GAP_ZOOM)
    let floor = -Infinity
    for (const [l, visible, at] of left) { if (!visible) continue; const ly = Math.max(at, floor + gap); l.object.position.set(-1.05, ly, 0); floor = ly }
    labels.it.object.position.set(2.6, base + (within + beyond) / 2, 0)
    show(labels.capacity, left[3][1], 'Total generation', f.text.capacity, 'dataset')
    show(labels.community, left[0][1], 'Community demand · served first', f.text.community, 'dataset')
    show(labels.held, left[1][1], 'Not counted as surplus', f.text.held, 'plain')
    show(labels.surplus, left[2][1], 'Potential surplus · not guaranteed', f.text.surplus, 'dataset')
    show(labels.it, s.it > .6, shortKw > 0 ? 'Requested IT load · exceeds surplus' : 'Requested IT load · fits', shortKw > 0 ? `${f.text.it} · short ${f.text.over}` : f.text.it, shortKw > 0 ? 'warn' : 'pass')
  }
  return { group, set }
}

// ── Population-density field ───────────────────────────────────────────────────────────────────────────
export interface DensityField { group:THREE.Group; set(progress:number, ratio:number, passes:boolean, text:string, time:number):void }

export function createDensityField():DensityField {
  const group = dynamic(new THREE.Group()); group.visible = false
  const [x0, z0, x1, z1] = PADS.community, r = 1.25, hx = r * Math.sqrt(3), hz = r * 1.5
  const [cx, cz] = [-16, 19.5], random = seeded(5)
  const cells:{ x:number; z:number; weight:number; distance:number }[] = []
  for (let row = 0, z = z0 + .8; z < z1 - .4; row++, z += hz) for (let x = x0 + .8 + (row % 2) * hx / 2; x < x1 - .3; x += hx) {
    const distance = Math.hypot(x - cx, z - cz)
    cells.push({ x, z, distance, weight:.45 + .85 * Math.exp(-(distance ** 2) / (2 * 8.5 ** 2)) + (random() - .5) * .18 })
  }
  const maxDistance = Math.max(...cells.map(cell => cell.distance))
  const tiles = new THREE.InstancedMesh(new THREE.CylinderGeometry(r * .93, r * .93, 1, 6).translate(0, .5, 0), new THREE.MeshBasicMaterial({ transparent:true, opacity:.62, depthWrite:false, toneMapped:false }), cells.length)
  tiles.frustumCulled = false; tiles.renderOrder = 5; group.add(tiles)
  const floor = Math.max(...cells.map(cell => groundAt(cell.x, cell.z))) + 2.5
  const hub = label(group, '', COMMUNITY_HUB[0] + 1.6, floor + 3.2, 19.5, 'gauge')
  const low = new THREE.Color('#2fb3a0'), mid = new THREE.Color('#e7c75a'), high = new THREE.Color('#e0564d'), colour = new THREE.Color()
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3(), q = new THREE.Quaternion()
  let lastKey = ''
  const set = (progress:number, ratio:number, passes:boolean, text:string, time:number) => {
    group.visible = progress > .01
    if (!group.visible) return
    const key = `${progress.toFixed(3)}|${ratio}|${passes}|${Math.floor(time * 8)}`
    if (key === lastKey) return
    lastKey = key
    cells.forEach((cell, i) => {
      // Shade = the site's density relative to the cap, spread illustratively over the settlement.
      const value = ratio * cell.weight
      colour.copy(value < .5 ? low : mid).lerp(value < .5 ? mid : high, value < .5 ? value * 2 : Math.min(1, (value - .5) * (passes ? 1.2 : 2.4)))
      tiles.setColorAt(i, colour)
      const reveal = ease((progress * (maxDistance + 6) - cell.distance) / 6)
      const h = (.12 + Math.min(1.6, value) * .9) * reveal
      tiles.setMatrixAt(i, matrix.compose(position.set(cell.x, floor, cell.z), q, scale.set(reveal ? 1 : 0, Math.max(.001, h), reveal ? 1 : 0)))
    })
    tiles.instanceMatrix.needsUpdate = true; if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true
    show(hub, progress > .5, passes ? 'Population density · within cap' : 'Population density · above cap', text, passes ? 'pass' : 'warn')
  }
  return { group, set }
}

// ── Slope gauge ─────────────────────────────────────────────────────────────────────────────────────────
export interface SlopeGauge { group:THREE.Group; set(progress:number, measuredDeg:number, limitDeg:number, passes:boolean, text:{ measured:string; limit:string }):void }

export function createSlopeGauge():SlopeGauge {
  const cx = 26, cz = 20, y = groundAt(cx, cz) + 5.9, depth = 14, width = 5
  const group = dynamic(new THREE.Group()); group.position.set(cx, y, cz); group.visible = false
  // A flat reference slab (0°) shows what level ground would look like.
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, .06, depth), new THREE.MeshBasicMaterial({ color:'#cfe9df', transparent:true, opacity:.35, depthWrite:false }))
  group.add(base)
  // A dark backdrop behind the gauge (seen side-on from the east) keeps the angles readable over busy terrain.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(depth + 2.4, 6.4), new THREE.MeshBasicMaterial({ color:'#0b141a', transparent:true, opacity:.82, toneMapped:false }))
  backdrop.rotation.y = Math.PI / 2; backdrop.position.set(-width / 2 - .4, 1.9, 0); group.add(backdrop)
  // Slabs hinge on their southern edge so the northern edge rises by the slope angle.
  const slab = (material:THREE.Material, thickness:number) => { const pivot = new THREE.Group(); pivot.position.z = depth / 2; const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, depth).translate(0, thickness / 2, -depth / 2), material); pivot.add(mesh); group.add(pivot); return { pivot, mesh } }
  const measuredMaterial = glowMaterial('#33d49a', .92)
  const measured = slab(measuredMaterial, .4)
  const limitMaterial = new THREE.MeshBasicMaterial({ color:FLOW_COLOURS.shortfall, transparent:true, opacity:.3, depthWrite:false, side:THREE.DoubleSide })
  const limit = slab(limitMaterial, .1)
  const limitEdges = new THREE.LineSegments(new THREE.EdgesGeometry(limit.mesh.geometry), new THREE.LineBasicMaterial({ color:FLOW_COLOURS.shortfall }))
  limit.pivot.add(limitEdges)
  const measuredLabel = label(group, '', 0, 0, 0, 'gauge'), limitLabel = label(group, '', 0, 0, 0)
  measuredLabel.object.center.set(0, .5); limitLabel.object.center.set(0, .5)
  const set = (progress:number, measuredDeg:number, limitDeg:number, passes:boolean, text:{ measured:string; limit:string }) => {
    group.visible = progress > .01
    if (!group.visible) return
    const p = ease(progress), a = THREE.MathUtils.degToRad(measuredDeg) * p, b = THREE.MathUtils.degToRad(limitDeg) * Math.min(1, p * 1.4)
    measured.pivot.rotation.x = a; limit.pivot.rotation.x = b
    measuredMaterial.color.set(passes ? '#33d49a' : '#e15f57'); measuredMaterial.emissive.set(passes ? '#33d49a' : '#e15f57')
    // Labels sit just past each slab's raised (northern) end.
    measuredLabel.object.position.set(width / 2, Math.sin(a) * depth - .3, depth / 2 - Math.cos(a) * depth - .6)
    limitLabel.object.position.set(width / 2, Math.sin(b) * depth + .5, depth / 2 - Math.cos(b) * depth - .6)
    show(measuredLabel, progress > .6, passes ? 'Measured slope · within limit' : 'Measured slope · too steep', text.measured, passes ? 'pass' : 'warn')
    show(limitLabel, progress > .6, 'Screening limit', text.limit, 'plain')
  }
  return { group, set }
}

// ── 24-hour ring ────────────────────────────────────────────────────────────────────────────────────────
export interface HoursRing { group:THREE.Group; set(progress:number, covered:number[], hour:number, title:string):void }

export function createHoursRing():HoursRing {
  const cx = 26, cz = 20, inner = 11.3, outer = 12.7, steps = 4, gap = .025
  const group = dynamic(new THREE.Group()); group.position.set(cx, groundAt(cx, cz) + .32, cz); group.visible = false
  const positions:number[] = []
  const at = (angle:number, radius:number) => [Math.sin(angle) * radius, 0, -Math.cos(angle) * radius]
  for (let h = 0; h < 24; h++) for (let s = 0; s < steps; s++) {
    const a0 = (h + gap + (1 - 2 * gap) * s / steps) / 24 * Math.PI * 2, a1 = (h + gap + (1 - 2 * gap) * (s + 1) / steps) / 24 * Math.PI * 2
    positions.push(...at(a0, inner), ...at(a1, outer), ...at(a0, outer), ...at(a0, inner), ...at(a1, inner), ...at(a1, outer))
  }
  const perHour = steps * 6
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3))
  const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, opacity:.9, depthWrite:false, toneMapped:false, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-6 }))
  ring.renderOrder = 4; group.add(ring)
  const ticks = [0, 6, 12, 18].map(h => { const [x, , z] = at(h / 24 * Math.PI * 2, outer + 1.3); const l = label(group, `${String(h).padStart(2, '0')}:00`, x, .2, z, 'tick'); l.object.center.set(.5, .5); return l })
  const title = label(group, '', 0, 1.2, -outer - 2.2, 'gauge')
  const on = new THREE.Color('#33d49a'), off = new THREE.Color('#33434b'), now = new THREE.Color('#ffffff')
  let lastKey = ''
  const set = (progress:number, covered:number[], hour:number, text:string) => {
    group.visible = progress > .01
    if (!group.visible) return
    const key = covered.join(',') + '|' + hour
    if (key !== lastKey) {
      lastKey = key
      const colours = geometry.attributes.color as THREE.BufferAttribute, c = new THREE.Color()
      for (let h = 0; h < 24; h++) { c.copy(covered.includes(h) ? on : off); if (h === hour) c.lerp(now, .45); for (let v = 0; v < perHour; v++) colours.setXYZ(h * perHour + v, c.r, c.g, c.b) }
      colours.needsUpdate = true
    }
    geometry.setDrawRange(0, Math.ceil(ease(progress) * 24) * perHour)
    ticks.forEach(t => { t.object.visible = progress > .6 })
    show(title, progress > .6, 'Hours covered (Decision Agent)', text, 'dataset')
  }
  return { group, set }
}

// ── Blueprint of the proposed facility ──────────────────────────────────────────────────────────────────
export interface Blueprint { group:THREE.Group; set(progress:number, passes:boolean, modules:number):void }

export function createBlueprint(podSpots:THREE.Vector3[]):Blueprint {
  const group = dynamic(new THREE.Group()); group.visible = false
  const y = groundAt(26, 20), unit = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), edges = new THREE.EdgesGeometry(unit)
  const fill = new THREE.MeshBasicMaterial({ color:'#7fe7ff', transparent:true, opacity:.1, depthWrite:false, toneMapped:false })
  const line = new THREE.LineBasicMaterial({ color:'#7fe7ff', transparent:true, opacity:.9, toneMapped:false })
  const ghost = (w:number, h:number, d:number, x:number, gy:number, z:number) => {
    const holder = new THREE.Group(); holder.position.set(x, gy, z); holder.scale.set(w, h, d)
    holder.add(new THREE.Mesh(unit, fill), new THREE.LineSegments(edges, line)); group.add(holder); return holder
  }
  ghost(13, 4.6, 8, 26, y, 17.5); ghost(1.6, 1.4, 1.3, 18.6, y, 12.6)
  for (const z of [14.6, 18.6]) ghost(2.8, 1.8, 3.2, 35.2, y, z)
  const pods = podSpots.map(spot => ghost(3.2, 2.5, 3.6, spot.x, spot.y, spot.z))
  const by = groundAt(9.25, 14.25)
  for (const x of [7.7, 10.2, 12.7]) ghost(2.2, 1.8, 4.4, x, by, 14.85)
  const set = (progress:number, passes:boolean, modules:number) => {
    group.visible = progress > .01
    if (!group.visible) return
    const colour = passes ? '#7fe7ff' : '#ff7a70'
    fill.color.set(colour); line.color.set(colour)
    fill.opacity = .1 * progress; line.opacity = .9 * progress
    pods.forEach((pod, k) => { pod.visible = k < modules })
  }
  return { group, set }
}

// ── Verdict ─────────────────────────────────────────────────────────────────────────────────────────────
export interface Verdict { group:THREE.Group; set(progress:number, passes:boolean, title:string, detail:string, time:number, animate:boolean):void }

export function createVerdict():Verdict {
  const y = groundAt(26, 20), group = dynamic(new THREE.Group()); group.visible = false
  const glow = zoneGlow('#33d49a', 12.5, 12, new THREE.Vector3(26, y + .26, 20))
  group.add(glow.mesh)
  const badge = label(group, '', 26, y + 10.5, 20, 'verdict')
  const set = (progress:number, passes:boolean, title:string, detail:string, time:number, animate:boolean) => {
    group.visible = progress > .01
    if (!group.visible) return
    glow.material.color.set(passes ? '#33d49a' : FLOW_COLOURS.shortfall)
    glow.material.opacity = ease(progress) * (.32 + (animate ? .1 * Math.sin(time * 2.4) : 0))
    show(badge, progress > .3, title, detail, passes ? 'pass' : 'warn')
  }
  return { group, set }
}
