// Vegetation: flat-topped acacia across the savanna, eucalyptus windbreaks and tea rows on the highland plateau.
import * as THREE from 'three'
import { DAM, LINES, PADS, ROADS, STORY, WORLD, distanceToPolyline, insideRect, type Rect } from './layout'
import { Kit, cyl, mergeStatic, seeded } from './kit'
import { groundAt, heightAt, isWater } from './terrain'

export interface Vegetation { group:THREE.Group; highland:THREE.Group; arid:THREE.Group }

export function blocked(x:number, z:number, extra:Rect[] = [], margin = 1.2):boolean {
  if (x < WORLD.x0 + 1 || x > WORLD.x1 - 1 || z < WORLD.z0 + 1 || z > WORLD.z1 - 1) return true
  if (Object.values(PADS).some(rect => rect !== PADS.community && insideRect(x, z, rect, margin))) return true
  if (extra.some(rect => insideRect(x, z, rect, margin))) return true
  if (Object.values(STORY).some(rect => insideRect(x, z, rect, margin))) return true
  if (isWater(x, z, .5)) return true
  if (ROADS.some(road => distanceToPolyline(x, z, road.points) < road.width / 2 + margin)) return true
  if (Object.values(LINES).some(line => distanceToPolyline(x, z, line) < .9)) return true
  return insideRect(x, z, [DAM.x0 - 1, DAM.z - 1, DAM.x1 + 1, -8], 0)
}

export function createVegetation(kit:Kit, avoid:Rect[]):Vegetation {
  const group = new THREE.Group(), highland = new THREE.Group(), arid = new THREE.Group()
  const random = seeded(7)
  const bark = kit.mat('#5a4330'), acacia = kit.mat('#5d7733', { flat:true }), acaciaDry = kit.mat('#7b7a3c', { flat:true })
  const fig = kit.mat('#3f6a2e', { flat:true }), euca = kit.mat('#6d8a5e', { flat:true }), tea = kit.mat('#3f8f3a', { flat:true }), rock = kit.mat('#8b8378', { flat:true })
  const canopy = new THREE.SphereGeometry(1, 9, 6)
  const tree = (parent:THREE.Object3D, x:number, z:number, kind:'acacia' | 'fig' | 'euca', scale:number, material?:THREE.Material) => {
    const y = heightAt(x, z) - .1
    if (kind === 'acacia') {
      const trunk = cyl(parent, .07 * scale, .12 * scale, 1.5 * scale, bark, [x, y, z], 6); trunk.rotation.z = (random() - .5) * .25
      const top = new THREE.Mesh(canopy, material ?? acacia); top.scale.set(1.35 * scale, .3 * scale, 1.1 * scale); top.position.set(x + trunk.rotation.z * -.6 * scale, y + 1.55 * scale, z); parent.add(top)
    } else if (kind === 'fig') {
      cyl(parent, .1 * scale, .14 * scale, .9 * scale, bark, [x, y, z], 6)
      const top = new THREE.Mesh(canopy, fig); top.scale.setScalar(.95 * scale); top.position.set(x, y + 1.5 * scale, z); parent.add(top)
    } else {
      cyl(parent, .06 * scale, .1 * scale, 2.4 * scale, bark, [x, y, z], 6)
      const top = new THREE.Mesh(canopy, euca); top.scale.set(.6 * scale, 1.5 * scale, .6 * scale); top.position.set(x, y + 2.7 * scale, z); parent.add(top)
    }
  }
  const scatter = (count:number, attempts:number, accept:(x:number, z:number) => boolean, place:(x:number, z:number) => void) => {
    let placed = 0
    for (let i = 0; i < attempts && placed < count; i++) {
      const x = WORLD.x0 + random() * (WORLD.x1 - WORLD.x0), z = WORLD.z0 + random() * (WORLD.z1 - WORLD.z0)
      if (blocked(x, z, avoid) || !accept(x, z)) continue
      place(x, z); placed++
    }
  }
  const lowland = (x:number, z:number) => groundAt(x, z) < 1.2 && !insideRect(x, z, PADS.community, 0)
  // Savanna acacia (both climates), denser and greener in the highlands.
  scatter(42, 2000, lowland, (x, z) => tree(group, x, z, 'acacia', .8 + random() * .55))
  scatter(18, 1500, lowland, (x, z) => tree(arid, x, z, 'acacia', .7 + random() * .4, acaciaDry))
  scatter(16, 1500, lowland, (x, z) => tree(highland, x, z, 'fig', .8 + random() * .4))
  // Shade trees between homes.
  scatter(12, 1500, (x, z) => insideRect(x, z, PADS.community, -1), (x, z) => tree(group, x, z, 'fig', .7 + random() * .35))
  // Eucalyptus windbreaks on the plateau rim.
  for (let x = -40; x < -30; x += 1.7) tree(highland, x + random() * .5, -15.8 - random() * .6, 'euca', .85 + random() * .3)
  for (let x = -14; x < -5.5; x += 1.7) tree(highland, x + random() * .5, -15.8 - random() * .6, 'euca', .85 + random() * .3)
  // Tea rows on the plateau (highland sites only).
  for (const [x0, x1] of [[-40.5, -32.5], [-13, -5.5]]) {
    for (let z = -32.6; z < -19; z += 1.25) {
      for (let x = x0; x < x1; x += 1.9) {
        if (isWater(x, z, .6) || insideRect(x, z, [DAM.x0, DAM.z - 1, DAM.x1, -8], 0)) continue
        const bush = new THREE.Mesh(new THREE.BoxGeometry(1.75, .5, .7), tea)
        bush.position.set(x + .9, heightAt(x + .9, z) + .2, z); highland.add(bush)
      }
    }
  }
  // Rocks and kopjes.
  const rockGeometry = new THREE.DodecahedronGeometry(1, 0)
  scatter(26, 1500, () => true, (x, z) => { const r = new THREE.Mesh(rockGeometry, rock); r.scale.set(.3 + random() * .5, .2 + random() * .35, .3 + random() * .5); r.rotation.y = random() * 3; r.position.set(x, heightAt(x, z), z); group.add(r) })
  for (const part of [group, highland, arid]) mergeStatic(part)
  group.add(highland, arid)
  return { group, highland, arid }
}
