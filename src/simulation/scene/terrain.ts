// Diorama landscape: highland plateau with a reservoir, a river valley, roads and a red-soil plinth.
import * as THREE from 'three'
import { DAM, LAKE, PADS, RIVER, ROADS, WORLD, distanceToPolyline, insideRect, type XZ } from './layout'
import { Kit, box, dynamic, stripeTexture } from './kit'

const smooth = (edge0:number, edge1:number, x:number) => { const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0))); return t * t * (3 - 2 * t) }
const gauss = (x:number, z:number, cx:number, cz:number, r:number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * r * r))

function flatness(x:number, z:number) {
  let flat = 0
  for (const rect of Object.values(PADS)) {
    const dx = Math.max(rect[0] - x, 0, x - rect[2]), dz = Math.max(rect[1] - z, 0, z - rect[3])
    flat = Math.max(flat, 1 - smooth(0, 3, Math.hypot(dx, dz)))
  }
  return flat
}
const undulation = (x:number, z:number) => .32 * Math.sin(.23 * x + .4) * Math.cos(.19 * z) + .18 * Math.sin(.11 * x - .13 * z + 1.3) + .12 * Math.cos(.37 * x + .29 * z)
// The escarpment is notched where the dam sits so its downstream face is visible.
const notch = (x:number) => smooth(-30, -26.5, x) * (1 - smooth(-17.5, -14, x))
const plateau = (x:number, z:number) => { const n = notch(x); return 6.2 * (1 - smooth(-17 - 3.5 * n, -12 - 4 * n, z)) * (1 - smooth(-4.5, 0, x)) }
const lakeEllipse = (x:number, z:number) => ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2

/** Ground height ignoring water carving (roads, bridges, poles). */
export function groundAt(x:number, z:number):number {
  const hills = 2.8 * gauss(x, z, -37, -32, 5.5) + 2.2 * gauss(x, z, -9, -32, 4.5)
  return plateau(x, z) + hills + (1 - flatness(x, z)) * undulation(x, z)
}
/** Terrain surface height including the lake basin and river channel. */
export function heightAt(x:number, z:number):number {
  const lake = 1.35 * (1 - smooth(.5, 1.12, lakeEllipse(x, z)))
  const river = .95 * (1 - smooth(.7, 2.1, distanceToPolyline(x, z, RIVER)))
  return groundAt(x, z) - lake - river
}
export const isWater = (x:number, z:number, margin = 0) => lakeEllipse(x, z) < 1.15 + margin || distanceToPolyline(x, z, RIVER) < 1.6 + margin * 2

const PALETTES = {
  highland:{ low:['#5c7f3d', '#76924a'], top:['#4f8a3e', '#5f9748'], bank:'#46773a', soil:'#7a5c3c' },
  arid:{ low:['#a98f5b', '#bba26b'], top:['#9c8452', '#a8915e'], bank:'#6f7d45', soil:'#8a5a3a' }
}
export type Climate = keyof typeof PALETTES

export interface Terrain {
  group:THREE.Group; setClimate(climate:Climate):void; water:THREE.Material[]; update(time:number):void
  /** Walkthrough only: blends in an illustrative slope shading of the scene's own terrain, graded against `limitDeg`. */
  setSlopeOverlay(mix:number, limitDeg:number):void
}

export function createTerrain(kit:Kit):Terrain {
  const group = new THREE.Group()
  const segX = 120, segZ = 97
  const width = WORLD.x1 - WORLD.x0, depth = WORLD.z1 - WORLD.z0
  const geometry = new THREE.PlaneGeometry(width, depth, segX, segZ)
  geometry.rotateX(-Math.PI / 2)
  const position = geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < position.count; i++) position.setY(i, heightAt(position.getX(i), position.getZ(i)))
  geometry.computeVertexNormals()
  const colours = Object.fromEntries((Object.keys(PALETTES) as Climate[]).map(climate => {
    const palette = PALETTES[climate], out = new Float32Array(position.count * 3), colour = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color()
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i), y = position.getY(i)
      const mix = .5 + .5 * Math.sin(x * .31 + z * .17) * Math.cos(z * .23 - x * .07)
      const top = y > 4.6
      a.set(top ? palette.top[0] : palette.low[0]); b.set(top ? palette.top[1] : palette.low[1]); colour.copy(a).lerp(b, mix)
      const slope = Math.abs(heightAt(x + .5, z) - heightAt(x - .5, z)) + Math.abs(heightAt(x, z + .5) - heightAt(x, z - .5))
      if (slope > .9) colour.lerp(new THREE.Color(palette.soil), Math.min(1, (slope - .9) * .8))
      const bank = Math.min(distanceToPolyline(x, z, RIVER), Math.sqrt(lakeEllipse(x, z)) * 4 - 3)
      if (bank < 4) colour.lerp(new THREE.Color(palette.bank), 1 - bank / 4)
      if (insideRect(x, z, PADS.community, -1)) colour.lerp(new THREE.Color('#8f7a55'), .25)
      out.set([colour.r, colour.g, colour.b], i * 3)
    }
    return [climate, out]
  })) as Record<Climate, Float32Array>
  geometry.setAttribute('color', new THREE.BufferAttribute(colours.highland.slice(), 3))
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:1, flatShading:true }))
  ground.receiveShadow = true
  group.add(dynamic(ground))

  group.add(dynamic(skirt(segX, segZ, width, depth)))
  // Plinth with a faint emerald rim, echoing the dashboard's accent.
  box(group, [width + 3, 1.4, depth + 3], kit.mat('#121d24', { rough:.6 }), [0, -5.6, 0])
  const rim = kit.mat('#33d49a', { emissive:'#33d49a', glow:.8 })
  for (const [w, d, x, z] of [[width + 3, .14, 0, depth / 2 + 1.5], [width + 3, .14, 0, -depth / 2 - 1.5], [.14, depth + 3, width / 2 + 1.5, 0], [.14, depth + 3, -width / 2 - 1.5, 0]]) box(group, [w, .1, d], rim, [x, -4.22, z])

  // Water: reservoir and river surfaces.
  const waterMaterial = new THREE.MeshStandardMaterial({ color:'#2f6f8c', roughness:.18, metalness:.15, transparent:true, opacity:.88, emissive:'#0d3346', emissiveIntensity:.35 })
  const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 48), waterMaterial)
  lake.rotation.x = -Math.PI / 2; lake.scale.set(LAKE.rx * 1.08, LAKE.rz * 1.08, 1); lake.position.set(LAKE.x, LAKE.water, LAKE.z)
  group.add(dynamic(lake))
  group.add(dynamic(new THREE.Mesh(ribbon(RIVER, 2.5, (x, z) => groundAt(x, z) - .5, .6), waterMaterial)))

  // Roads: tarmac with a dashed centre line, murram (laterite) side roads.
  const tarmac = kit.mat('#3c4347', { rough:.95 }), murram = kit.mat('#9a5a3b', { rough:1 })
  for (const material of [tarmac, murram]) { material.polygonOffset = true; material.polygonOffsetFactor = -2; material.polygonOffsetUnits = -2 }
  const roadHeight = (x:number, z:number) => (isWater(x, z, .4) ? groundAt(x, z) + .3 : groundAt(x, z)) + .1
  for (const road of ROADS) group.add(new THREE.Mesh(ribbon(road.points, road.width, roadHeight), road.surface === 'tarmac' ? tarmac : murram))
  const dashTexture = stripeTexture('dash'); dashTexture.repeat.set(70, 1)
  const centreLine = new THREE.Mesh(ribbon(ROADS[0].points, .12, (x, z) => roadHeight(x, z) + .02), new THREE.MeshBasicMaterial({ color:'#d8d4c4', alphaMap:dashTexture, transparent:true, opacity:.8 }))
  group.add(dynamic(centreLine))
  // Bridge where the main road crosses the river.
  const deck = kit.mat('#a7a59d')
  const bridgeX = -29.9, bridgeZ = 5.05, bridgeY = groundAt(bridgeX, bridgeZ) + .12
  box(group, [5, .35, 3], deck, [bridgeX, bridgeY, bridgeZ])
  for (const dz of [-1.45, 1.45]) box(group, [5, .45, .12], deck, [bridgeX, bridgeY + .35, bridgeZ + dz])

  // Dam wall across the reservoir outlet with spillway gates.
  const concrete = kit.mat('#b9b6ad', { rough:.9 })
  const damShape = new THREE.Shape([new THREE.Vector2(-.6, DAM.crest), new THREE.Vector2(.6, DAM.crest), new THREE.Vector2(2.6, 2.2), new THREE.Vector2(-.9, 2.2)])
  const damGeometry = new THREE.ExtrudeGeometry(damShape, { depth:DAM.x1 - DAM.x0, bevelEnabled:false })
  damGeometry.rotateY(-Math.PI / 2)
  const dam = new THREE.Mesh(damGeometry, concrete)
  dam.position.set(DAM.x1, 0, DAM.z); group.add(dam)
  const gate = kit.mat('#4d5b63', { metal:.4, rough:.5 })
  for (const x of [-23.6, -22, -20.4]) box(group, [1.1, .9, 1.1], gate, [x, DAM.crest, DAM.z - .1])
  box(group, [DAM.x1 - DAM.x0, .18, .35], kit.mat('#d9d6cc'), [(DAM.x0 + DAM.x1) / 2, DAM.crest, DAM.z - .55])

  // Slope shading (walkthrough): green where the scene's terrain is gentle, amber towards the limit, red beyond it.
  // The diorama's relief is illustrative; the slope gate itself uses the site's measured slope from the dataset.
  let climate:Climate = 'highland', overlayMix = 0, overlayLimit = 0, slopeColours:Float32Array | null = null
  const slopeRamp = (limitDeg:number) => {
    const out = new Float32Array(position.count * 3), colour = new THREE.Color()
    const flat = new THREE.Color('#2fb37a'), near = new THREE.Color('#e7c75a'), steep = new THREE.Color('#e0564d')
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i)
      const degrees = Math.atan(Math.hypot(heightAt(x + .5, z) - heightAt(x - .5, z), heightAt(x, z + .5) - heightAt(x, z - .5))) * 180 / Math.PI
      const k = degrees / Math.max(1, limitDeg)
      colour.copy(k < 1 ? flat : near).lerp(k < 1 ? near : steep, k < 1 ? k * k : Math.min(1, (k - 1) * 2))
      out.set([colour.r, colour.g, colour.b], i * 3)
    }
    return out
  }
  const applyColours = () => {
    const attribute = geometry.attributes.color as THREE.BufferAttribute, base = colours[climate]
    if (overlayMix <= 0 || !slopeColours) attribute.copyArray(base)
    else { const target = attribute.array as Float32Array; for (let i = 0; i < base.length; i++) target[i] = base[i] + (slopeColours[i] - base[i]) * overlayMix }
    attribute.needsUpdate = true
  }
  const setClimate = (next:Climate) => { climate = next; applyColours() }
  const setSlopeOverlay = (mix:number, limitDeg:number) => {
    const rounded = Math.round(Math.max(0, Math.min(1, mix)) * 40) / 40
    if (rounded > 0 && limitDeg !== overlayLimit) { slopeColours = slopeRamp(limitDeg); overlayLimit = limitDeg }
    else if (rounded === overlayMix) return
    overlayMix = rounded; applyColours()
  }
  const update = (time:number) => { waterMaterial.emissiveIntensity = .3 + .06 * Math.sin(time * .8) }
  return { group, setClimate, water:[waterMaterial], update, setSlopeOverlay }
}

/** A flat strip following a polyline, draped on the given height function. */
export function ribbon(points:XZ[], width:number, height:(x:number, z:number) => number, step = .8):THREE.BufferGeometry {
  const samples:THREE.Vector2[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector2(...points[i]), b = new THREE.Vector2(...points[i + 1])
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / step))
    for (let k = 0; k < n; k++) samples.push(a.clone().lerp(b, k / n))
  }
  samples.push(new THREE.Vector2(...points[points.length - 1]))
  const positions:number[] = [], uvs:number[] = [], index:number[] = []
  let travelled = 0
  samples.forEach((p, i) => {
    const prev = samples[Math.max(0, i - 1)], next = samples[Math.min(samples.length - 1, i + 1)]
    const dir = next.clone().sub(prev).normalize(), normal = new THREE.Vector2(-dir.y, dir.x).multiplyScalar(width / 2)
    if (i) travelled += p.distanceTo(samples[i - 1])
    for (const side of [1, -1]) { const x = p.x + normal.x * side, z = p.y + normal.y * side; positions.push(x, height(x, z), z); uvs.push(travelled / 4, side > 0 ? 1 : 0) }
    if (i) { const o = (i - 1) * 2; index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3) }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index); geometry.computeVertexNormals()
  // Ribbons may wind either way; make sure they face up.
  const normals = geometry.attributes.normal as THREE.BufferAttribute
  if (normals.getY(0) < 0) { for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]; geometry.setIndex(index); geometry.computeVertexNormals() }
  return geometry
}

/** Soil cross-section around the diorama edge: red laterite fading to dark subsoil. */
function skirt(segX:number, segZ:number, width:number, depth:number):THREE.Mesh {
  const positions:number[] = [], colours:number[] = []
  const top = new THREE.Color('#8a4b2c'), bottom = new THREE.Color('#2a1d15')
  const edge = (from:XZ, to:XZ, steps:number) => {
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps
      const ax = from[0] + (to[0] - from[0]) * t0, az = from[1] + (to[1] - from[1]) * t0
      const bx = from[0] + (to[0] - from[0]) * t1, bz = from[1] + (to[1] - from[1]) * t1
      const ay = heightAt(ax, az), by = heightAt(bx, bz), floor = -4.9
      positions.push(ax, ay, az, bx, floor, bz, bx, by, bz, ax, ay, az, ax, floor, az, bx, floor, bz)
      for (const c of [top, bottom, top, top, bottom, bottom]) colours.push(c.r, c.g, c.b)
    }
  }
  const { x0, x1, z0, z1 } = WORLD
  edge([x0, z1], [x1, z1], segX); edge([x1, z1], [x1, z0], segZ); edge([x1, z0], [x0, z0], segX); edge([x0, z0], [x0, z1], segZ)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:1, side:THREE.DoubleSide }))
}

export { smooth }
