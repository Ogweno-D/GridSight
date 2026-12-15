// Community: homes with corrugated-iron roofs and water tanks, a row of shops, a school, clinic, market and water tower.
// Settlement size in the scene follows the site's population-density band (illustrative).
import * as THREE from 'three'
import { COMMUNITY_HUB, PADS, type Rect } from './layout'
import { Kit, box, cyl, dynamic, gableRoof, mergeStatic, seeded } from './kit'
import { sceneLabel, type SceneLabel } from './labels'
import { blocked } from './vegetation'
import { groundAt } from './terrain'
import { zoneGlow } from './facilities'
import { FLOW_COLOURS } from '../palette'

export interface Community { group:THREE.Group; label:SceneLabel; footprints:Rect[]; zone:THREE.MeshBasicMaterial; setDensity(peoplePerKm2:number):void; setNight(night:number):void }

const WALLS = ['#e9dfc6', '#c9dce0', '#d9a88f', '#d4ddb8', '#efe9dc']
const ROOFS = ['#7d878b', '#8e3d33', '#3e5b74', '#5a6d4e', '#9aa2a4']

export function createCommunity(kit:Kit):Community {
  const group = new THREE.Group(), random = seeded(21)
  const footprints:Rect[] = []
  const windowMaterial = new THREE.MeshStandardMaterial({ color:'#3b3a33', emissive:'#ffcf7a', emissiveIntensity:0 })
  const lampMaterial = new THREE.MeshStandardMaterial({ color:'#d8d4c0', emissive:'#ffd98f', emissiveIntensity:0 })
  const door = kit.mat('#5b4636'), tankMaterial = kit.mat('#1f2326', { rough:.6 })
  const fixed = new THREE.Group()
  const claim = (rect:Rect) => footprints.push(rect)

  // Row of shops facing the main road.
  { const y = groundAt(-9.5, 9), fronts = ['#2f8a6b', '#c9873a', '#3f6fa3', '#b5533f']
    box(fixed, [9, 2.2, 2.4], kit.mat('#ebe4d2'), [-9.5, y, 9.1])
    fronts.forEach((colour, k) => box(fixed, [2.1, 1.5, .06], kit.mat(colour), [-12.85 + k * 2.25, y + .1, 7.88]))
    box(fixed, [9.4, .14, 1.5], kit.mat('#8c959a', { metal:.3 }), [-9.5, y + 2.05, 7.6])
    for (let k = 0; k < 4; k++) box(fixed, [.8, .5, .05], windowMaterial, [-12.85 + k * 2.25, y + 1.2, 7.86])
    claim([-14.2, 7.6, -4.8, 10.4]) }
  // School with playing field and flagpole.
  { const y = groundAt(-23.5, 9.8)
    box(fixed, [7.4, 2.2, 2.6], kit.mat('#efe6cf'), [-23.5, y, 9.8]); gableRoof(fixed, 7.8, 3, .9, kit.mat('#3e5b74', { metal:.3 }), [-23.5, y + 2.2, 9.8])
    for (let k = 0; k < 5; k++) box(fixed, [.7, .7, .05], windowMaterial, [-26.4 + k * 1.45, y + 1.1, 11.12])
    const fy = groundAt(-23.2, 18.2)
    box(fixed, [7.2, .05, 4.8], kit.mat('#5f8f45'), [-23.2, fy + .02, 18.2])
    box(fixed, [6.6, .02, .08], kit.mat('#f1f1ea'), [-23.2, fy + .08, 18.2]); box(fixed, [.08, .02, 4.2], kit.mat('#f1f1ea'), [-23.2, fy + .08, 18.2])
    cyl(fixed, .04, .04, 3, kit.mat('#c9ced0', { metal:.5 }), [-19.6, y, 11.6], 6); box(fixed, [.7, .45, .03], kit.mat('#2a7a4f'), [-19.25, y + 2.5, 11.6])
    claim([-27.6, 8.2, -19.2, 11.8]); claim([-27, 15.6, -19.4, 20.8]) }
  // Clinic.
  { const y = groundAt(-11.3, 17.3)
    box(fixed, [3.8, 2, 2.6], kit.mat('#f4f3ee'), [-11.3, y, 17.3]); box(fixed, [4.1, .16, 2.9], kit.mat('#2f7a5a'), [-11.3, y + 2, 17.3])
    box(fixed, [.6, .16, .05], kit.mat('#d9483b'), [-11.3, y + 1.5, 18.62]); box(fixed, [.16, .6, .05], kit.mat('#d9483b'), [-11.3, y + 1.28, 18.62])
    box(fixed, [.8, .6, .05], windowMaterial, [-12.5, y + .9, 18.62]); box(fixed, [.8, .6, .05], windowMaterial, [-10.1, y + .9, 18.62])
    claim([-13.4, 15.8, -9.2, 18.8]) }
  // Water tower and market shelter.
  { const y = groundAt(-6.8, 16.2)
    for (const [dx, dz] of [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]]) cyl(fixed, .07, .07, 3.4, kit.mat('#8d969a', { metal:.4 }), [-6.8 + dx, y, 16.2 + dz], 5)
    cyl(fixed, 1.05, 1.05, 1.5, kit.mat('#2e3a40'), [-6.8, y + 3.4, 16.2], 16)
    claim([-8.2, 14.8, -5.4, 17.6])
    const my = groundAt(-11.5, 25.8)
    for (const [dx, dz] of [[-1.8, -1.2], [1.8, -1.2], [-1.8, 1.2], [1.8, 1.2]]) cyl(fixed, .08, .08, 2, kit.mat('#6e5238'), [-11.5 + dx, my, 25.8 + dz], 5)
    gableRoof(fixed, 4.4, 3.2, .7, kit.mat('#9aa2a4', { metal:.35 }), [-11.5, my + 2, 25.8])
    for (let k = 0; k < 3; k++) box(fixed, [.9, .5, .7], kit.mat(['#c9873a', '#6f9a3f', '#b5533f'][k]), [-12.6 + k * 1.1, my, 25.6])
    claim([-13.8, 24.2, -9.2, 27.4]) }
  // Street lights.
  const lamps:THREE.Vector3[] = []
  for (let z = 8; z < 31; z += 5) lamps.push(new THREE.Vector3(-14.9, 0, z))
  for (let x = -26; x < -5; x += 5.5) lamps.push(new THREE.Vector3(x, 0, 15.1))
  for (const lamp of lamps) { const y = groundAt(lamp.x, lamp.z); cyl(fixed, .05, .05, 2.6, kit.mat('#5d676b', { metal:.4 }), [lamp.x, y, lamp.z], 5); box(fixed, [.32, .12, .32], lampMaterial, [lamp.x, y + 2.6, lamp.z]) }
  mergeStatic(fixed)
  group.add(fixed)

  // Homes on lots along the streets, sorted into core / mid / outer rings around the centre.
  const lots:{ x:number; z:number; rot:number }[] = []
  for (let z = 9; z < 31.5; z += 3.1) for (const side of [-1, 1]) lots.push({ x:-16 + side * 2.4, z, rot:Math.PI / 2 })
  for (const streetZ of [14, 22.5]) for (let x = -27; x < -5; x += 3.2) for (const side of [-1, 1]) lots.push({ x, z:streetZ + side * 2.3, rot:0 })
  for (let i = 0; i < 40; i++) lots.push({ x:-27 + random() * 22, z:25 + random() * 6.5, rot:random() > .5 ? 0 : Math.PI / 2 })
  const homes:{ x:number; z:number; rot:number; w:number; d:number }[] = []
  for (const lot of lots) {
    const w = 2 + random() * .9, d = 1.7 + random() * .6
    const half = lot.rot ? [d / 2, w / 2] : [w / 2, d / 2]
    const rect:Rect = [lot.x - half[0], lot.z - half[1], lot.x + half[0], lot.z + half[1]]
    if (rect[0] < PADS.community[0] + .5 || rect[2] > PADS.community[2] - .3 || rect[3] > PADS.community[3] - .4) continue
    if (footprints.some(f => rect[0] < f[2] + .5 && rect[2] > f[0] - .5 && rect[1] < f[3] + .5 && rect[3] > f[1] - .5)) continue
    if ([[rect[0], rect[1]], [rect[2], rect[1]], [rect[0], rect[3]], [rect[2], rect[3]], [lot.x, lot.z]].some(([x, z]) => blocked(x, z, [], .35))) continue
    claim(rect); homes.push({ ...lot, w, d })
  }
  const [hx, hz] = [-16, 19]
  homes.sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz))
  const rings = [new THREE.Group(), new THREE.Group(), new THREE.Group()]
  homes.forEach((home, i) => {
    const ring = rings[i < 9 ? 0 : i < 20 ? 1 : 2]
    const y = groundAt(home.x, home.z), wall = kit.mat(WALLS[i % WALLS.length]), roof = kit.mat(ROOFS[(i * 3) % ROOFS.length], { metal:.35, rough:.55 })
    const house = new THREE.Group(); house.position.set(home.x, y, home.z); house.rotation.y = home.rot; ring.add(house)
    box(house, [home.w, 1.45, home.d], wall, [0, -.05, 0]); gableRoof(house, home.w + .3, home.d + .35, .6, roof, [0, 1.4, 0])
    box(house, [.42, .8, .05], door, [-.3, 0, home.d / 2 + .01]); box(house, [.42, .38, .05], windowMaterial, [.5, .62, home.d / 2 + .01])
    if (i % 3 === 0) cyl(house, .32, .32, .7, tankMaterial, [home.w / 2 + .4, 0, -.2], 10)
  })
  rings.forEach(ring => { mergeStatic(ring); dynamic(ring); group.add(ring) })

  const zone = zoneGlow(FLOW_COLOURS.community, 13.5, 13, new THREE.Vector3(-16, groundAt(-16, 19) + .18, 19.5))
  group.add(zone.mesh)
  const label = sceneLabel('Community demand')
  label.object.position.set(COMMUNITY_HUB[0] + 1.5, groundAt(-16, 19) + 4.4, 19); group.add(label.object)
  const setDensity = (density:number) => { rings[1].visible = density >= 100; rings[2].visible = density >= 1000 }
  const setNight = (night:number) => { windowMaterial.emissiveIntensity = .15 + night * 1.6; lampMaterial.emissiveIntensity = night * 2.2 }
  return { group, label, footprints, zone:zone.material, setDensity, setNight }
}
