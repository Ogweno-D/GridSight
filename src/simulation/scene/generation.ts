// Generation assets: solar farm, hydro plant (dam is part of the terrain) and geothermal plant (Olkaria-type sites).
import * as THREE from 'three'
import { DAM, PADS, POWERHOUSE } from './layout'
import { Kit, box, cyl, dynamic, mergeStatic, pipe } from './kit'
import { sceneLabel, type SceneLabel } from './labels'
import { fence } from './gridInfrastructure'
import { groundAt, heightAt } from './terrain'

export interface Asset { group:THREE.Group; label:SceneLabel; update?(dt:number, time:number, activity:number):void }

function panelTexture():THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 64
  const c = canvas.getContext('2d')!
  c.fillStyle = '#9fb3bf'; c.fillRect(0, 0, 128, 64)
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#1c3a5e' : '#20426a'; c.fillRect(i * 16 + 1, j * 16 + 1, 14, 14) }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createSolarFarm(kit:Kit):Asset {
  const group = new THREE.Group()
  const rect = PADS.solar
  const panel = new THREE.MeshStandardMaterial({ map:panelTexture(), metalness:.35, roughness:.32, emissive:'#0d2a44', emissiveIntensity:.15 })
  const frame = kit.mat('#8c979b', { metal:.5, rough:.5 })
  for (let z = rect[1] + 2.4; z < rect[3] - 1.5; z += 3.1) {
    for (let x = rect[0] + 2.6; x < rect[2] - 2; x += 4.8) {
      const y = groundAt(x, z)
      for (const dx of [-1.6, 1.6]) { cyl(group, .05, .05, .75, frame, [x + dx, y, z + .45], 4); cyl(group, .05, .05, 1.15, frame, [x + dx, y, z - .45], 4) }
      const table = new THREE.Mesh(new THREE.BoxGeometry(4.3, .08, 1.9), panel)
      table.position.set(x, y + 1.05, z); table.rotation.x = -.21; group.add(table)
    }
  }
  fence(group, kit, rect, groundAt((rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2) - .05)
  // Inverter / step-up station feeding the overhead line.
  const y = groundAt(14.5, -11.4)
  box(group, [2.2, 1.3, 1.3], kit.mat('#e3e6e2'), [14.6, y, -13.3])
  box(group, [1.1, 1.1, 1], kit.mat('#5f6e74', { metal:.3 }), [16.3, y, -13.3])
  mergeStatic(group)
  const label = sceneLabel('Solar farm')
  label.object.position.set((rect[0] + rect[2]) / 2, y + 3.2, (rect[1] + rect[3]) / 2); group.add(label.object)
  const update = (_dt:number, _time:number, activity:number) => { panel.emissiveIntensity = .08 + activity * .25 }
  return { group, label, update }
}

export function createHydroPlant(kit:Kit):Asset {
  const group = new THREE.Group()
  const steel = kit.mat('#56636b', { metal:.55, rough:.4 })
  const [px, pz] = POWERHOUSE, py = groundAt(px, pz)
  // Penstocks: intake at the dam, down the escarpment to the powerhouse.
  for (const dx of [-1.1, 1.1]) {
    const intake = new THREE.Vector3(px + dx, DAM.crest - .6, DAM.z + .4)
    const midZ = -17.6, mid = new THREE.Vector3(px + dx, heightAt(px + dx, midZ) + .55, midZ)
    const foot = new THREE.Vector3(px + dx, py + .9, pz - 2.2)
    pipe(group, intake, mid, .38, steel, 10); pipe(group, mid, foot, .38, steel, 10)
    cyl(group, .55, .6, .9, kit.mat('#9a978e'), [mid.x, mid.y - .9, mid.z], 8)
    for (const t of [.3, .6]) { const p = mid.clone().lerp(foot, t), ground = heightAt(p.x, p.z); box(group, [.5, p.y - ground, .5], kit.mat('#9a978e'), [p.x, ground - .1, p.z]) }
  }
  // Powerhouse with turbine hall roof and switchyard.
  box(group, [6, 3.2, 4], kit.mat('#d6d1c4'), [px, py - .1, pz])
  box(group, [6.4, .25, 4.4], kit.mat('#3f5560', { metal:.3 }), [px, py + 3.05, pz])
  for (let k = 0; k < 4; k++) box(group, [.9, 1.3, .06], kit.mat('#2a3a44', { metal:.2, rough:.3 }), [px - 2.1 + k * 1.4, py + 1, pz + 2.02])
  box(group, [2.4, 1.3, 1.6], kit.mat('#5f6e74', { metal:.3 }), [px + 4.4, py, pz + .4])
  mergeStatic(group)
  // Turbine-hall windows glow faintly when the plant runs.
  const glow = new THREE.MeshStandardMaterial({ color:'#16323c', emissive:'#7fe7c9', emissiveIntensity:.4 })
  const strip = dynamic(new THREE.Mesh(new THREE.BoxGeometry(5.4, .22, .05), glow)); strip.position.set(px, py + 2.5, pz + 2.03); group.add(strip)
  const label = sceneLabel('Hydro plant')
  label.object.position.set(px - 6.5, py + 3, pz + 1.5); group.add(label.object)
  const update = (_dt:number, time:number, activity:number) => { glow.emissiveIntensity = activity * (.5 + .15 * Math.sin(time * 2)) }
  return { group, label, update }
}

export function createGeothermalPlant(kit:Kit):Asset {
  const group = new THREE.Group()
  const rect = PADS.geothermal, cx = (rect[0] + rect[2]) / 2, cz = (rect[1] + rect[3]) / 2, y = groundAt(cx, cz)
  box(group, [rect[2] - rect[0], .2, rect[3] - rect[1]], kit.mat('#a39a86', { rough:1 }), [cx, y - .1, cz])
  box(group, [4.5, 2.6, 3.2], kit.mat('#dad6ca'), [cx - 1.5, y, cz + 3.5])
  box(group, [4.8, .2, 3.5], kit.mat('#3d4d55'), [cx - 1.5, y + 2.6, cz + 3.5])
  const towerShape = new THREE.LatheGeometry([new THREE.Vector2(1.5, 0), new THREE.Vector2(1.05, 1.6), new THREE.Vector2(1, 2.4), new THREE.Vector2(1.2, 3.2)], 20)
  const towerMaterial = kit.mat('#c8c5bd'); towerMaterial.side = THREE.DoubleSide
  const towers:THREE.Vector3[] = []
  for (const dx of [-2.6, 1.4]) { const t = new THREE.Mesh(towerShape, towerMaterial); t.position.set(cx + dx, y, cz - 2.6); group.add(t); towers.push(new THREE.Vector3(cx + dx, y + 3.3, cz - 2.6)) }
  // Silver steam pipelines with expansion loops, typical of Kenyan Rift geothermal fields.
  const silver = kit.mat('#d7dcdf', { metal:.7, rough:.3 })
  const wells:THREE.Vector3[] = []
  for (const [wx, wz] of [[rect[0] + 1, rect[1] + 1.2], [rect[2] - 1, rect[1] + 2]]) {
    const wy = groundAt(wx, wz)
    box(group, [1.2, .6, 1.2], kit.mat('#7d7468'), [wx, wy, wz]); wells.push(new THREE.Vector3(wx, wy + 1, wz))
    const a = new THREE.Vector3(wx, wy + .8, wz), b = new THREE.Vector3(wx, wy + .8, cz + 1.5), c = new THREE.Vector3(cx - 1.5, wy + .8, cz + 1.5)
    pipe(group, a, b, .14, silver); pipe(group, b, c, .14, silver)
    const loop = b.clone().lerp(c, .5); pipe(group, loop, loop.clone().setY(loop.y + 1.2), .14, silver); pipe(group, loop.clone().setY(loop.y + 1.2), loop.clone().setY(loop.y + 1.2).setX(loop.x + 1), .14, silver); pipe(group, loop.clone().setY(loop.y + 1.2).setX(loop.x + 1), loop.clone().setX(loop.x + 1), .14, silver)
  }
  mergeStatic(group)
  // Steam plumes (soft, slow).
  const steamMaterial = new THREE.MeshStandardMaterial({ color:'#f3f6f6', transparent:true, opacity:.4, depthWrite:false, roughness:1 })
  const puffGeometry = new THREE.SphereGeometry(1, 10, 8)
  const puffs = [...towers.map(p => ({ origin:p, size:1.1 })), ...wells.map(p => ({ origin:p, size:.45 }))].flatMap(source => [0, .33, .66].map(phase => {
    const mesh = dynamic(new THREE.Mesh(puffGeometry, steamMaterial)); group.add(mesh); return { mesh, phase, ...source }
  }))
  const label = sceneLabel('Geothermal plant')
  label.object.position.set(cx, y + 6, cz); group.add(label.object)
  const update = (_dt:number, time:number, activity:number) => {
    for (const puff of puffs) {
      const t = (time * .18 + puff.phase) % 1
      puff.mesh.visible = activity > 0
      puff.mesh.position.set(puff.origin.x + t * 1.2, puff.origin.y + t * 3.2, puff.origin.z - t * .6)
      puff.mesh.scale.setScalar(puff.size * (.6 + t * 1.3))
    }
    steamMaterial.opacity = .38 * activity
  }
  return { group, label, update }
}
