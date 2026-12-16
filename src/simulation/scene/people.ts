// Walkthrough cast: residents, construction crews, technicians, trainees and local suppliers, plus a few vehicles.
// Everything here is illustrative: the figures act out possible scenarios and carry no data. All people share three
// instanced meshes (clothes, skin, hard hats), so a crowd costs three draw calls.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { COMMUNITY_HUB, KIOSK_AT, TENT_AT, type XZ } from './layout'
import { Kit, box, cyl, dynamic, mergeStatic, seeded } from './kit'
import { groundAt } from './terrain'

export type CastGroup = 'residents' | 'builders' | 'technicians' | 'operators' | 'kiosk' | 'trainees' | 'apprentices' | 'busy'
type Activity = 'walk' | 'work' | 'stand' | 'sit' | 'play'
interface Person { group:CastGroup; at:XZ; path?:XZ[]; speed:number; activity:Activity; facing:number; outfit:string; hat?:string; scale:number; phase:number }

const SKIN = ['#4a2c1d', '#5b3624', '#6e4630', '#3d2418', '#7a5038']
const CASUAL = ['#c0392b', '#2e86c1', '#f4d03f', '#8e44ad', '#27ae60', '#e67e22', '#ecf0f1', '#1abc9c', '#d35400', '#5d6d7e']
const HI_VIS = ['#ff8c1a', '#c8e63c']

function cast():Person[] {
  const random = seeded(31), people:Person[] = []
  const add = (group:CastGroup, activity:Activity, at:XZ, extra:Partial<Person> = {}) => people.push({
    group, activity, at, speed:.9 + random() * .5, facing:random() * Math.PI * 2, outfit:CASUAL[Math.floor(random() * CASUAL.length)], scale:1, phase:random() * 10, ...extra
  })
  // Residents going about their day (shown throughout the walkthrough).
  for (const [x, z] of [[-25, 17.4], [-24, 19.1], [-22.4, 17.7], [-21.4, 19.3], [-23.6, 16.7], [-22, 18.6]] as XZ[]) add('residents', 'play', [x, z], { scale:.74 })
  for (const x of [-12.8, -11.6, -10.4]) add('residents', 'stand', [x, 24.75], { facing:Math.PI / 2 })
  add('residents', 'walk', [-14, 27.6], { path:[[-14, 27.6], [-9, 27.6], [-9, 24], [-14, 24], [-14, 27.6]] })
  add('residents', 'walk', [-9, 24], { path:[[-9, 24], [-14, 24], [-14, 27.6], [-9, 27.6], [-9, 24]] })
  add('residents', 'walk', [-14, 7], { path:[[-14, 7], [-5, 7]] })
  add('residents', 'walk', [-6, 7.1], { path:[[-6, 7.1], [-13.5, 7.1]] })
  add('residents', 'stand', [-9.6, 7.05], { facing:0 })
  add('residents', 'stand', [-12.1, 19.4]); add('residents', 'stand', [-10.6, 19.5])
  add('residents', 'walk', [-15.3, 9], { path:[[-15.3, 9], [-15.3, 29]] })
  add('residents', 'walk', [-20, 14.7], { path:[[-20, 14.7], [-7, 14.7]] })
  add('residents', 'walk', [-24, 23.2], { path:[[-24, 23.2], [-8, 23.2]] })
  add('residents', 'stand', [-6.8, 17.6])
  // Market and street activity grows if the project brings more customers (benefits scene).
  for (const [x, z] of [[-13.6, 26.9], [-12, 27.2], [-10.2, 26.9], [-9.4, 25.4], [-11.9, 9.95], [-7.8, 7.4], [-4.8, 10.6], [-14.4, 15]] as XZ[]) add('busy', random() > .4 ? 'stand' : 'walk', [x, z], { path:random() > .5 ? [[x, z], [x + 2.2, z + .2]] : undefined })
  // Construction crew (hi-vis, hard hats).
  for (const [x, z] of [[20, 14], [23.2, 13.2], [30.4, 13], [33.4, 22.2], [21.2, 24.6], [25, 29.4], [31.2, 29.6]] as XZ[]) add('builders', 'work', [x, z], { outfit:HI_VIS[Math.floor(random() * 2)], hat:random() > .3 ? '#ffd21f' : '#ffffff' })
  add('builders', 'walk', [18.5, 10.5], { outfit:HI_VIS[0], hat:'#ffd21f', path:[[18.5, 10.5], [18.5, 23], [34, 23]] })
  add('builders', 'walk', [34, 12], { outfit:HI_VIS[1], hat:'#ffffff', path:[[34, 12], [34, 25], [20, 25]] })
  // Technicians at the cooling yard, transformer and battery containers.
  for (const [x, z, f] of [[33.6, 16.6, 0], [36.9, 16.6, Math.PI], [35.2, 20.6, Math.PI / 2], [18.6, 14, Math.PI / 2], [11.6, 18.2, Math.PI / 2]] as [number, number, number][]) add('technicians', 'work', [x, z], { outfit:'#2457a6', hat:'#ffffff', facing:f })
  // Operations staff walking between the gate and the hall entrance.
  for (const [k, outfit] of ['#3d4b6e', '#6b2d4f', '#2f6b5a'].entries()) add('operators', 'walk', [22, 9.8], { outfit, phase:k * 3.1, speed:.8, path:[[22, 9.8], [19.6, 11.6], [19.6, 23.4], [21.4, 24.4]] })
  // Food kiosk: vendor, and workers buying lunch.
  const [kx, kz] = KIOSK_AT
  add('kiosk', 'stand', [kx, kz - .55], { outfit:'#d35400', facing:-Math.PI / 2 })
  add('kiosk', 'stand', [kx - .7, kz + .95], { outfit:HI_VIS[0], hat:'#ffd21f', facing:Math.PI / 2 })
  add('kiosk', 'stand', [kx + .5, kz + 1.05], { outfit:'#2457a6', hat:'#ffffff', facing:Math.PI / 2 })
  add('kiosk', 'sit', [kx - 2.1, kz + 1.2], { outfit:HI_VIS[1], hat:'#ffd21f' })
  add('kiosk', 'sit', [kx - 1.5, kz + 1.25], { outfit:'#3d4b6e' })
  // Training session: a trainer at the board, local trainees seated facing it.
  const [tx, tz] = TENT_AT
  add('trainees', 'work', [tx, tz - 1.75], { outfit:'#1f6f50', facing:Math.PI / 2 })
  for (const dz of [.2, 1.5]) for (const dx of [-1.6, -.2, 1.2]) add('trainees', 'sit', [tx + dx, tz + dz], { facing:-Math.PI / 2 })
  // An apprentice learning battery maintenance from a technician.
  add('apprentices', 'work', [9.6, 18.3], { outfit:'#2457a6', hat:'#ffffff', facing:Math.PI / 2 })
  add('apprentices', 'stand', [10.6, 18.5], { outfit:'#c8e63c', hat:'#ffd21f', facing:Math.PI / 2 })
  return people
}

export interface Crowd { group:THREE.Group; update(time:number, weights:Partial<Record<CastGroup, number>>, animate:boolean):void }

/** Position and heading at distance `d` along a polyline. */
function along(path:XZ[], d:number):{ x:number; z:number; dx:number; dz:number } {
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], length = Math.hypot(bx - ax, bz - az)
    if (d <= length || i === path.length - 2) { const t = Math.min(1, d / (length || 1)); return { x:ax + (bx - ax) * t, z:az + (bz - az) * t, dx:(bx - ax) / (length || 1), dz:(bz - az) / (length || 1) } }
    d -= length
  }
  return { x:path[0][0], z:path[0][1], dx:1, dz:0 }
}
const pathLength = (path:XZ[]) => path.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - path[i][0], z - path[i][1]), 0)

export function createCrowd():Crowd {
  const people = cast(), count = people.length
  const legs = new THREE.BoxGeometry(.22, .44, .15).translate(0, .22, 0)
  const torso = new THREE.BoxGeometry(.34, .4, .2).translate(0, .64, 0)
  const arms = new THREE.BoxGeometry(.46, .3, .12).translate(0, .66, 0)
  const clothesGeometry = mergeGeometries([legs, torso, arms])
  const headGeometry = new THREE.SphereGeometry(.12, 8, 6).translate(0, .97, 0)
  const hatGeometry = mergeGeometries([new THREE.CylinderGeometry(.12, .135, .08, 8).translate(0, 1.07, 0), new THREE.CylinderGeometry(.17, .17, .02, 8).translate(0, 1.035, 0)])
  for (const geometry of [legs, torso, arms]) geometry.dispose()
  const mesh = (geometry:THREE.BufferGeometry) => { const m = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness:.85 }), count); m.frustumCulled = false; m.castShadow = true; return m }
  const clothes = mesh(clothesGeometry), skin = mesh(headGeometry), hats = mesh(hatGeometry)
  const colour = new THREE.Color()
  people.forEach((person, i) => {
    clothes.setColorAt(i, colour.set(person.outfit))
    skin.setColorAt(i, colour.set(SKIN[i % SKIN.length]))
    hats.setColorAt(i, colour.set(person.hat ?? '#000000'))
  })
  const group = dynamic(new THREE.Group())
  group.add(clothes, skin, hats)
  const lengths = people.map(person => person.path ? pathLength(person.path) : 0)
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ'), scale = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0)
  let wasVisible = true
  const update = (time:number, weights:Partial<Record<CastGroup, number>>, animate:boolean) => {
    const visible = people.some(person => (weights[person.group] ?? 0) > .01)
    group.visible = visible
    if (!visible && !wasVisible) return
    wasVisible = visible
    people.forEach((person, i) => {
      const w = weights[person.group] ?? 0
      if (w <= .01) { clothes.setMatrixAt(i, zero); skin.setMatrixAt(i, zero); hats.setMatrixAt(i, zero); return }
      let x = person.at[0], z = person.at[1], yaw = person.facing, pitch = 0, lift = 0, squash = 1
      const t = animate ? time * person.speed + person.phase : person.phase
      if (person.path && person.activity === 'walk') {
        const length = lengths[i], d = animate ? (t * 1.1) % (length * 2) : length * .35
        const p = along(person.path, d <= length ? d : length * 2 - d)
        x = p.x; z = p.z; yaw = Math.atan2(p.dx, p.dz) * (d <= length ? 1 : 1) + (d <= length ? 0 : Math.PI)
        if (animate) lift = Math.abs(Math.sin(t * 8)) * .05
      } else if (person.activity === 'play') {
        x += Math.cos(t * .9) * .9; z += Math.sin(t * 1.3) * .7; yaw = t
        if (animate) lift = Math.abs(Math.sin(t * 7)) * .12
      } else if (person.activity === 'work') {
        pitch = animate ? .22 + .18 * Math.sin(t * 4) : .25
      } else if (person.activity === 'sit') {
        squash = .68
      } else if (animate) {
        yaw += Math.sin(t * .7) * .25
      }
      const s = 1.15 * person.scale * (w < 1 ? 1 - (1 - w) ** 3 : 1)
      position.set(x, groundAt(x, z) + .08 + lift, z)
      quaternion.setFromEuler(euler.set(pitch, yaw, 0))
      matrix.compose(position, quaternion, scale.set(s, s * squash, s))
      clothes.setMatrixAt(i, matrix); skin.setMatrixAt(i, matrix); hats.setMatrixAt(i, person.hat ? matrix : zero)
    })
    for (const m of [clothes, skin, hats]) m.instanceMatrix.needsUpdate = true
  }
  update(0, {}, false)
  return { group, update }
}

// ── Vehicles ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type VehicleKind = 'matatu' | 'truck' | 'boda' | 'roller'
export interface Vehicle { group:THREE.Group; update(time:number, weight:number, animate:boolean):void }

function wheels(parent:THREE.Object3D, kit:Kit, xs:number[], halfWidth:number, radius:number, width = .14) {
  const tyre = kit.mat('#1d2124', { rough:.9 })
  for (const x of xs) for (const side of [-1, 1]) { const w = cyl(parent, radius, radius, width, tyre, [x, radius - width / 2, side * halfWidth], 10); w.rotation.x = Math.PI / 2; w.position.y = radius }
}

function buildVehicle(kit:Kit, kind:VehicleKind):THREE.Group {
  const group = new THREE.Group()
  if (kind === 'matatu') {
    // White minibus with the yellow band Kenyan public-service vehicles carry.
    box(group, [2.5, .95, 1.1], kit.mat('#f2f2ee', { rough:.5 }), [0, .22, 0])
    box(group, [2.52, .16, 1.12], kit.mat('#e0b73a'), [0, .42, 0])
    box(group, [2.1, .3, 1.12], kit.mat('#26323a', { rough:.3 }), [-.1, .74, 0])
    box(group, [.08, .3, .9], kit.mat('#26323a', { rough:.3 }), [1.23, .74, 0])
    box(group, [1.9, .08, .9], kit.mat('#5d676b', { metal:.4 }), [-.2, 1.18, 0])
    wheels(group, kit, [-.8, .8], .5, .21)
  } else if (kind === 'truck') {
    // Contractor's flatbed carrying a cable drum and poles.
    box(group, [.95, 1.05, 1.1], kit.mat('#2f6db5', { rough:.5 }), [1.05, .22, 0])
    box(group, [.1, .4, .9], kit.mat('#26323a', { rough:.3 }), [1.52, .82, 0])
    box(group, [2.1, .16, 1.15], kit.mat('#5f6e74', { metal:.3 }), [-.55, .34, 0])
    const drum = cyl(group, .42, .42, .55, kit.mat('#8b5a2b'), [-.2, .5, 0], 14); drum.rotation.x = Math.PI / 2; drum.position.y = .92
    for (const dz of [-.35, -.18]) box(group, [1.9, .12, .12], kit.mat('#6e5238'), [-.6, .5, dz])
    wheels(group, kit, [-1.15, -.6, 1.05], .5, .22)
  } else if (kind === 'boda') {
    // Boda-boda motorbike taxi with rider.
    box(group, [.8, .22, .14], kit.mat('#c0392b', { rough:.4 }), [0, .3, 0])
    box(group, [.2, .4, .3], kit.mat('#2e86c1'), [-.08, .5, 0])
    cyl(group, .1, .1, .14, kit.mat('#4a2c1d'), [-.08, .92, 0], 8)
    box(group, [.28, .12, .1], kit.mat('#1d2124'), [.36, .62, 0])
    wheels(group, kit, [-.35, .35], 0, .18, .06)
  } else {
    // Site roller for pad preparation.
    box(group, [1.3, .6, .95], kit.mat('#f2b705', { rough:.5 }), [-.2, .3, 0])
    box(group, [.6, .6, .8], kit.mat('#26323a', { rough:.3 }), [-.35, .9, 0])
    const drum = cyl(group, .36, .36, 1.05, kit.mat('#7d8a8f', { metal:.4 }), [.75, 0, 0], 14); drum.rotation.x = Math.PI / 2; drum.position.y = .36
  }
  mergeStatic(group)
  return group
}

/**
 * A vehicle following `route`. `loop` routes run round and round (closed back to the start); otherwise the vehicle
 * drives to the end and back. Kenya drives on the left, so routes are drawn in the left-hand lane.
 */
export function createVehicle(kit:Kit, kind:VehicleKind, route:XZ[], options:{ speed:number; loop?:boolean; offset?:number; park?:number }):Vehicle {
  const outer = dynamic(new THREE.Group()), body = buildVehicle(kit, kind)
  outer.add(body)
  const path = options.loop ? [...route, route[0]] : route, length = pathLength(path)
  const update = (time:number, weight:number, animate:boolean) => {
    outer.visible = weight > .01
    if (!outer.visible) return
    const travelled = animate ? options.offset ?? 0 + time * options.speed : (options.park ?? .3) * length
    let d:number, reverse = false
    if (options.loop) d = ((travelled % length) + length) % length
    else { const cycle = ((travelled % (length * 2)) + length * 2) % (length * 2); reverse = cycle > length; d = reverse ? length * 2 - cycle : cycle }
    const p = along(path, d)
    const dx = reverse ? -p.dx : p.dx, dz = reverse ? -p.dz : p.dz
    outer.position.set(p.x, groundAt(p.x, p.z) + .12, p.z)
    outer.rotation.y = Math.atan2(-dz, dx)
    outer.scale.setScalar(weight < 1 ? 1 - (1 - weight) ** 3 : 1)
  }
  return { group:outer, update }
}

/** Default vehicle routes (left-hand lanes along the main tarmac road and murram side roads). */
export const ROUTES = {
  matatu:[[-14, 4.75], [0, 4.6], [15, 4.85], [21.6, 4.8], [21.6, 8.6], [22.4, 8.6], [22.4, 5.85], [15, 5.95], [0, 5.8], [-14, 6.15]] as XZ[],
  truck:[[43, 5.7], [30, 5.6], [22.5, 5.8], [22.5, 10.4], [21.6, 10.4], [21.6, 4.7], [30, 4.5], [43, 4.6]] as XZ[],
  bodaNorth:[[-15.6, 6.2], [-15.6, 30.5]] as XZ[],
  bodaEast:[[-6, 13.7], [-27, 13.7]] as XZ[],
  roller:[[19.5, 15.5], [33, 15.5]] as XZ[],
  hub:[COMMUNITY_HUB] as XZ[]
}
