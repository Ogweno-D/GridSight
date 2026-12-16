// "See GridSight in Action": choreographs the walkthrough inside the existing scene.
//
// Stateless with respect to time: every frame it derives what should be visible from (scene, beat, t), so jumping,
// replaying and pausing need no bookkeeping. It owns the story-only objects (cast, vehicles, props, analysis overlays,
// pins and extra flows) and drives the existing ones (construction stages, flows, labels, camera). It never computes
// energy figures: heights, angles, hours and verdicts come from the SimulationModel and the StoryPlan.
import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { SimulationModel, SourceKind, SourceToggles } from '../model'
import { formatKw } from '../model'
import { FLOW_COLOURS, daylight } from '../palette'
import { SCENE_ORDER, beatAt, type BeatId, type StoryPlan, type StorySceneId } from '../story/script'
import { createBlueprint, createDensityField, createEnergyColumn, createHoursRing, createSlopeGauge, createVerdict, type ColumnShow } from './analysisOverlays'
import type { Community } from './communityBuildings'
import { EnergyFlow } from './energyFlow'
import type { Battery, DataCentre, FibreLink } from './facilities'
import type { Asset } from './generation'
import type { Substation } from './gridInfrastructure'
import type { Kit } from './kit'
import { sceneLabel, type LabelTone, type SceneLabel } from './labels'
import { FIBRE, FIBRE_EXTENSION, JUNCTION, KIOSK_AT, TENT_AT, COMMUNITY_HUB, type XZ } from './layout'
import { ROUTES, createCrowd, createVehicle, type CastGroup } from './people'
import { createBarrier, createCrane, createKiosk, createPulse, createStakes, createTrainingTent } from './storyProps'
import { groundAt, type Terrain } from './terrain'

/** Walkthrough state from React. `restart` changes whenever a scene is (re)started. */
export interface StoryState { plan:StoryPlan; index:number; playing:boolean; restart:number; compare:boolean }

export interface StoryRig {
  kit:Kit; camera:THREE.OrthographicCamera; controls:OrbitControls
  terrain:Terrain; community:Community; substation:Substation; generation:Record<SourceKind, Asset>
  battery:Battery; dataCentre:DataCentre; fibre:FibreLink
  flows:{ generation:Record<SourceKind, EnergyFlow>; community:EnergyFlow[]; potential:EnergyFlow; supply:EnergyFlow; battery:EnergyFlow; fibre:EnergyFlow }
  paths:{ generation:Record<SourceKind, THREE.Vector3[]>; potential:THREE.Vector3[]; supply:THREE.Vector3[] }
  lines:{ supply:THREE.Object3D; battery:THREE.Object3D }
  /** Share of the stage height covered by the walkthrough card (shots are framed in the space above it). */
  insetFraction():number
}
/** `dt` is the capped animation step; `step` is real time since the last frame (capped at .5 s), which keeps camera
 *  flights in step with the beats on slow devices. */
export interface StoryFrame { story:StoryState; model:SimulationModel; sources:SourceToggles; t:number; dt:number; step:number; time:number; animate:boolean }
export interface StoryDirector {
  /** Story-only objects: add once to the scene. */
  group:THREE.Group
  /** Extra flows the scene must update every frame. */
  flows:EnergyFlow[]
  frame(input:StoryFrame):void
  /** Hides everything story-only; the caller then re-applies explore mode. */
  clear():void
  /** The user moved the camera: stop steering until the next scene or `resumeCamera`. */
  releaseCamera():void
  resumeCamera():void
}

interface Shot { target:[number, number, number]; az:number; el:number; zoom:number; drift?:number }
const SOURCE_AT:Record<SourceKind, [number, number, number]> = { hydro:[-21, 3, -12], solar:[25, 0, -21], geothermal:[6, 1, -25] }
const RADIUS = 140
const clamp01 = (v:number) => Math.max(0, Math.min(1, v))
const smooth = (p:number) => { const t = clamp01(p); return t * t * t * (t * (t * 6 - 15) + 10) }
const lerpAngle = (a:number, b:number, k:number) => { let d = ((b - a + 540) % 360) - 180; return a + d * k }

/** `podsX` is the middle of the compute modules in use (their count follows the requested load). */
function shotFor(id:BeatId, model:SimulationModel, plan:StoryPlan, podsX:number):Shot {
  const [sx, sy, sz] = SOURCE_AT[model.source]
  switch (id) {
    case 'arrive': return { target:[-6, 0, 8], az:28, el:40, zoom:.95, drift:1.6 }
    case 'people': return { target:[-15, 1, 18], az:22, el:36, zoom:2.1 }
    case 'existing': return { target:[sx, sy, sz], az:34, el:36, zoom:1.85 }
    case 'source': return { target:[sx, sy, sz], az:46, el:32, zoom:2.1 }
    case 'served': return { target:[-9, 1, 6], az:30, el:42, zoom:1.35 }
    case 'split': return { target:[8, 5.5, -1], az:22, el:24, zoom:2.1 }
    case 'surplus': return { target:[4, 1, 3], az:34, el:40, zoom:1.6 }
    case 'energy': return { target:[9, 5.5, -2], az:16, el:24, zoom:2 }
    case 'power-gate': return { target:[10, 5.5, -2], az:30, el:22, zoom:2.3 }
    case 'density': return { target:[-16, 2, 19], az:20, el:58, zoom:1.85 }
    // Side-on (as low as the orbit limits allow), so the slab's tilt reads close to its true angle.
    case 'slope': return { target:[26, groundAt(26, 20) + 7.4, 15.5], az:90, el:15, zoom:3.4, drift:0 }
    case 'connectivity': return { target:[24, 1, 8], az:30, el:42, zoom:1.45 }
    case 'compute': return { target:[26, 1, 20], az:32, el:58, zoom:1.75 }
    case 'verdict': case 'hold': return { target:[26, 4, 20], az:34, el:36, zoom:1.6 }
    case 'prepare': return { target:[26, 1, 21], az:24, el:38, zoom:2.2 }
    case 'modules': return { target:[podsX + 1.5, 3, 25], az:18, el:30, zoom:2.4 }
    case 'storage': return { target:[11, 1, 14], az:28, el:38, zoom:2.5 }
    case 'power': return { target:[8, 1, 4], az:30, el:40, zoom:1.55 }
    case 'fibre': return { target:[35, 1, 11], az:26, el:38, zoom:2.3 }
    case 'cooling': return { target:[32, 3, 17], az:52, el:34, zoom:2.4 }
    case 'why': { const first = plan.failing[0]; return shotFor(first === 'density' ? 'density' : first === 'slope' ? 'slope' : 'power-gate', model, plan, podsX) }
    case 'change': case 'condition': return { target:[2, 1, 6], az:30, el:42, zoom:1 }
    case 'power-in': return { target:[10, 1, 6], az:28, el:40, zoom:1.3 }
    case 'racks': return { target:[podsX, 2, 25.5], az:12, el:28, zoom:2.8 }
    case 'cooling-on': return { target:[33, 3, 17], az:60, el:32, zoom:2.6 }
    case 'data': return { target:[35, 1, 11], az:30, el:36, zoom:2.2 }
    case 'no-power': return plan.failing.includes('power') ? { target:[12, 3, 5], az:26, el:30, zoom:1.5 } : { target:[26, 3, 20], az:30, el:38, zoom:1.7 }
    case 'community-first': case 'unchanged': return { target:[-12, 1, 15], az:28, el:40, zoom:1.5 }
    case 'jobs': return { target:[27, 1, 18], az:28, el:36, zoom:2.2 }
    case 'business': return { target:[18, 1, 4], az:24, el:34, zoom:2.6 }
    case 'skills': return { target:[5, 1, 21], az:26, el:36, zoom:2.4 }
    case 'infrastructure': return { target:[-8, 1, 11], az:24, el:46, zoom:1.5 }
    case 'revenue': return { target:[(sx + 18) / 2, 2, (sz + 10) / 2], az:28, el:44, zoom:1.15 }
    case 'activity': return { target:[-12, 1, 19], az:24, el:40, zoom:1.9 }
    case 'wide': case 'summary': return { target:[0, 1, 2], az:24, el:34, zoom:1.02, drift:2.4 }
  }
}

export function createStoryDirector(rig:StoryRig):StoryDirector {
  const { kit, camera, controls } = rig
  const group = new THREE.Group()
  const crowd = createCrowd()
  const vehicles = {
    matatu:createVehicle(kit, 'matatu', ROUTES.matatu, { speed:3.2, loop:true, park:.2 }),
    truck:createVehicle(kit, 'truck', ROUTES.truck, { speed:3, loop:true, offset:20, park:.38 }),
    bodaNorth:createVehicle(kit, 'boda', ROUTES.bodaNorth, { speed:2.6, park:.4 }),
    bodaEast:createVehicle(kit, 'boda', ROUTES.bodaEast, { speed:2.2, offset:9, park:.6 }),
    roller:createVehicle(kit, 'roller', ROUTES.roller, { speed:1.6, park:.5 })
  }
  const crane = createCrane(kit), stakes = createStakes(kit), barrier = createBarrier(kit), kiosk = createKiosk(kit), tent = createTrainingTent(kit)
  const overlays = { column:createEnergyColumn(), density:createDensityField(), slope:createSlopeGauge(), hours:createHoursRing(), blueprint:createBlueprint(rig.dataCentre.podSpots), verdict:createVerdict() }
  const [fx, fz] = FIBRE[FIBRE.length - 1]
  const pulses = {
    fibreEnd:createPulse(FLOW_COLOURS.fibre, fx - .8, fz, 1.1), pop:createPulse(FLOW_COLOURS.fibre, FIBRE[1][0] + 1.2, FIBRE[1][1] + 1.4, .8),
    junction:createPulse(FLOW_COLOURS.generation, JUNCTION[0], JUNCTION[1], 1), hub:createPulse(FLOW_COLOURS.community, COMMUNITY_HUB[0], COMMUNITY_HUB[1], 1.1),
    school:createPulse(FLOW_COLOURS.fibre, -19.5, 8.2, .8), clinic:createPulse(FLOW_COLOURS.fibre, -13.5, 17.3, .8),
    source:{ hydro:createPulse('#ffd34d', -22, -7.4, 1.3), solar:createPulse('#ffd34d', 14.6, -11.2, 1.3), geothermal:createPulse('#ffd34d', 5, -18, 1.3) } as Record<SourceKind, ReturnType<typeof createPulse>>
  }
  // Extra flows: possible shared-fibre extensions and possible energy payments back to the renewable project.
  const ground = (route:XZ[], lift:number) => route.map(([x, z]) => new THREE.Vector3(x, groundAt(x, z) + lift, z))
  const extension = [new EnergyFlow(ground(FIBRE_EXTENSION.school, .28), { colour:FLOW_COLOURS.fibre, style:'dotted', speed:7, bead:.16, tube:.08, maxBeads:22 }), new EnergyFlow(ground(FIBRE_EXTENSION.clinic, .28), { colour:FLOW_COLOURS.fibre, style:'dotted', speed:7, bead:.16, tube:.08, maxBeads:10 })]
  const lifted = (points:THREE.Vector3[]) => points.map(p => p.clone().setY(p.y + .55))
  const revenuePath = (kind:SourceKind) => lifted([...rig.paths.supply].reverse().concat([...rig.paths.potential].reverse(), [...rig.paths.generation[kind]].reverse()))
  const revenue = Object.fromEntries((['hydro', 'solar', 'geothermal'] as SourceKind[]).map(kind => [kind, new EnergyFlow(revenuePath(kind), { colour:'#ffd34d', bead:.27, tube:.05, speed:6, baseOpacity:.08, maxBeads:16 })])) as Record<SourceKind, EnergyFlow>
  const flows = [...extension, ...Object.values(revenue)]

  group.add(crowd.group, ...Object.values(vehicles).map(v => v.group), crane.group, stakes.outer, barrier.outer, kiosk.outer, tent.outer, ...Object.values(overlays).map(o => o.group))
  group.add(...[pulses.fibreEnd, pulses.pop, pulses.junction, pulses.hub, pulses.school, pulses.clinic, ...Object.values(pulses.source)].map(p => p.group), ...flows.map(f => f.group))

  // Story pins (HTML labels). Created once, shown per beat.
  const pins = new Map<string, SceneLabel>()
  const pinAt = (id:string, x:number, z:number, lift:number, parent:THREE.Object3D = group) => { const l = sceneLabel(id); l.object.position.set(x, groundAt(x, z) + lift, z); l.object.visible = false; parent.add(l.object); pins.set(id, l) }
  const pinOn = (id:string, object:THREE.Object3D, lift:number) => { const l = sceneLabel(id); l.object.position.set(0, lift, 0); l.object.visible = false; object.add(l.object); pins.set(id, l) }
  pinAt('homes', -22, 24, 3.2); pinAt('shops', -9.5, 9, 3.4); pinAt('school', -23.5, 9.8, 4); pinAt('clinic', -11.3, 17.3, 3.2); pinAt('market', -11.5, 25.8, 3.4)
  pinAt('junction', JUNCTION[0], JUNCTION[1], 4.4); pinAt('fibreEnd', fx - 1.6, fz, 1.8); pinAt('pad', 26, 20, 1.6)
  pinAt('modulesPin', 27, 27, 5.6); pinAt('batteryPin', 9.5, 14, 3.2); pinAt('supplyPin', 13, 9.6, 5); pinAt('fibrePin', 37.5, 10.5, 2.6); pinAt('coolingPin', 35.2, 16.6, 3.4)
  pinAt('powerIn', 18.6, 12.6, 3.2); pinAt('hallPin', 26, 17.5, 7)
  pinAt('crewPin', 23, 13, 2.6); pinAt('techPin', 35.2, 20.6, 2.6); pinAt('opsPin', 19.6, 18, 2.4)
  pinAt('kioskPin', KIOSK_AT[0], KIOSK_AT[1], 3.4); pinAt('tentPin', TENT_AT[0], TENT_AT[1], 4.2); pinAt('apprenticePin', 10.1, 18.4, 2.4)
  pinAt('schoolLink', -19.5, 8.2, 2.2); pinAt('clinicLink', -13.5, 17.3, 2.6); pinAt('hubPin', COMMUNITY_HUB[0], COMMUNITY_HUB[1], 4.6)
  // The school and grid-upgrade pins sit close together, so they open to either side of their anchors.
  pins.get('schoolLink')?.object.center.set(1, 1); pins.get('hubPin')?.object.center.set(0, 1)
  pinAt('revenuePin', 7, 8.4, 5.4); pinAt('busyPin', -11.5, 25.8, 3.6)
  pinOn('matatuPin', vehicles.matatu.group, 2.2); pinOn('truckPin', vehicles.truck.group, 2.4)
  for (const [kind, p] of Object.entries(pulses.source)) pinAt(`sourcePin-${kind}`, p.group.position.x, p.group.position.z, 3)

  // Explore-mode labels the story borrows.
  const exploreLabels = { ...Object.fromEntries(Object.entries(rig.generation).map(([kind, asset]) => [kind, asset.label])), community:rig.community.label, substation:rig.substation.label, battery:rig.battery.label, dataCentre:rig.dataCentre.label, fibre:rig.fibre.label } as Record<string, SceneLabel>

  // Camera steering. Shots are framed above the walkthrough card: the projection window is offset down by half the
  // card's share of the view (a view offset, so the orbit pivot stays on the subject), and the subject sits in the
  // visible area.
  let flight:{ from:Shot; to:Shot; t:number; duration:number } | null = null
  let current:Shot | null = null, applied:Shot | null = null, beatKey = '', sceneKey = '', userCamera = false
  let inset = 0, insetTarget = 0
  const readShot = ():Shot => {
    const offset = camera.position.clone().sub(controls.target), r = offset.length() || 1
    return { target:controls.target.toArray() as [number, number, number], az:THREE.MathUtils.radToDeg(Math.atan2(offset.x, offset.z)), el:THREE.MathUtils.radToDeg(Math.asin(offset.y / r)), zoom:camera.zoom }
  }
  const frameAboveCard = () => { if (inset > .001) camera.setViewOffset(1, 1, 0, inset / 2, 1, 1); else camera.clearViewOffset() }
  const applyShot = (shot:Shot) => {
    applied = { ...shot, target:[...shot.target] }
    const az = THREE.MathUtils.degToRad(shot.az), el = THREE.MathUtils.degToRad(shot.el)
    controls.target.set(...shot.target)
    camera.position.set(controls.target.x + RADIUS * Math.cos(el) * Math.sin(az), controls.target.y + RADIUS * Math.sin(el), controls.target.z + RADIUS * Math.cos(el) * Math.cos(az))
    camera.zoom = shot.zoom; frameAboveCard(); camera.updateProjectionMatrix(); camera.lookAt(controls.target)
  }
  const flyTo = (shot:Shot, animate:boolean) => {
    current = { ...shot }
    if (!animate) { flight = null; inset = insetTarget = rig.insetFraction(); applyShot(shot); return }
    const from = !userCamera && applied ? applied : readShot(), distance = Math.hypot(from.target[0] - shot.target[0], from.target[2] - shot.target[2])
    flight = { from, to:shot, t:0, duration:Math.min(2.6, 1.3 + distance / 40 + Math.abs(Math.log(from.zoom / shot.zoom)) * .6) }
  }
  const steer = (dt:number, playing:boolean, animate:boolean) => {
    if (userCamera || !current) return
    // The card changes height between beats (and when narration is toggled): keep the shot framed above it.
    insetTarget = rig.insetFraction()
    inset += (insetTarget - inset) * (animate ? Math.min(1, dt * 3) : 1)
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.duration)
      const k = smooth(flight.t), { from, to } = flight
      applyShot({ target:[0, 1, 2].map(i => THREE.MathUtils.lerp(from.target[i], to.target[i], k)) as [number, number, number], az:lerpAngle(from.az, to.az, k), el:THREE.MathUtils.lerp(from.el, to.el, k), zoom:Math.exp(THREE.MathUtils.lerp(Math.log(from.zoom), Math.log(to.zoom), k)) })
      if (flight.t >= 1) flight = null
    } else if (playing && animate) {
      // A slow drift and push-in keeps the shot alive between beats.
      current.az += (current.drift ?? 1) * dt; current.zoom *= 1 + .006 * dt
      applyShot(current)
    } else if (Math.abs(inset - insetTarget) > .002 || !animate) applyShot(current)
  }

  const riseGroup = (object:THREE.Object3D, p:number) => { object.visible = p > 0; object.scale.y = p >= 1 ? 1 : Math.max(.001, 1 - (1 - clamp01(p)) ** 3) }

  const frame = ({ story, model, sources, t, dt, step, time, animate }:StoryFrame) => {
    const { plan } = story
    const scene = plan.scenes[Math.min(story.index, plan.scenes.length - 1)]
    const sceneId:StorySceneId = story.compare ? 'community' : scene.id
    const order = SCENE_ORDER.indexOf(sceneId), after = (id:StorySceneId) => order > SCENE_ORDER.indexOf(id), is = (id:StorySceneId) => sceneId === id
    const beat = beatAt(scene, t)
    const atOf = (id:BeatId) => scene.beats.find(b => b.id === id)?.at ?? Infinity
    const endOf = (id:BeatId) => { const i = scene.beats.findIndex(b => b.id === id); return i < 0 ? -Infinity : scene.beats[i + 1]?.at ?? scene.duration + 1 }
    // Progress helpers: `ramp` grows over `len` seconds from `start` (a step in reduced motion); `during` holds for a beat.
    const ramp = (start:number, len = 1.5) => !animate ? (t >= start ? 1 : 0) : clamp01((t - start) / len)
    const from = (id:BeatId, delay = 0, len = 1.5) => ramp(atOf(id) + delay, len)
    const during = (id:BeatId, len = 1.2) => Math.min(from(id, 0, len), 1 - ramp(endOf(id) - .1, .6))
    const viable = plan.verdict === 'viable'
    const failsPower = plan.failing.includes('power'), failsDensity = plan.failing.includes('density'), failsSlope = plan.failing.includes('slope')
    const checks = Object.fromEntries(model.result.feasibility.checks.map(check => [check.id, check]))
    const spots = rig.dataCentre.podSpots, podsX = (spots[0].x + spots[Math.max(0, Math.min(spots.length, model.illustrative.modules) - 1)].x) / 2
    pins.get('modulesPin')?.object.position.setX(podsX)

    // Camera: fly to each beat's shot; a scene change hands the camera back to the story.
    const nextScene = `${story.index}:${story.restart}`
    if (nextScene !== sceneKey) { sceneKey = nextScene; userCamera = false; beatKey = '' }
    const nextBeat = `${nextScene}:${beat.id}:${story.compare}`
    if (nextBeat !== beatKey) {
      const shot = story.compare ? shotFor('wide', model, plan, podsX) : shotFor(beat.id, model, plan, podsX)
      const same = current && beatKey && JSON.stringify(current.target) === JSON.stringify(shot.target) && current.zoom === shot.zoom
      beatKey = nextBeat
      if (!same) flyTo(shot, animate)
    }
    steer(step, story.playing, animate)

    // ── Construction progress (viable sites only; a blocked site is never built). ───────────────────────
    const built = viable && after('build') ? 1 : 0
    const inBuild = viable && is('build')
    const b = inBuild ? {
      pad:from('prepare', .3, 2), hall:from('prepare', 1.8, 2.6), modules:from('modules', .2, 3), storage:from('storage', .1, 1.8),
      electrical:from('power', 0, 1), line:from('power', .1, 1.6), supply:from('power', 1.2, 1.8), fibre:from('fibre', 0, 1), fibreFlow:from('fibre', .6, 1.8), cooling:from('cooling', 0, 1.6)
    } : { pad:built, hall:built, modules:built, storage:built, electrical:built, line:built, supply:built, fibre:built, fibreFlow:built, cooling:built }
    const podsLit = viable ? (is('operate') ? from('racks', 0, 2.4) : after('operate') ? 1 : 0) : 0
    rig.battery.setBuild(b.storage)
    rig.fibre.setBuild(b.fibre)
    riseGroup(rig.lines.supply, b.line); riseGroup(rig.lines.battery, b.storage)
    const powered = viable && (after('build') || (inBuild && b.supply > 0))
    rig.dataCentre.update(dt, time, { modules:model.illustrative.modules, load:model.itLoadKw, supply:powered ? model.illustrative.supply : 0, shortfall:false, animate, lit:podsLit,
      build:{ pad:b.pad, hall:b.hall, modules:b.modules, electrical:b.electrical, cooling:b.cooling } })
    const modulePlacing = inBuild ? b.modules * model.illustrative.modules : -1
    const activePod = rig.dataCentre.podSpots[Math.max(0, Math.min(model.illustrative.modules - 1, Math.floor(modulePlacing)))]
    const podDrop = activePod ? activePod.y + 3.2 + (1 - clamp01(modulePlacing - Math.floor(modulePlacing))) ** 2 * 7.5 : 0
    crane.update(inBuild ? Math.min(ramp(.2, 1.2), 1 - ramp(scene.duration - .8, .6)) : 0, activePod ?? null, modulePlacing >= model.illustrative.modules ? activePod.y + 9 : podDrop)
    stakes.rise(inBuild ? Math.min(from('prepare', 0, .8), 1 - from('modules', 1, .8)) : 0)
    barrier.rise(!viable && (after('analysis') || (is('analysis') && t >= atOf('verdict'))) ? (is('analysis') ? from('verdict', .6, 1) : 1) : 0)

    // ── Energy flows (bead density from the model, gated per scene). ─────────────────────────────────────
    const gen = model.illustrative.generation, sunUp = daylight(model.hour)
    const genLevel:Record<SourceKind, number> = { hydro:model.source === 'hydro' ? gen : .55, solar:model.source === 'solar' ? gen : .55 * sunUp, geothermal:gen }
    const genGate = is('energy') ? from('source', 0, 2) : 1
    for (const kind of ['hydro', 'solar', 'geothermal'] as SourceKind[]) rig.flows.generation[kind].set(genLevel[kind] * genGate * (kind === 'geothermal' && model.source !== 'geothermal' ? 0 : 1))
    const communityGate = is('energy') ? from('served', 0, 2) : 1
    rig.flows.community.forEach(f => f.set(model.illustrative.community * communityGate))
    const potentialGate = is('community') ? 0 : is('energy') ? from('split', 2.5, 2) : 1
    rig.flows.potential.set(model.illustrative.potential * potentialGate)
    rig.flows.supply.set(powered ? model.illustrative.supply : 0); rig.flows.supply.reveal(inBuild ? b.supply : 1)
    rig.flows.battery.set(viable && after('build') && model.illustrative.battery !== 'idle' ? .6 : 0, model.illustrative.battery === 'charging' ? 1 : -1)
    const fibreProposed = is('analysis') ? Math.min(from('connectivity', .4, 2), 1 - ramp(endOf('connectivity'), .6)) : 0
    rig.flows.fibre.set(viable && (after('build') || (inBuild && b.fibreFlow > 0)) ? .6 : fibreProposed * .45)
    rig.flows.fibre.reveal(inBuild ? b.fibreFlow : is('analysis') ? fibreProposed : 1)
    const showExtension = viable && is('benefits') ? from('infrastructure', .4, 3) * (1 - ramp(endOf('infrastructure'), .6)) : 0
    extension[0].set(showExtension ? .55 : 0); extension[0].reveal(showExtension)
    extension[1].set(showExtension > .5 ? .55 : 0); extension[1].reveal(clamp01(showExtension * 2 - 1))
    for (const kind of ['hydro', 'solar', 'geothermal'] as SourceKind[]) revenue[kind].set(viable && is('benefits') && kind === model.source ? during('revenue', 1.5) * .8 : 0)

    // ── Analysis overlays (figures from the model; display arithmetic only). ─────────────────────────────
    const columnShow:ColumnShow = is('energy') ? { frame:from('split', 0, 1), community:from('split', .4, 1.4), held:from('split', 1.2, 1), surplus:from('split', 1.8, 1.4), it:0, focus:beat.id === 'surplus' ? 'surplus' : undefined }
      : is('analysis') ? { frame:Math.min(1, 1 - ramp(endOf('power-gate'), .6)), community:1, held:1, surplus:1, it:from('power-gate', .6, 1.8) }
      : (!viable && failsPower && ((is('build') && t >= atOf('why') && t < endOf('why')) || is('operate'))) ? { frame:1, community:1, held:1, surplus:1, it:1 }
      : { frame:0, community:0, held:0, surplus:0, it:0 }
    if (is('energy') && t < atOf('split')) columnShow.frame = 0
    columnShow.zoom = camera.zoom
    overlays.column.set({ capacityKw:model.capacityKw, communityKw:model.communityKw, heldKw:model.notCountedKw, surplusKw:model.surplusKw, itKw:model.itLoadKw, remainingKw:model.remainingKw,
      text:{ capacity:formatKw(model.capacityKw), community:formatKw(model.communityKw), held:formatKw(model.notCountedKw), surplus:formatKw(model.surplusKw), it:formatKw(model.itLoadKw), over:formatKw(Math.max(0, -model.remainingKw)) } }, columnShow)
    const whyActive = !viable && is('build') && t >= atOf('why') && t < endOf('why')
    const densityShow = is('analysis') ? during('density', 2.6) : whyActive && failsDensity ? 1 : 0
    overlays.density.set(densityShow, checks.density.measured / Math.max(1, checks.density.limit), checks.density.passes, `${checks.density.measured.toLocaleString('en-GB')} vs cap ${checks.density.limit.toLocaleString('en-GB')} people/km²`, time)
    const slopeShow = is('analysis') ? during('slope', 2.2) : whyActive && failsSlope ? 1 : 0
    overlays.slope.set(slopeShow, checks.slope.measured, checks.slope.limit, checks.slope.passes, { measured:`${checks.slope.measured}° (dataset)`, limit:`${checks.slope.limit}° (engine)` })
    rig.terrain.setSlopeOverlay(slopeShow * .8, checks.slope.limit)
    overlays.hours.set(is('analysis') ? during('compute', 2) : 0, model.coveredHours, model.hour, `${model.coveredHours.length} h at ${formatKw(model.itLoadKw)}`)
    const blueprint = is('analysis') ? from('compute', .2, 1.2) : !viable && (is('build') || is('operate') || after('operate')) ? 1 : inBuild ? 1 - ramp(atOf('cooling'), 2) : 0
    overlays.blueprint.set(blueprint, viable, model.illustrative.modules)
    const verdictShow = is('analysis') ? from('verdict', 0, 1.2) : !viable && is('build') && !whyActive ? 1 : !viable && is('operate') && !failsPower ? 1 : 0
    const failList = model.result.feasibility.checks.filter(check => !check.passes).map(check => check.label.toLowerCase()).join(' & ')
    overlays.verdict.set(verdictShow, viable, viable ? '✓ Passes all hard gates' : '✕ Not suitable at this load', viable ? `Rank #${model.rank} of ${model.siteCount} · ${model.result.score}/100 (engine)` : `Fails the ${failList} gate${plan.failing.length === 1 ? '' : 's'} (engine)`, time, animate)

    // ── Cast, vehicles and props (all illustrative). ──────────────────────────────────────────────────────
    const benefits = viable && is('benefits'), finale = viable && is('picture') && !story.compare
    const weights:Partial<Record<CastGroup, number>> = {
      residents:1,
      builders:inBuild ? from('prepare', .6, 1) : 0,
      technicians:!viable ? 0 : is('operate') ? from('cooling-on', 0, 1) : (benefits || finale) ? 1 : 0,
      operators:!viable ? 0 : is('operate') ? from('power-in', 1, 1) : (benefits || finale) ? 1 : 0,
      kiosk:benefits ? from('business', .8, 1) : finale ? 1 : 0,
      trainees:benefits ? from('skills', .6, 1) : finale ? 1 : 0,
      apprentices:benefits ? from('skills', 1, 1) : finale ? 1 : 0,
      busy:benefits ? from('activity', 0, 1.2) : finale ? 1 : 0
    }
    crowd.update(time, weights, animate)
    vehicles.matatu.update(time, 1, animate)
    vehicles.bodaNorth.update(time, 1, animate); vehicles.bodaEast.update(time, 1, animate)
    vehicles.truck.update(time, inBuild || (benefits && t >= atOf('business') && t < endOf('business') + 2) ? 1 : 0, animate)
    vehicles.roller.update(time, inBuild ? Math.min(from('prepare', .4, .6), 1 - from('modules', .5, .5)) : 0, animate)
    kiosk.rise(benefits ? from('business', 0, 1.2) : finale ? 1 : 0)
    tent.rise(benefits ? from('skills', 0, 1.2) : finale ? 1 : 0)
    pulses.fibreEnd.update(time, is('analysis') ? during('connectivity') : 0, animate)
    pulses.pop.update(time, is('analysis') ? during('connectivity') : inBuild ? during('fibre') : 0, animate)
    pulses.junction.update(time, is('analysis') ? during('connectivity') : is('energy') ? during('surplus') : 0, animate)
    pulses.hub.update(time, benefits ? during('infrastructure') : 0, animate)
    pulses.school.update(time, benefits ? during('infrastructure') * from('infrastructure', 2, 1) : 0, animate)
    pulses.clinic.update(time, benefits ? during('infrastructure') * from('infrastructure', 2.6, 1) : 0, animate)
    for (const [kind, p] of Object.entries(pulses.source)) p.update(time, benefits && kind === model.source ? during('revenue') : 0, animate)

    // ── Labels: borrowed explore labels plus story pins, per beat. ────────────────────────────────────────
    const showExplore = new Set<string>()
    const want:[string, string, string, LabelTone][] = []
    const id = beat.id
    if (is('community')) {
      if (id === 'people') want.push(['homes', 'Homes', 'Illustrative', 'story'], ['shops', 'Shops & kiosks', 'Illustrative', 'story'], ['school', 'Primary school', 'Illustrative', 'story'], ['clinic', 'Health centre', 'Illustrative', 'story'], ['market', 'Market', 'Illustrative', 'story'])
      if (id === 'existing') { showExplore.add(model.source); showExplore.add('community') }
    }
    if (is('energy')) {
      showExplore.add(model.source)
      // The column carries the split from 'split' on, so the settlement and substation labels step aside.
      if (id === 'served') { showExplore.add('community'); showExplore.add('substation') }
      if (id === 'surplus') want.push(['junction', 'Possible connection point', 'Potential surplus waits here', 'potential'])
    }
    if (is('analysis')) {
      if (id === 'connectivity') want.push(['fibreEnd', 'Nearest fibre network', `${model.fibreKm} km away (dataset) · not to scale`, 'dataset'], ['junction', 'Grid connection point', 'Illustrative location', 'illustrative'])
      if (id === 'compute') want.push(['pad', 'Proposed site', `${model.illustrative.modules} modules · ${formatKw(model.itLoadKw)} IT · illustrative`, viable ? 'story' : 'warn'])
    }
    if (inBuild) {
      const tag = 'Proposed · illustrative'
      if (id === 'prepare') want.push(['pad', 'Site preparation', tag, 'illustrative'], ['crewPin', 'Local construction crew', 'Illustrative', 'potential'])
      if (id === 'modules') want.push(['modulesPin', 'Compute modules', `${model.illustrative.modules} · ${tag}`, 'illustrative'])
      if (id === 'storage') want.push(['batteryPin', 'Battery storage', 'No storage data · illustrative', 'illustrative'])
      if (id === 'power') want.push(['supplyPin', 'Power connection', 'Potential surplus only', 'illustrative'], ['junction', 'Connection point', tag, 'illustrative'])
      if (id === 'fibre') want.push(['fibrePin', 'Fibre-optic link', `${model.fibreKm} km to network (dataset)`, 'dataset'])
      if (id === 'cooling') want.push(['coolingPin', 'Cooling plant', tag, 'illustrative'])
      if (id === 'prepare' || id === 'modules') want.push(['truckPin', 'Contractor delivery', 'Illustrative', 'potential'])
    }
    if (!viable && is('build') && id === 'change') want.push(['pad', 'On hold', 'Blueprint only · nothing built', 'warn'])
    if (viable && is('operate')) {
      if (id === 'power-in') want.push(['powerIn', 'Power in', `${formatKw(model.itLoadKw)} IT · ${formatKw(model.facilityKw)} facility`, 'dataset'])
      if (id === 'racks') want.push(['modulesPin', 'Servers active', `${model.illustrative.modules} module${model.illustrative.modules === 1 ? '' : 's'} · follows compute demand`, 'story'])
      if (id === 'cooling-on') want.push(['coolingPin', 'Cooling running', 'Fan speed follows load · illustrative', 'illustrative'])
      if (id === 'data') want.push(['fibrePin', 'AI requests and answers', 'Fibre traffic · illustrative', 'illustrative'])
    }
    if (!viable && is('operate')) {
      showExplore.add('community')
      if (id === 'no-power') want.push(['pad', 'No facility', failsPower ? `Shortfall ${formatKw(-model.remainingKw)}` : 'Fails the screen', 'warn'])
    }
    if (benefits) {
      if (id === 'jobs') want.push(['techPin', 'Technicians', 'Potential local jobs', 'potential'], ['opsPin', 'Operations staff', 'Potential local jobs', 'potential'])
      if (id === 'business') want.push(['kioskPin', 'Local food vendor', 'Potential · illustrative', 'potential'], ['matatuPin', 'Local transport operator', 'Potential · illustrative', 'potential'], ['truckPin', 'Local contractor', 'Potential · illustrative', 'potential'])
      if (id === 'skills') want.push(['tentPin', 'Training session', 'Needs a training partner', 'potential'], ['apprenticePin', 'Apprentice technician', 'Battery maintenance · illustrative', 'potential'])
      if (id === 'infrastructure') want.push(['schoolLink', 'Possible fibre to the school', 'Only with an agreement', 'potential'], ['clinicLink', 'Possible fibre to the clinic', 'Only with an agreement', 'potential'], ['hubPin', 'Possible grid upgrade', 'Not committed', 'potential'])
      if (id === 'revenue') want.push(['revenuePin', 'Possible energy payments', 'To the renewable project · not contracted', 'potential'], [`sourcePin-${model.source}`, 'Renewable project', 'Could gain a paying customer', 'potential'])
      if (id === 'activity') want.push(['busyPin', 'More local trade', 'Potential · not modelled', 'potential'])
    }
    if (is('picture')) {
      showExplore.add(model.source); showExplore.add('community')
      if (viable && !story.compare) showExplore.add('dataCentre')
    }
    if (is('benefits') && !viable) showExplore.add('community')
    for (const [key, l] of Object.entries(exploreLabels)) l.object.visible = showExplore.has(key)
    const wanted = new Map(want.map(entry => [entry[0], entry]))
    for (const [key, l] of pins) { const entry = wanted.get(key); l.object.visible = Boolean(entry); if (entry) l.setText(entry[1], entry[2], entry[3]) }

    // Story groups visibility (explore-mode layer switches don't apply during the walkthrough).
    rig.community.group.visible = true; rig.battery.group.visible = true; rig.dataCentre.group.visible = true
    rig.generation.solar.group.visible = sources.solar; rig.generation.hydro.group.visible = sources.hydro
    rig.generation.geothermal.group.visible = model.source === 'geothermal' && sources.geothermal
    group.visible = true
  }

  const clear = () => {
    group.visible = false
    for (const l of pins.values()) l.object.visible = false
    for (const l of Object.values(exploreLabels)) l.object.visible = true
    rig.battery.setBuild(1); rig.fibre.setBuild(1)
    riseGroup(rig.lines.supply, 1); riseGroup(rig.lines.battery, 1)
    rig.flows.supply.reveal(1); rig.flows.fibre.reveal(1)
    for (const f of flows) { f.set(0); f.reveal(1) }
    rig.terrain.setSlopeOverlay(0, 1)
    crowd.update(0, {}, false)
    flight = null; current = null; applied = null; beatKey = ''; sceneKey = ''; userCamera = false; inset = insetTarget = 0
    camera.clearViewOffset()
  }
  clear()

  return {
    group, flows, frame, clear,
    releaseCamera:() => { userCamera = true; flight = null; applied = null },
    resumeCamera:() => { userCamera = false; beatKey = '' }
  }
}
