// Substation, overhead distribution lines (poles + sagging conductors) and the surplus junction.
import * as THREE from 'three'
import { JUNCTION, PADS, type Rect, type XZ } from './layout'
import { Kit, box, cyl, mergeStatic } from './kit'
import { sceneLabel, type SceneLabel } from './labels'
import { groundAt } from './terrain'

/** Builds poles and conductors along `route` and returns the conductor path for flows to ride on. */
export function overheadLine(parent:THREE.Object3D, kit:Kit, route:XZ[], height = 3.3, spacing = 5.5):THREE.Vector3[] {
  const pole = kit.mat('#6e5238'), arm = kit.mat('#3b3f42'), insulator = kit.mat('#cfd6d6', { rough:.4 }), wire = kit.mat('#1b2023', { rough:.6 })
  const poles:THREE.Vector3[] = []
  for (let i = 0; i < route.length - 1; i++) {
    const [ax, az] = route[i], [bx, bz] = route[i + 1]
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / spacing))
    for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; poles.push(new THREE.Vector3(x, groundAt(x, z) + height, z)) }
  }
  const [lx, lz] = route[route.length - 1]; poles.push(new THREE.Vector3(lx, groundAt(lx, lz) + height, lz))
  const path:THREE.Vector3[] = []
  poles.forEach((top, i) => {
    cyl(parent, .07, .1, height + .2, pole, [top.x, top.y - height - .2, top.z], 6)
    const next = poles[Math.min(i + 1, poles.length - 1)], prev = poles[Math.max(i - 1, 0)]
    const crossarm = box(parent, [1.3, .1, .1], arm, [top.x, top.y - .12, top.z])
    crossarm.rotation.y = Math.atan2(next.x - prev.x, next.z - prev.z)
    cyl(parent, .05, .05, .22, insulator, [top.x, top.y - .05, top.z], 6)
    if (i === poles.length - 1) { path.push(top.clone().setY(top.y + .18)); return }
    const sag = .35 * top.distanceTo(next) / spacing
    const segment:THREE.Vector3[] = []
    for (let s = 0; s <= 10; s++) { const t = s / 10, p = top.clone().lerp(next, t); p.y += .18 - sag * 4 * t * (1 - t); segment.push(p) }
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(segment), 10, .035, 4, false), wire))
    path.push(...segment.slice(0, -1))
  })
  return path
}

export interface Substation { group:THREE.Group; label:SceneLabel }

export function createSubstation(kit:Kit):Substation {
  const group = new THREE.Group()
  const rect = PADS.substation, cx = (rect[0] + rect[2]) / 2, cz = (rect[1] + rect[3]) / 2, y = groundAt(cx, cz)
  box(group, [rect[2] - rect[0], .25, rect[3] - rect[1]], kit.mat('#8e908b', { rough:1 }), [cx, y - .1, cz])
  fence(group, kit, rect, y)
  const steel = kit.mat('#9aa6ab', { metal:.5, rough:.45 }), tank = kit.mat('#5f6e74', { metal:.3, rough:.5 }), fin = kit.mat('#4b585e', { metal:.3 })
  for (const x of [-2.6, 1.2]) {
    box(group, [2.2, 1.7, 1.6], tank, [x, y, cz - 1.2])
    for (let k = 0; k < 5; k++) box(group, [.08, 1.3, .5], fin, [x - .9 + k * .45, y + .15, cz - 2.2])
    for (const dx of [-.6, 0, .6]) cyl(group, .07, .1, .8, kit.mat('#c9d1cf', { rough:.4 }), [x + dx, y + 1.7, cz - 1.2], 6)
  }
  // Gantry portals and busbars.
  for (const x of [-4.6, -.8, 3]) { for (const dz of [1, 3]) cyl(group, .09, .09, 3.6, steel, [x, y, cz + dz - 1.5], 6); box(group, [.14, .14, 2.3], steel, [x, y + 3.5, cz + .5]) }
  box(group, [8, .08, .08], steel, [-.8, y + 3.2, cz + .5])
  box(group, [8, .08, .08], steel, [-.8, y + 3.2, cz + 1.4])
  // Control house.
  box(group, [2.6, 1.8, 2], kit.mat('#d8d3c5'), [4.4, y, cz + 2.2])
  box(group, [2.9, .15, 2.3], kit.mat('#4a5a62'), [4.4, y + 1.8, cz + 2.2])
  mergeStatic(group)
  const label = sceneLabel('Substation')
  label.object.position.set(cx, y + 4.6, cz); group.add(label.object)
  return { group, label }
}

/** Marker where the potential surplus splits between the data centre feed and storage. */
export function createJunction(kit:Kit):THREE.Group {
  const group = new THREE.Group(), [x, z] = JUNCTION, y = groundAt(x, z)
  cyl(group, .12, .15, 3.6, kit.mat('#4d5a60', { metal:.4 }), [x, y, z], 8)
  box(group, [.9, .7, .6], kit.mat('#d7dcd8'), [x, y + 1.2, z + .2])
  mergeStatic(group)
  return group
}

export function fence(parent:THREE.Object3D, kit:Kit, rect:Rect, y:number, height = 1, spacing = 1.6):void {
  const post = kit.mat('#7d8a8f', { metal:.4 }), mesh = kit.mat('#9aa7ab', { metal:.3, opacity:.35 })
  const [x0, z0, x1, z1] = rect
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) {
    const length = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(length / spacing))
    for (let k = 0; k < n; k++) cyl(parent, .04, .04, height, post, [ax + (bx - ax) * k / n, y, az + (bz - az) * k / n], 4)
    const panel = box(parent, [length, height * .85, .03], mesh, [(ax + bx) / 2, y + .05, (az + bz) / 2])
    panel.rotation.y = Math.atan2(bz - az, bx - ax) * -1
  }
}
