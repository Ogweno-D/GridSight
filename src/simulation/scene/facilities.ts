// Battery storage, the AI inference data-centre campus (with cooling and modular halls) and the fibre route.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FIBRE, PADS } from './layout'
import { Kit, box, cyl, dynamic, mergeStatic } from './kit'
import { sceneLabel, type SceneLabel } from './labels'
import { fence } from './gridInfrastructure'
import { groundAt } from './terrain'
import { FLOW_COLOURS } from '../palette'

/** Soft radial glow on the ground marking a consumption zone. */
export function zoneGlow(colour:string, rx:number, rz:number, at:THREE.Vector3):{ mesh:THREE.Mesh; material:THREE.MeshBasicMaterial } {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!, gradient = c.createRadialGradient(64, 64, 8, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,.9)'); gradient.addColorStop(.72, 'rgba(255,255,255,.35)'); gradient.addColorStop(.9, 'rgba(255,255,255,.75)'); gradient.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = gradient; c.fillRect(0, 0, 128, 128)
  const material = new THREE.MeshBasicMaterial({ color:colour, alphaMap:new THREE.CanvasTexture(canvas), transparent:true, opacity:0, depthWrite:false, toneMapped:false, polygonOffset:true, polygonOffsetFactor:-4 })
  const mesh = dynamic(new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), material))
  mesh.rotation.x = -Math.PI / 2; mesh.position.copy(at); mesh.renderOrder = 1
  return { mesh, material }
}

export interface Battery { group:THREE.Group; label:SceneLabel; update(dt:number, state:'charging' | 'discharging' | 'idle', animate:boolean):void }

export function createBatteryStorage(kit:Kit):Battery {
  const group = new THREE.Group(), rect = PADS.battery
  const cx = (rect[0] + rect[2]) / 2, cz = (rect[1] + rect[3]) / 2, y = groundAt(cx, cz)
  box(group, [rect[2] - rect[0], .22, rect[3] - rect[1]], kit.mat('#9b9d98', { rough:1 }), [cx, y - .1, cz])
  fence(group, kit, rect, y)
  const shell = kit.mat('#e7ebe9', { rough:.6 }), trim = kit.mat('#2c3a40'), stripe = kit.mat('#33d49a', { emissive:'#33d49a', glow:.35 })
  const xs = [7.7, 10.2, 12.7]
  for (const x of xs) {
    box(group, [2.2, 1.8, 4.4], shell, [x, y, cz + .6])
    box(group, [2.24, .12, 4.44], stripe, [x, y + 1.45, cz + .6])
    box(group, [1.6, .22, .04], trim, [x, y + .9, cz + 2.82])
    for (const dz of [-1.2, 0, 1.2]) box(group, [.04, .9, .7], kit.mat('#b9c0c0'), [x + 1.12, y + .3, cz + .6 + dz])
  }
  box(group, [1.4, 1.2, 1.6], kit.mat('#5f6e74', { metal:.3 }), [5.2, y, 12.6])
  mergeStatic(group)
  const levelMaterial = new THREE.MeshBasicMaterial({ color:FLOW_COLOURS.battery, toneMapped:false })
  const bars = xs.map(x => { const bar = dynamic(new THREE.Mesh(new THREE.BoxGeometry(1.5, .14, .05), levelMaterial)); bar.position.set(x, y + 1.01, cz + 2.86); group.add(bar); return bar })
  const label = sceneLabel('Battery storage', 'Illustrative')
  label.object.position.set(rect[0] + .5, y + 2.6, rect[1] + 1); group.add(label.object)
  let level = .55
  const update = (dt:number, state:'charging' | 'discharging' | 'idle', animate:boolean) => {
    if (animate && state === 'charging') level = level >= 1 ? .2 : Math.min(1, level + dt * .07)
    if (animate && state === 'discharging') level = level <= .1 ? .85 : Math.max(.1, level - dt * .07)
    bars.forEach((bar, i) => { const l = Math.max(.05, Math.min(1, level + (i - 1) * .06)); bar.scale.x = l; bar.position.x = xs[i] - .75 * (1 - l) })
  }
  return { group, label, update }
}

export interface DataCentre { group:THREE.Group; label:SceneLabel; supplyZone:THREE.MeshBasicMaterial; update(dt:number, time:number, state:{ modules:number; load:number; supply:number; shortfall:boolean; animate:boolean }):void }

export function createDataCentre(kit:Kit):DataCentre {
  const group = new THREE.Group(), rect = PADS.dataCentre
  const y = groundAt(26, 20)
  box(group, [rect[2] - rect[0], .25, rect[3] - rect[1]], kit.mat('#8f989b', { rough:.95 }), [(rect[0] + rect[2]) / 2, y - .1, (rect[1] + rect[3]) / 2])
  fence(group, kit, rect, y, 1.2)
  const wall = kit.mat('#2b343a', { rough:.55, metal:.2 }), parapet = kit.mat('#4a565c'), glass = kit.mat('#7cc0d6', { opacity:.55, rough:.1, metal:.3 })
  const lights = new THREE.MeshStandardMaterial({ color:'#0f2a22', emissive:'#33d49a', emissiveIntensity:1.2 })
  // Main inference hall.
  box(group, [13, 4.6, 8], wall, [26, y, 17.5])
  box(group, [13.3, .35, 8.3], parapet, [26, y + 4.6, 17.5])
  for (let k = 0; k < 10; k++) box(group, [.12, 3.6, .06], lights, [20.4 + k * 1.25, y + .5, 21.53])
  for (let k = 0; k < 6; k++) box(group, [.06, 3.6, .12], lights, [32.53, y + .5, 14.2 + k * 1.3])
  box(group, [3.2, 3.8, 2.4], glass, [21.4, y, 22.7])
  box(group, [3.5, .2, 2.7], parapet, [21.4, y + 3.8, 22.7])
  // On-site transformer at the end of the supply line.
  box(group, [1.6, 1.4, 1.3], kit.mat('#5f6e74', { metal:.3 }), [18.6, y, 12.6])
  // Adiabatic cooling yard with pipework into the hall.
  const coolerShell = kit.mat('#c9d0d1', { rough:.6 }), pipeMaterial = kit.mat('#6f8086', { metal:.5 })
  for (const z of [14.6, 18.6]) {
    box(group, [2.8, 1.8, 3.2], coolerShell, [35.2, y, z])
    box(group, [1.9, .18, .18], pipeMaterial, [33.4, y + .9, z])
  }
  // Rooftop dry-cooler units.
  const roofY = y + 4.95
  const fanSpots:THREE.Vector3[] = []
  for (const z of [15.3, 19.4]) for (let k = 0; k < 4; k++) { const x = 21.6 + k * 2.8; box(group, [2.1, .55, 1.9], coolerShell, [x, roofY, z]); fanSpots.push(new THREE.Vector3(x, roofY + .58, z)) }
  for (const z of [14.6, 18.6]) for (const dz of [-.8, .8]) fanSpots.push(new THREE.Vector3(35.2, y + 1.83, z + dz))
  // Modular inference pods (count follows the requested load, illustratively).
  const pods:THREE.Group[] = []
  const podShell = kit.mat('#e9ecea', { rough:.5 }), podBand = kit.mat('#26323a')
  for (let k = 0; k < 5; k++) {
    const pod = dynamic(new THREE.Group())
    const x = 19.2 + k * 3.9
    box(pod, [3.2, 2.5, 3.6], podShell, [0, 0, 0]); box(pod, [3.24, .5, 3.64], podBand, [0, 1.6, 0])
    box(pod, [2.6, .1, .05], lights, [0, 1.8, 1.83]); box(pod, [.8, .5, .8], coolerShell, [.8, 2.5, 0])
    mergeStatic(pod, true)
    pod.position.set(x, y, 27); pod.scale.setScalar(0); pods.push(pod); group.add(pod)
  }
  mergeStatic(group)
  // All cooling fans are one instanced mesh (three blades each) so spinning them costs a single draw call.
  const blades = [0, Math.PI / 3, Math.PI * 2 / 3].map(r => new THREE.BoxGeometry(1.05, .04, .16).rotateY(r))
  const fans = dynamic(new THREE.InstancedMesh(mergeGeometries(blades), kit.mat('#3a464c', { metal:.4 }), fanSpots.length))
  blades.forEach(geometry => geometry.dispose())
  fans.frustumCulled = false
  group.add(fans)
  const fanMatrix = new THREE.Matrix4(), fanTurn = new THREE.Quaternion(), fanScale = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0)
  const supply = zoneGlow(FLOW_COLOURS.supply, 11, 10, new THREE.Vector3(26, y + .2, 20))
  const warning = zoneGlow(FLOW_COLOURS.shortfall, 12.5, 11.5, new THREE.Vector3(26, y + .22, 20))
  group.add(supply.mesh, warning.mesh)
  const label = sceneLabel('AI inference data centre')
  label.object.position.set(30, y + 7.2, 14); group.add(label.object)
  let fanAngle = 0
  const update = (dt:number, time:number, state:{ modules:number; load:number; supply:number; shortfall:boolean; animate:boolean }) => {
    pods.forEach((pod, k) => { const target = k < state.modules ? 1 : 0; const s = pod.scale.x + (target - pod.scale.x) * Math.min(1, dt * 4); pod.scale.setScalar(s < .01 && !target ? 0 : s); pod.visible = pod.scale.x > 0 })
    if (state.animate) fanAngle += dt * (2 + 6 * Math.min(1, state.load / 2500))
    fanSpots.forEach((spot, i) => fans.setMatrixAt(i, fanMatrix.compose(spot, fanTurn.setFromAxisAngle(up, fanAngle + i), fanScale)))
    fans.instanceMatrix.needsUpdate = true
    lights.emissiveIntensity = state.supply > 0 ? .9 + (state.animate ? .25 * Math.sin(time * 1.6) : 0) : .25
    supply.material.opacity = state.supply > 0 ? .05 + .12 * state.supply : 0
    warning.material.opacity = state.shortfall ? .28 + (state.animate ? .14 * Math.sin(time * 3) : 0) : 0
  }
  return { group, label, supplyZone:supply.material, update }
}

export interface FibreLink { group:THREE.Group; label:SceneLabel; path:THREE.Vector3[] }

export function createFibreLink(kit:Kit):FibreLink {
  const group = new THREE.Group()
  const path:THREE.Vector3[] = []
  for (let i = 0; i < FIBRE.length - 1; i++) {
    const [ax, az] = FIBRE[i], [bx, bz] = FIBRE[i + 1], n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az)))
    for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; path.push(new THREE.Vector3(x, groundAt(x, z) + .3, z)) }
  }
  const [ex, ez] = FIBRE[FIBRE.length - 1]; path.push(new THREE.Vector3(ex, groundAt(ex, ez) + .3, ez))
  const post = kit.mat('#eef0ee'), cap = kit.mat(FLOW_COLOURS.fibre, { emissive:FLOW_COLOURS.fibre, glow:.6 })
  path.forEach((p, i) => { if (i % 3 === 1) { cyl(group, .07, .07, .7, post, [p.x, p.y - .3, p.z + .7], 6); cyl(group, .09, .09, .12, cap, [p.x, p.y + .4, p.z + .7], 6) } })
  // Point of presence hut and a handhole at the campus boundary.
  const [hx, hz] = FIBRE[1], hy = groundAt(hx + 1.2, hz + 1.4)
  box(group, [1.7, 1.6, 1.5], kit.mat('#d9dcd6'), [hx + 1.2, hy, hz + 1.4])
  box(group, [.3, .08, .3], cap, [hx + 1.2, hy + 1.62, hz + 1.4])
  box(group, [.9, .1, .9], kit.mat('#30393e'), [FIBRE[2][0], groundAt(FIBRE[2][0], FIBRE[2][1]), FIBRE[2][1]])
  mergeStatic(group)
  const label = sceneLabel('Fibre link')
  label.object.position.set(41, groundAt(41, 9) + .8, 9); group.add(label.object)
  return { group, label, path }
}
