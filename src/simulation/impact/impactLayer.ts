// Community Impact layer for the 3D scene: clickable pins (accessible HTML buttons), click-to-explain picking on the
// buildings themselves, a highlight ring for the selected item, and illustrative people and vehicles.
// Everything here is presentation only: it reads hotspot ids and the site's source kind, never energy figures.
import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import type { SourceKind, SourceToggles } from '../model'
import { ROADS, type XZ } from '../scene/layout'
import { groundAt, isWater } from '../scene/terrain'
import { COMMUNITY_HOTSPOTS, HOTSPOTS, HOTSPOT_ORDER, hotspotAnchor, hotspotAt, type HotspotId } from './benefits'
import { iconSvg } from './icons'

export interface ImpactLayerState { visible:boolean; active:HotspotId | null; source:SourceKind; community:boolean; sources:SourceToggles; onHold:boolean }
export interface ImpactLayer {
  /** People, vehicles and the highlight ring: add to the scene. */
  group:THREE.Group
  setState(state:ImpactLayerState):void
  setSize(width:number, height:number):void
  update(dt:number, time:number, animate:boolean):void
  render(camera:THREE.Camera):void
  /** World position a hotspot's pin points at (for camera focus). */
  anchor(id:HotspotId):THREE.Vector3
  dispose():void
}
interface Options { container:HTMLElement; canvas:HTMLCanvasElement; camera:THREE.Camera; scene:THREE.Scene; onSelect(id:HotspotId):void }

// ── Illustrative people ──────────────────────────────────────────────────────────────────────────────
type Role = 'tech' | 'techAlt' | 'guard' | 'student' | 'teacher' | 'vendor' | 'shopper'
type Cluster = 'dataCentre' | 'solar' | 'hydro' | 'grid' | 'school' | 'market' | 'shops'
interface Figure { cluster:Cluster; role:Role; at:XZ; path?:XZ[]; speed?:number }
const ROLE_COLOURS:Record<Role, string[]> = {
  tech:['#f28c28'], techAlt:['#d4e64a'], guard:['#2b3f5c'], student:['#2f7a4f'], teacher:['#7a4f9a'],
  vendor:['#c9873a', '#b5533f'], shopper:['#3f6fa3', '#d8c9a8', '#8e3d33', '#5a6d4e']
}
const HATS:Partial<Record<Role, string>> = { tech:'#f5f5ef', techAlt:'#f5d24a', guard:'#1e2a38' }
const SKIN = ['#6b4430', '#5a3a26', '#7a4e33', '#4f3322']
const ALL_FIGURES:Figure[] = [
  // Data centre: security at the gate, technicians around the hall, cooling yard, transformer and pods.
  { cluster:'dataCentre', role:'guard', at:[22.7, 10.3] },
  { cluster:'dataCentre', role:'tech', at:[23.5, 12.6], path:[[23.5, 10.6], [23.5, 12.6], [33.6, 12.6]], speed:.9 },
  { cluster:'dataCentre', role:'techAlt', at:[34, 16.6] },
  { cluster:'dataCentre', role:'tech', at:[19, 24.2], path:[[19, 24.2], [33.5, 24.2]], speed:.8 },
  { cluster:'dataCentre', role:'techAlt', at:[17.9, 11.5] },
  { cluster:'dataCentre', role:'tech', at:[23.7, 23.4] },
  // Solar farm maintenance crew in the aisles between panel rows.
  { cluster:'solar', role:'tech', at:[15, -24.95], path:[[14.5, -24.95], [34, -24.95]], speed:.7 },
  { cluster:'solar', role:'techAlt', at:[25.3, -18.75] },
  { cluster:'solar', role:'tech', at:[31.2, -21.85] },
  // Hydro powerhouse and substation crews.
  { cluster:'hydro', role:'tech', at:[-19.6, -6.6] },
  { cluster:'hydro', role:'techAlt', at:[-25.6, -8.4] },
  { cluster:'grid', role:'tech', at:[-3.5, .9], path:[[-4, .9], [4.5, .9]], speed:.6 },
  { cluster:'grid', role:'techAlt', at:[-6.8, -4] },
  // School: a training session on the playing field.
  { cluster:'school', role:'teacher', at:[-23.2, 16.5] },
  ...([[-25.2, 18.5], [-24.2, 19.1], [-23.2, 19.3], [-22.2, 19.1], [-21.2, 18.5], [-24.7, 20.2], [-23.2, 20.4], [-21.7, 20.2]] as XZ[]).map(at => ({ cluster:'school' as const, role:'student' as const, at })),
  // Market vendors and shoppers.
  { cluster:'market', role:'vendor', at:[-12.6, 26.6] },
  { cluster:'market', role:'vendor', at:[-10.4, 26.6] },
  { cluster:'market', role:'shopper', at:[-11.5, 24.5] },
  { cluster:'market', role:'shopper', at:[-14, 24.3], path:[[-14, 24.3], [-8.8, 24.3]], speed:.5 },
  { cluster:'market', role:'shopper', at:[-9.2, 23.6] },
  // Customers outside the row of shops.
  { cluster:'shops', role:'shopper', at:[-13.4, 7.1], path:[[-13.4, 7.1], [-5.6, 7.1]], speed:.55 },
  { cluster:'shops', role:'shopper', at:[-6, 7.2], path:[[-5.6, 7.3], [-13.2, 7.3]], speed:.45 },
  { cluster:'shops', role:'shopper', at:[-10.6, 7] }
]
const FIGURES = ALL_FIGURES.filter(figure => !isWater(figure.at[0], figure.at[1], .2))

const pathLength = (path:XZ[]) => path.slice(1).reduce((sum, point, i) => sum + Math.hypot(point[0] - path[i][0], point[1] - path[i][1]), 0)
/** Ping-pong position along a polyline. */
function along(path:XZ[], distance:number):XZ {
  const total = pathLength(path) || 1
  let d = distance % (total * 2); if (d > total) d = total * 2 - d
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], length = Math.hypot(bx - ax, bz - az)
    if (d <= length) { const t = length ? d / length : 0; return [ax + (bx - ax) * t, az + (bz - az) * t] }
    d -= length
  }
  return path[path.length - 1]
}

// ── Illustrative traffic on the main road ─────────────────────────────────────────────────────────────
const MAIN_ROAD = ROADS[0].points
const roadZ = (x:number) => {
  for (let i = 0; i < MAIN_ROAD.length - 1; i++) {
    const [ax, az] = MAIN_ROAD[i], [bx, bz] = MAIN_ROAD[i + 1]
    if (x >= ax && x <= bx) return az + (bz - az) * ((x - ax) / (bx - ax || 1))
  }
  return MAIN_ROAD[0][1]
}
const roadY = (x:number, z:number) => (isWater(x, z, .4) ? groundAt(x, z) + .3 : groundAt(x, z)) + .12

function vehicle(kind:'matatu' | 'truck'):THREE.Group {
  const group = new THREE.Group()
  const add = (size:[number, number, number], colour:string, at:[number, number, number]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color:colour, roughness:.6, metalness:.15 }))
    mesh.position.set(at[0], at[1] + size[1] / 2, at[2]); mesh.castShadow = true; group.add(mesh)
  }
  add([kind === 'matatu' ? 2.3 : 2.9, .22, .9], '#1c2226', [0, 0, 0])
  if (kind === 'matatu') {
    add([2.3, .82, .98], '#eceee9', [0, .2, 0]); add([2.32, .14, 1], '#e8b923', [0, .44, 0]); add([1.7, .26, 1.01], '#26323a', [-.1, .66, 0])
  } else {
    add([.8, .85, .96], '#3f6fa3', [1.02, .2, 0]); add([.5, .26, .98], '#26323a', [1.2, .66, 0]); add([1.95, 1.1, 1.02], '#c9d0d1', [-.42, .2, 0])
  }
  return group
}

export function createImpactLayer(options:Options):ImpactLayer {
  const { container, canvas, camera, scene } = options
  const group = new THREE.Group()
  group.name = 'community-impact'

  // People: one instanced mesh per body part, so every figure costs three draw calls in total.
  const bodyGeometry = new THREE.CapsuleGeometry(.15, .42, 3, 8), headGeometry = new THREE.SphereGeometry(.12, 10, 8), hatGeometry = new THREE.CylinderGeometry(.15, .15, .07, 10)
  const material = () => new THREE.MeshStandardMaterial({ color:'#ffffff', roughness:.8 })
  const bodies = new THREE.InstancedMesh(bodyGeometry, material(), FIGURES.length)
  const heads = new THREE.InstancedMesh(headGeometry, material(), FIGURES.length)
  const hats = new THREE.InstancedMesh(hatGeometry, material(), FIGURES.length)
  for (const mesh of [bodies, heads, hats]) { mesh.castShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(mesh) }
  const colour = new THREE.Color()
  FIGURES.forEach((figure, i) => {
    const palette = ROLE_COLOURS[figure.role]
    bodies.setColorAt(i, colour.set(palette[i % palette.length]))
    heads.setColorAt(i, colour.set(SKIN[i % SKIN.length]))
    hats.setColorAt(i, colour.set(HATS[figure.role] ?? SKIN[i % SKIN.length]))
  })
  const shown = new Set<Cluster>()
  const matrix = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0)
  const placeFigures = (time:number) => {
    FIGURES.forEach((figure, i) => {
      if (!shown.has(figure.cluster)) { bodies.setMatrixAt(i, hidden); heads.setMatrixAt(i, hidden); hats.setMatrixAt(i, hidden); return }
      const walking = Boolean(figure.path)
      const [x, z] = walking ? along(figure.path!, time * (figure.speed ?? .6) + i * 1.7) : figure.at
      const y = groundAt(x, z) + (figure.cluster === 'school' ? .07 : 0) + (walking ? Math.abs(Math.sin(time * 7 + i)) * .04 : 0)
      bodies.setMatrixAt(i, matrix.makeTranslation(x, y + .36, z))
      heads.setMatrixAt(i, matrix.makeTranslation(x, y + .86, z))
      hats.setMatrixAt(i, HATS[figure.role] ? matrix.makeTranslation(x, y + .97, z) : hidden)
    })
    for (const mesh of [bodies, heads, hats]) mesh.instanceMatrix.needsUpdate = true
  }

  // Traffic: a matatu heading east and a delivery truck heading west.
  const traffic = [{ mesh:vehicle('matatu'), dir:1, speed:4.2, offset:0 }, { mesh:vehicle('truck'), dir:-1, speed:3.4, offset:30 }]
  for (const car of traffic) group.add(car.mesh)
  const placeTraffic = (time:number) => {
    for (const car of traffic) {
      const span = 84, d = (time * car.speed + car.offset) % span
      const x = car.dir > 0 ? -42 + d : 42 - d, z = roadZ(x) - car.dir * .6
      car.mesh.position.set(x, roadY(x, z), z); car.mesh.rotation.y = car.dir > 0 ? 0 : Math.PI
    }
  }

  // Highlight ring under the selected hotspot.
  const ring = new THREE.Mesh(new THREE.RingGeometry(.84, 1, 64), new THREE.MeshBasicMaterial({ color:'#9ef0cb', transparent:true, opacity:.8, depthWrite:false, side:THREE.DoubleSide }))
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color:'#33d49a', transparent:true, opacity:.12, depthWrite:false }))
  for (const mesh of [ring, disc]) { mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 5; mesh.userData.noPick = true; group.add(mesh) }

  // Pins: HTML buttons in their own CSS2D layer, so the "Scene labels" switch doesn't hide them.
  const pins = new CSS2DRenderer()
  pins.domElement.className = 'sim-pins'
  container.appendChild(pins.domElement)
  const pinRoot = new THREE.Scene() // holds only the CSS2D pins; never drawn by WebGL
  const pinObjects = new Map<HotspotId, { object:CSS2DObject; button:HTMLButtonElement }>()
  for (const id of HOTSPOT_ORDER) {
    const hotspot = HOTSPOTS[id]
    const wrapper = document.createElement('div')
    wrapper.className = 'sim-pin-anchor'
    const button = document.createElement('button')
    button.type = 'button'; button.className = 'sim-pin'; button.dataset.hotspot = id
    // Community pins sit close together, so they show just their icon until zoomed in, hovered, focused or selected.
    if (COMMUNITY_HOTSPOTS.has(id)) button.dataset.compact = ''
    button.setAttribute('aria-pressed', 'false')
    button.setAttribute('aria-label', `${hotspot.pin}: ${hotspot.title}, community impact`) // starts with the visible text (WCAG 2.5.3)
    button.title = `${hotspot.title} · community impact`
    button.innerHTML = `<span class="sim-pin-icon">${iconSvg(hotspot.icon)}</span><span class="sim-pin-text"></span>`
    button.querySelector('.sim-pin-text')!.textContent = hotspot.pin
    button.addEventListener('click', () => options.onSelect(id))
    wrapper.appendChild(button)
    const object = new CSS2DObject(wrapper)
    object.center.set(.5, 1)
    pinRoot.add(object)
    pinObjects.set(id, { object, button })
  }

  let state:ImpactLayerState | null = null
  let dirty = true
  const anchor = (id:HotspotId) => { const a = hotspotAnchor(id, state?.source ?? 'hydro'); return new THREE.Vector3(a.x, groundAt(a.x, a.z), a.z) }
  const setState = (next:ImpactLayerState) => {
    state = next
    dirty = true
    group.visible = next.visible
    pins.domElement.style.display = next.visible ? '' : 'none'
    shown.clear()
    if (next.visible) {
      for (const cluster of ['dataCentre', 'grid'] as const) shown.add(cluster)
      if (next.sources.solar) shown.add('solar')
      if (next.sources.hydro) shown.add('hydro')
      if (next.community) for (const cluster of ['school', 'market', 'shops'] as const) shown.add(cluster)
    }
    for (const [id, pin] of pinObjects) {
      const a = hotspotAnchor(id, next.source)
      pin.object.position.set(a.x, groundAt(a.x, a.z) + a.lift, a.z)
      pin.object.visible = next.visible && (next.community || !COMMUNITY_HOTSPOTS.has(id))
      pin.button.setAttribute('aria-pressed', String(next.active === id))
      pin.button.dataset.state = next.onHold ? 'hold' : 'potential'
    }
    const active = next.active && next.visible ? next.active : null
    ring.visible = disc.visible = Boolean(active)
    if (active) {
      const a = hotspotAnchor(active, next.source), y = groundAt(a.x, a.z) + .35
      ring.position.set(a.x, y, a.z); disc.position.set(a.x, y - .02, a.z)
      ring.scale.setScalar(a.ring); disc.scale.setScalar(a.ring)
    }
  }

  let lastTime = -1
  const update = (_dt:number, time:number, animate:boolean) => {
    if (!state?.visible) return
    // Re-place figures only when the clock moves (it stands still under reduced motion) or the state changed.
    if (dirty || time !== lastTime) { placeFigures(time); placeTraffic(time); lastTime = time; dirty = false }
    if (ring.visible) {
      const pulse = animate ? Math.sin(time * 3) : 0
      ;(ring.material as THREE.MeshBasicMaterial).opacity = .62 + .25 * pulse
      const a = state.active ? hotspotAnchor(state.active, state.source) : null
      if (a) ring.scale.setScalar(a.ring * (1 + .05 * pulse))
    }
  }

  // Picking: a click or tap (not a drag) on a building selects its hotspot. Ground points map to zones because
  // static meshes are merged per material, so one mesh can span several buildings.
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2()
  const visibleChain = (object:THREE.Object3D | null):boolean => { for (let o = object; o; o = o.parent) if (!o.visible) return false; return true }
  const pickAt = (clientX:number, clientY:number):HotspotId | null => {
    const r = canvas.getBoundingClientRect()
    if (!r.width || !r.height) return null
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    for (const hit of raycaster.intersectObjects(scene.children, true)) {
      if (!(hit.object as THREE.Mesh).isMesh || hit.object.userData.noPick || !visibleChain(hit.object)) continue
      return hotspotAt(hit.point.x, hit.point.z)
    }
    return null
  }
  let press:{ x:number; y:number; t:number } | null = null
  const onDown = (event:PointerEvent) => { press = event.isPrimary && event.button === 0 ? { x:event.clientX, y:event.clientY, t:performance.now() } : null }
  const onUp = (event:PointerEvent) => {
    const start = press; press = null
    if (!start || !event.isPrimary) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6 || performance.now() - start.t > 650) return
    const id = pickAt(event.clientX, event.clientY)
    if (id) options.onSelect(id)
  }
  let hoverTimer = 0
  const onMove = (event:PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.buttons || hoverTimer) return
    const { clientX, clientY } = event
    hoverTimer = window.setTimeout(() => { hoverTimer = 0; canvas.style.cursor = pickAt(clientX, clientY) ? 'pointer' : '' }, 90)
  }
  const onCancel = () => { press = null }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointercancel', onCancel)

  return {
    group, setState, update, anchor,
    setSize:(width, height) => pins.setSize(width, height),
    render:cam => {
      if (!state?.visible) return
      const zoom = (cam as THREE.OrthographicCamera).zoom >= 1.5 ? 'near' : 'far'
      if (pins.domElement.dataset.zoom !== zoom) pins.domElement.dataset.zoom = zoom
      pins.render(pinRoot, cam)
    },
    dispose:() => {
      window.clearTimeout(hoverTimer)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointercancel', onCancel)
      for (const { object } of pinObjects.values()) object.element.remove()
      pinRoot.clear()
      pins.domElement.remove()
      // Meshes in `group` are released by the scene's disposeTree; dispose here too in case the group was detached.
      group.traverse(object => { const mesh = object as THREE.Mesh; if (mesh.isMesh) { mesh.geometry.dispose(); (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => m.dispose()) } })
      for (const mesh of [bodies, heads, hats]) mesh.dispose()
    }
  }
}
