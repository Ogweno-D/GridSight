// Walkthrough props ("See GridSight in Action"): a tower crane and survey stakes for the construction scenario, a
// hold barrier for sites that fail the screen, a food kiosk, a training tent and pulsing markers. All illustrative.
import * as THREE from 'three'
import { KIOSK_AT, PADS, TENT_AT } from './layout'
import { Kit, box, cyl, dynamic, gableRoof, mergeStatic, riser, type Riser } from './kit'
import { groundAt } from './terrain'

/** A pulsing ring on the ground marking a point of interest (connection points, possible upgrades). */
export interface Pulse { group:THREE.Group; update(time:number, weight:number, animate:boolean):void }
export function createPulse(colour:string, x:number, z:number, size = 1, lift = .3):Pulse {
  const group = dynamic(new THREE.Group())
  const ringMaterial = new THREE.MeshBasicMaterial({ color:colour, transparent:true, opacity:0, depthWrite:false, toneMapped:false, side:THREE.DoubleSide })
  const dotMaterial = new THREE.MeshBasicMaterial({ color:colour, transparent:true, opacity:0, depthWrite:false, toneMapped:false })
  const ring = new THREE.Mesh(new THREE.RingGeometry(.78, 1, 40), ringMaterial), dot = new THREE.Mesh(new THREE.CircleGeometry(.5, 24), dotMaterial)
  for (const mesh of [ring, dot]) { mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 4; group.add(mesh) }
  group.position.set(x, groundAt(x, z) + lift, z); group.scale.setScalar(size); group.visible = false
  const update = (time:number, weight:number, animate:boolean) => {
    group.visible = weight > .01
    if (!group.visible) return
    const k = animate ? (time * .65) % 1 : .45
    ring.scale.setScalar(1 + k * 2.4); ringMaterial.opacity = weight * (1 - k) * .95; dotMaterial.opacity = weight * .9
  }
  return { group, update }
}

export interface Crane { group:THREE.Group; update(weight:number, aim:THREE.Vector3 | null, hookY:number):void }
/** Tower crane beside the module row; its jib swings to whichever module is being lowered. */
export function createCrane(kit:Kit):Crane {
  const x = 27, z = 30.5, y = groundAt(x, z), top = 10.4
  const group = dynamic(new THREE.Group()), body = riser(y)
  group.add(body.outer)
  const yellow = kit.mat('#f2b705', { rough:.5 }), dark = kit.mat('#3a3f42', { rough:.6 })
  box(body.inner, [1.8, .35, 1.8], kit.mat('#8f989b', { rough:.9 }), [x, y, z])
  box(body.inner, [.62, top, .62], yellow, [x, y + .3, z])
  for (let k = 1; k < top; k += 1.3) box(body.inner, [.7, .08, .7], dark, [x, y + k, z])
  box(body.inner, [1, .8, 1], kit.mat('#e8ebe8', { rough:.5 }), [x + .7, y + top - .6, z])
  mergeStatic(body.inner)
  const jib = dynamic(new THREE.Group())
  jib.position.set(x, y + top + .3, z)
  box(jib, [13.4, .38, .42], yellow, [3, 0, 0])
  box(jib, [1.5, .9, 1], kit.mat('#7d8a8f', { rough:.8 }), [-3, -.75, 0])
  box(jib, [.1, 1.8, .1], dark, [0, .38, 0])
  mergeStatic(jib)
  const steel = kit.mat('#2a2f33', { metal:.4 })
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(.55, .25, .55), steel)
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1, 5), steel)
  const hook = new THREE.Mesh(new THREE.BoxGeometry(.32, .32, .32), kit.mat('#e15f57'))
  jib.add(trolley, cable, hook)
  group.add(jib)
  let yaw = 2.4, reach = 6
  const update = (weight:number, aim:THREE.Vector3 | null, hookY:number) => {
    body.rise(weight)
    group.visible = weight > 0
    jib.visible = weight >= 1
    if (!jib.visible) return
    if (aim) { yaw = Math.atan2(-(aim.z - z), aim.x - x); reach = Math.max(1.6, Math.min(9.4, Math.hypot(aim.x - x, aim.z - z))) }
    jib.rotation.y = yaw
    const drop = Math.max(.6, jib.position.y - .2 - hookY)
    trolley.position.set(reach, -.3, 0)
    cable.position.set(reach, -.3 - drop / 2, 0); cable.scale.y = drop
    hook.position.set(reach, -.3 - drop, 0)
  }
  return { group, update }
}

/** Survey stakes and string lines round the data-centre pad (site preparation). */
export function createStakes(kit:Kit):Riser {
  const [x0, z0, x1, z1] = PADS.dataCentre, y = groundAt(26, 20), r = riser(y)
  const post = kit.mat('#d9cbb0'), tip = kit.mat('#ff6a2a', { rough:.4 }), line = kit.mat('#f4f1e6')
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) {
    const n = Math.round(Math.hypot(bx - ax, bz - az) / 3.6)
    for (let k = 0; k < n; k++) { const px = ax + (bx - ax) * k / n, pz = az + (bz - az) * k / n; cyl(r.inner, .06, .06, .9, post, [px, y, pz], 5); cyl(r.inner, .08, .08, .14, tip, [px, y + .9, pz], 5) }
    const string = box(r.inner, [Math.hypot(bx - ax, bz - az), .03, .03], line, [(ax + bx) / 2, y + .62, (az + bz) / 2])
    string.rotation.y = -Math.atan2(bz - az, bx - ax)
  }
  mergeStatic(r.inner)
  return r
}

/** Red-and-white hold barrier round the pad with a closed sign at the gate (site fails the screen). */
export function createBarrier(kit:Kit):Riser {
  const [x0, z0, x1, z1] = PADS.dataCentre, y = groundAt(26, 20), r = riser(y)
  const red = kit.mat('#d9483b', { rough:.6 }), white = kit.mat('#f4f3ee', { rough:.6 }), post = kit.mat('#5d676b', { metal:.3 })
  for (const [ax, az, bx, bz] of [[x0 - .6, z0 - .6, x1 + .6, z0 - .6], [x1 + .6, z0 - .6, x1 + .6, z1 + .6], [x1 + .6, z1 + .6, x0 - .6, z1 + .6], [x0 - .6, z1 + .6, x0 - .6, z0 - .6]]) {
    const length = Math.hypot(bx - ax, bz - az), n = Math.round(length / 1.6), angle = -Math.atan2(bz - az, bx - ax)
    for (let k = 0; k < n; k++) {
      const px = ax + (bx - ax) * (k + .5) / n, pz = az + (bz - az) * (k + .5) / n
      const board = box(r.inner, [length / n - .1, .26, .08], k % 2 ? white : red, [px, y + .55, pz]); board.rotation.y = angle
      cyl(r.inner, .05, .05, .85, post, [ax + (bx - ax) * k / n, y, az + (bz - az) * k / n], 5)
    }
  }
  // "Closed" sign: a red board with a white cross at the gate.
  const sx = 22, sz = z0 - 1.2
  for (const dx of [-.8, .8]) cyl(r.inner, .05, .05, 1.6, post, [sx + dx, y, sz], 5)
  box(r.inner, [1.9, 1.1, .08], red, [sx, y + 1.2, sz])
  for (const turn of [Math.PI / 4, -Math.PI / 4]) { const bar = box(r.inner, [1.1, .16, .03], white, [sx, y + 1.67, sz + .06]); bar.rotation.z = turn; bar.position.y = y + 1.75 }
  mergeStatic(r.inner)
  return r
}

/** A local food kiosk near the campus gate, with an awning and a bench. */
export function createKiosk(kit:Kit):Riser {
  const [x, z] = KIOSK_AT, y = groundAt(x, z), r = riser(y)
  box(r.inner, [2.6, 1.25, 1.3], kit.mat('#2f8a6b', { rough:.7 }), [x, y, z - .3])
  box(r.inner, [2.8, .1, .55], kit.mat('#8b5a2b'), [x, y + 1.05, z + .45])
  box(r.inner, [2.5, .9, .08], kit.mat('#e9dfc6'), [x, y + .1, z + .36])
  for (const dx of [-1.35, 1.35]) cyl(r.inner, .05, .05, 2.2, kit.mat('#6e5238'), [x + dx, y, z + 1], 5)
  const awning = box(r.inner, [3.2, .08, 2], kit.mat('#b5533f', { rough:.6 }), [x, y + 2.15, z + .2]); awning.rotation.x = .12
  box(r.inner, [1.8, .42, .06], kit.mat('#f4d03f'), [x, y + 1.6, z + .38])
  box(r.inner, [1.7, .3, .4], kit.mat('#8b5a2b'), [x - 1.8, y, z + 1.25])
  for (let k = 0; k < 3; k++) box(r.inner, [.35, .25, .35], kit.mat(['#c9873a', '#6f9a3f', '#b5533f'][k]), [x - .7 + k * .7, y + 1.1, z + .45])
  mergeStatic(r.inner)
  return r
}

/** An open-sided training tent with a whiteboard, benches and a demonstration solar panel. */
export function createTrainingTent(kit:Kit):Riser {
  const [x, z] = TENT_AT, y = groundAt(x, z), r = riser(y)
  const pole = kit.mat('#9aa2a4', { metal:.4 })
  for (const [dx, dz] of [[-2.5, -2.4], [2.5, -2.4], [-2.5, 2.2], [2.5, 2.2]]) cyl(r.inner, .06, .06, 2.3, pole, [x + dx, y, z + dz], 6)
  gableRoof(r.inner, 5.4, 4.9, 1.1, kit.mat('#f3f1e8', { rough:.8 }), [x, y + 2.3, z - .1])
  box(r.inner, [1.9, 1.15, .07], kit.mat('#fbfbf7', { rough:.3 }), [x, y + .75, z - 2.25])
  box(r.inner, [1.2, .07, .03], kit.mat('#2f7a5a'), [x - .2, y + 1.55, z - 2.2])
  box(r.inner, [.8, .07, .03], kit.mat('#3e5b74'), [x - .4, y + 1.3, z - 2.2])
  for (const dx of [-.85, .85]) cyl(r.inner, .04, .04, .8, pole, [x + dx, y, z - 2.3], 5)
  for (const dz of [.35, 1.65]) box(r.inner, [4.3, .3, .38], kit.mat('#8b5a2b'), [x - .2, y, z + dz])
  const panel = box(r.inner, [1.3, .06, .85], kit.mat('#20426a', { rough:.3, metal:.3 }), [x + 2.05, y + .85, z - 1.7]); panel.rotation.x = -.5
  cyl(r.inner, .04, .04, .85, pole, [x + 2.05, y, z - 1.7], 5)
  mergeStatic(r.inner)
  return r
}
