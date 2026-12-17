// Builds and runs the 3D diorama. The scene never computes energy figures itself: it renders a SimulationModel
// (dataset + engine values) and maps them to visibility, label text and illustrative animation intensities.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import type { LayerToggles, SimulationModel, SourceToggles } from '../model'
import { formatKw } from '../model'
import { FLOW_COLOURS, daylight } from '../palette'
import { createCommunity } from './communityBuildings'
import { EnergyFlow } from './energyFlow'
import { createBatteryStorage, createDataCentre, createFibreLink } from './facilities'
import { createGeothermalPlant, createHydroPlant, createSolarFarm } from './generation'
import { createJunction, createSubstation, overheadLine } from './gridInfrastructure'
import { Kit, disposeTree, mergeStatic } from './kit'
import { LINES } from './layout'
import { createTerrain } from './terrain'
import { createVegetation } from './vegetation'
import type { HotspotId } from '../impact/benefits'
import { createImpactLayer } from '../impact/impactLayer'
import { createStoryDirector, type StoryState } from './storyDirector'

export interface SceneState {
  model:SimulationModel; sources:SourceToggles; layers:LayerToggles; reducedMotion:boolean; impact?:{ visible:boolean; active:HotspotId | null }
  /** "See GridSight in Action" walkthrough; null or absent in explore mode. */
  story?:StoryState | null
}
export interface SceneOptions {
  onContextLost?:() => void; onHotspot?:(id:HotspotId) => void
  /** Walkthrough clock: the current scene index and seconds into it (called every frame while the story runs). */
  onStoryTick?:(index:number, t:number) => void
  /** Called once when a playing walkthrough scene reaches its end. */
  onStoryEnd?:(index:number) => void
}
/** Video export ("Download 3D Presentation"): render at a fixed output width, keep full quality, follow the wall clock. */
export interface RecordingOptions {
  /** Output width in device pixels; the pixel ratio is set so the canvas is this wide (the container fixes the aspect). */
  width:number
  /** Share of the frame height covered by the exported caption band; shots are framed above it. */
  inset:number
  /** Called after every rendered frame (scene and labels), while the drawing buffer is still valid. */
  onFrame():void
  /** Seconds into walkthrough scene `index` that the recording has reached; the story follows this instead of adding
   *  frame times, so no time is lost however slowly frames arrive. */
  storyTime(index:number):number
}
export interface RecordingSurface { canvas:HTMLCanvasElement; labels:HTMLElement; container:HTMLElement }
export interface EnergyScene {
  update(state:SceneState):void; zoomBy(factor:number):void; rotateBy(radians:number):void; resetView():void; focusOn(id:HotspotId, shift?:{ x:number; y:number }):void; dispose():void
  /** Starts (or with null, ends) recording mode for the video export. Explore mode and the walkthrough are unchanged without it. */
  setRecording(options:RecordingOptions | null):void
  /** The rendered canvas and label layer, for the exporter's compositor. */
  surface():RecordingSurface
}

const HOME = { target:new THREE.Vector3(0, .5, 2), offset:new THREE.Vector3(1, .98, 1.08).normalize().multiplyScalar(140), zoom:1 }
// Leaves room above and below the diorama for the site chip, camera toolbar and legend strip.
const VIEW = { halfWidth:56, halfHeight:41 }

export function createEnergyScene(container:HTMLElement, options:SceneOptions = {}):EnergyScene {
  const small = container.clientWidth < 700
  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, powerPreference:'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.domElement.className = 'sim-canvas'
  renderer.domElement.setAttribute('aria-hidden', 'true')
  container.appendChild(renderer.domElement)
  const labels = new CSS2DRenderer()
  labels.domElement.className = 'sim-labels'
  container.appendChild(labels.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600)
  camera.position.copy(HOME.target).add(HOME.offset)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(HOME.target)
  Object.assign(controls, { enableDamping:true, dampingFactor:.08, minZoom:.6, maxZoom:4.5, minPolarAngle:.2, maxPolarAngle:1.32, screenSpacePanning:true, zoomToCursor:true, keyPanSpeed:18 })
  controls.listenToKeyEvents(container)
  controls.addEventListener('change', () => { controls.target.x = THREE.MathUtils.clamp(controls.target.x, -38, 38); controls.target.z = THREE.MathUtils.clamp(controls.target.z, -30, 30); controls.target.y = THREE.MathUtils.clamp(controls.target.y, -2, 8) })

  const hemi = new THREE.HemisphereLight('#cfe6ff', '#5b4a33', 1)
  const sun = new THREE.DirectionalLight('#fff3dc', 2.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048)
  Object.assign(sun.shadow.camera, { left:-58, right:58, top:58, bottom:-58, near:1, far:260 })
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .05
  scene.add(hemi, sun, sun.target)

  // Content.
  const kit = new Kit()
  const terrain = createTerrain(kit)
  const community = createCommunity(kit)
  const vegetation = createVegetation(kit, community.footprints)
  const substation = createSubstation(kit)
  const solar = createSolarFarm(kit), hydro = createHydroPlant(kit), geothermal = createGeothermalPlant(kit)
  const battery = createBatteryStorage(kit), dataCentre = createDataCentre(kit), fibre = createFibreLink(kit)
  const grid = new THREE.Group(); grid.add(createJunction(kit))
  // Line holders and conductor paths are kept for the walkthrough (construction and revenue flows).
  const holders:Partial<Record<keyof typeof LINES, THREE.Group>> = {}, paths:Partial<Record<keyof typeof LINES, THREE.Vector3[]>> = {}
  const line = (parent:THREE.Group, route:keyof typeof LINES) => { const holder = new THREE.Group(); const path = overheadLine(holder, kit, LINES[route]); mergeStatic(holder); parent.add(holder); holders[route] = holder; paths[route] = path; return path }
  const flow = (parent:THREE.Group, path:THREE.Vector3[], colour:string, extra:Partial<ConstructorParameters<typeof EnergyFlow>[1]> = {}) => { const f = new EnergyFlow(path, { colour, ...extra }); parent.add(f.group); return f }
  const flows = {
    hydro:flow(hydro.group, line(hydro.group, 'hydro'), FLOW_COLOURS.generation),
    solar:flow(solar.group, line(solar.group, 'solar'), FLOW_COLOURS.generation),
    geothermal:flow(geothermal.group, line(geothermal.group, 'geothermal'), FLOW_COLOURS.generation),
    community:(['community', 'communityWest', 'communitySouth', 'communityEast'] as const).map(route => flow(community.group, line(community.group, route), FLOW_COLOURS.community)),
    potential:flow(grid, line(grid, 'potential'), FLOW_COLOURS.potential, { style:'dashed', bead:.15, tube:.12, baseOpacity:.3 }),
    supply:flow(grid, line(grid, 'supply'), FLOW_COLOURS.supply),
    battery:flow(battery.group, line(battery.group, 'battery'), FLOW_COLOURS.battery, { maxBeads:5, speed:3 }),
    fibre:flow(dataCentre.group, fibre.path, FLOW_COLOURS.fibre, { style:'dotted', bidirectional:true, speed:9, bead:.16, tube:.07, maxBeads:14 })
  }
  dataCentre.group.add(fibre.group)
  scene.add(terrain.group, vegetation.group, community.group, substation.group, grid, solar.group, hydro.group, geothermal.group, battery.group, dataCentre.group)
  const allFlows = [flows.hydro, flows.solar, flows.geothermal, ...flows.community, flows.potential, flows.supply, flows.battery, flows.fibre]

  // Video export (see setRecording below); null in normal use.
  let recording:RecordingOptions | null = null, pixelRatioBeforeRecording = 0

  // "See GridSight in Action": the walkthrough director drives these same objects while a story is running.
  const director = createStoryDirector({
    kit, camera, controls, terrain, community, substation, generation:{ solar, hydro, geothermal }, battery, dataCentre, fibre,
    flows:{ generation:{ hydro:flows.hydro, solar:flows.solar, geothermal:flows.geothermal }, community:flows.community, potential:flows.potential, supply:flows.supply, battery:flows.battery, fibre:flows.fibre },
    paths:{ generation:{ hydro:paths.hydro!, solar:paths.solar!, geothermal:paths.geothermal! }, potential:paths.potential!, supply:paths.supply! },
    lines:{ supply:holders.supply!, battery:holders.battery! },
    insetFraction:() => {
      if (recording) return recording.inset
      const card = container.parentElement?.querySelector<HTMLElement>('.sim-story'); return card ? Math.min(.6, (card.offsetHeight + 12) / Math.max(1, container.clientHeight)) : 0
    }
  })
  scene.add(director.group)
  allFlows.push(...director.flows)
  // Dragging, scrolling or pinching during the walkthrough hands the camera to the user until the next scene.
  controls.addEventListener('start', () => { if (state?.story) director.releaseCamera() })

  // Set whenever something visible changes; used by the on-demand rendering fallback (quality level 4).
  let dirty = true, lastDrawn = 0
  controls.addEventListener('change', () => { dirty = true })

  // Community Impact: pins, click-to-explain picking, highlight ring and illustrative people (see ../impact).
  const impact = createImpactLayer({ container, canvas:renderer.domElement, camera, scene, onSelect:id => options.onHotspot?.(id) })
  scene.add(impact.group)

  // Sizing.
  const resize = () => {
    const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight), aspect = width / height
    const halfWidth = Math.max(VIEW.halfWidth, VIEW.halfHeight * aspect), halfHeight = halfWidth / aspect
    Object.assign(camera, { left:-halfWidth, right:halfWidth, top:halfHeight, bottom:-halfHeight })
    camera.updateProjectionMatrix()
    // Recording: scale the drawing buffer to the export width (a small epsilon keeps three's floor() from losing a pixel).
    if (recording) renderer.setPixelRatio((recording.width + .25) / width)
    renderer.setSize(width, height, false); labels.setSize(width, height); impact.setSize(width, height)
    renderer.domElement.style.width = `${width}px`; renderer.domElement.style.height = `${height}px`
  }
  const observer = new ResizeObserver(() => { resize(); dirty = true }); observer.observe(container); resize()

  // Camera moves (buttons and reset) ease over ~0.6 s.
  let tween:{ fromPosition:THREE.Vector3; toPosition:THREE.Vector3; fromTarget:THREE.Vector3; toTarget:THREE.Vector3; fromZoom:number; toZoom:number; t:number } | null = null
  const moveTo = (position:THREE.Vector3, target:THREE.Vector3, zoom:number) => {
    tween = { fromPosition:camera.position.clone(), toPosition:position, fromTarget:controls.target.clone(), toTarget:target, fromZoom:camera.zoom, toZoom:THREE.MathUtils.clamp(zoom, controls.minZoom, controls.maxZoom), t:state?.reducedMotion ? 1 : 0 }
  }
  const onKey = (event:KeyboardEvent) => {
    if (event.key === '+' || event.key === '=') { zoomBy(1.25); event.preventDefault() }
    if (event.key === '-' || event.key === '_') { zoomBy(.8); event.preventDefault() }
  }
  container.addEventListener('keydown', onKey)
  const onContextLost = (event:Event) => { event.preventDefault(); options.onContextLost?.() }
  renderer.domElement.addEventListener('webglcontextlost', onContextLost)

  // State from React.
  let state:SceneState | null = null
  let displayHour = 12
  let storyKey = '', storyT = 0, storyEnded = false
  const update = (next:SceneState) => {
    const leavingStory = Boolean(state?.story) && !next.story
    if (!state?.story && next.story) tween = null
    state = next
    dirty = true
    if (leavingStory) director.clear()
    if (next.story) {
      const key = `${next.story.index}:${next.story.restart}`
      if (key !== storyKey) { storyKey = key; storyT = 0; storyEnded = false }
    } else storyKey = ''
    const { model, sources, layers } = next
    const short = model.site.name.split(' ')[0]
    solar.group.visible = sources.solar; hydro.group.visible = sources.hydro
    geothermal.group.visible = model.source === 'geothermal' && sources.geothermal
    battery.group.visible = layers.battery; community.group.visible = layers.community
    labels.domElement.style.display = layers.labels ? '' : 'none'
    impact.setState({ visible:(next.impact?.visible ?? false) && !next.story, active:next.impact?.active ?? null, source:model.source, community:layers.community, sources, onHold:!model.result.feasible })
    const arid = model.site.elevation_m < 1000
    terrain.setClimate(arid ? 'arid' : 'highland'); vegetation.highland.visible = !arid; vegetation.arid.visible = arid
    community.setDensity(model.site.population_density_km2)
    for (const [asset, kind, title] of [[solar, 'solar', 'Solar farm'], [hydro, 'hydro', 'Hydro plant'], [geothermal, 'geothermal', 'Geothermal plant']] as const) {
      if (model.source === kind) asset.label.setText(title, model.sourceOnline ? `${short}’s modelled profile · ${formatKw(model.capacityKw)}` : 'Switched off (scenario)', model.sourceOnline ? 'dataset' : 'warn')
      else asset.label.setText(title, `Illustrative · not in ${short}’s profile`, 'illustrative')
    }
    community.label.setText('Community demand', model.sourceOnline ? `${formatKw(model.communityKw)} · served first` : `${formatKw(model.communityKw)} · unserved in scenario`, model.sourceOnline ? 'dataset' : 'warn')
    dataCentre.label.setText('AI inference data centre', model.illustrative.shortfall ? `Shortfall ${formatKw(-model.remainingKw)}` : `${formatKw(model.itLoadKw)} requested`, model.illustrative.shortfall ? 'warn' : 'plain')
    battery.label.setText('Battery storage', `Illustrative · ${model.illustrative.battery}`, 'illustrative')
    fibre.label.setText('Fibre link', `${model.fibreKm} km to fibre (dataset) · route not to scale`, 'dataset')
    const sunUp = daylight(model.hour)
    flows.hydro.set(model.source === 'hydro' ? model.illustrative.generation : .55)
    flows.solar.set(model.source === 'solar' ? model.illustrative.generation : .55 * sunUp)
    flows.geothermal.set(model.illustrative.generation)
    flows.community.forEach(f => f.set(model.illustrative.community))
    flows.potential.set(model.illustrative.potential)
    flows.supply.set(model.illustrative.supply)
    flows.battery.set(model.illustrative.battery === 'idle' ? 0 : .6, model.illustrative.battery === 'charging' ? 1 : -1)
    flows.fibre.set(.6)
  }

  const applySun = (hour:number) => {
    const day = daylight(hour), theta = Math.PI * (hour - 6) / 12
    const direction = day > 0 ? new THREE.Vector3(Math.cos(theta) * .85, Math.max(.12, Math.sin(theta)), .45) : new THREE.Vector3(-.45, .85, .5)
    sun.position.copy(controls.target).add(direction.normalize().multiplyScalar(110)); sun.target.position.copy(controls.target)
    const warm = new THREE.Color('#ffb27a'), noon = new THREE.Color('#fff4de'), moon = new THREE.Color('#9fb6ff')
    sun.color.copy(day > 0 ? warm.lerp(noon, Math.min(1, Math.sin(Math.max(0, theta)) * 1.6)) : moon).lerp(moon, 1 - Math.min(1, day * 1.5))
    sun.intensity = .95 + 1.7 * day
    hemi.intensity = .95 + .4 * day
    hemi.color.set('#5a6f99').lerp(new THREE.Color('#d2e7ff'), day)
    community.setNight(1 - day)
  }

  // Graceful degradation: if frames stay slower than ~30 fps, step quality down (never back up, to avoid flicker).
  let quality = 0, sampleTime = 0, sampleFrames = 0, warmup = 1
  const degrade = () => {
    quality++
    if (quality === 1) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1))
      if (sun.shadow.mapSize.x > 1024) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(1024, 1024) }
    }
    if (quality === 2) sun.castShadow = false
    if (quality === 3) renderer.setPixelRatio(.75)
    // Level 4 (still under ~10 fps, e.g. software rendering): draw on demand so the page stays responsive.
    container.dataset.quality = String(quality)
    resize()
  }
  const sampleFrame = (interval:number) => {
    if (warmup > 0) { warmup -= interval; return }
    if (interval > 1) return // tab was hidden or the thread was paused; not a rendering cost
    sampleTime += interval; sampleFrames++
    if (sampleTime < 1.5) return
    const average = sampleTime / sampleFrames
    if ((quality < 3 && average > .034) || (quality === 3 && average > .1)) degrade()
    sampleTime = 0; sampleFrames = 0
  }
  container.dataset.quality = '0'

  let time = 0, frame = 0, last = performance.now()
  const render = (now = performance.now()) => {
    frame = requestAnimationFrame(render)
    if (quality >= 4 && !dirty && !tween && !state?.story && now - lastDrawn < 1000) return
    dirty = false; lastDrawn = now
    const interval = Math.max(0, now - last) / 1000
    const dt = Math.min(interval, .1); last = now
    // Recording keeps full quality: a slow frame mustn't drop resolution or shadows mid-video.
    if (!recording) sampleFrame(interval)
    const animate = !(state?.reducedMotion)
    if (animate) time += dt
    if (state) {
      let diff = state.model.hour - displayHour; if (diff > 12) diff -= 24; if (diff < -12) diff += 24
      displayHour = animate ? (displayHour + diff * Math.min(1, dt * 4) + 24) % 24 : state.model.hour
      applySun(displayHour)
      const model = state.model
      solar.update?.(dt, time, model.source === 'solar' ? model.illustrative.generation : daylight(displayHour))
      hydro.update?.(dt, time, model.source === 'hydro' ? model.illustrative.generation : .6)
      geothermal.update?.(dt, time, model.illustrative.generation)
      battery.update(dt, model.illustrative.battery, animate)
      if (state.story) {
        // Walkthrough: advance the scene clock (also in reduced motion, where the director shows each beat as a still).
        const story = state.story, scene = story.plan.scenes[Math.min(story.index, story.plan.scenes.length - 1)]
        // Story pacing follows real time even on slow devices (frame deltas are capped lower for animation). While
        // recording it follows the recording's clock exactly, so it never falls behind the recorded narration.
        const step = recording ? Math.max(0, recording.storyTime(story.index) - storyT) : Math.min(interval, .5)
        if (story.playing && !storyEnded) storyT = Math.min(scene.duration, storyT + step)
        director.frame({ story, model, sources:state.sources, t:storyT, dt, step, time, animate })
        options.onStoryTick?.(story.index, storyT)
        if (story.playing && !storyEnded && storyT >= scene.duration) { storyEnded = true; options.onStoryEnd?.(story.index) }
      } else dataCentre.update(dt, time, { modules:model.illustrative.modules, load:model.itLoadKw, supply:model.illustrative.supply, shortfall:model.illustrative.shortfall, animate })
      community.zone.opacity = .08 + .22 * model.illustrative.community
      impact.update(dt, time, animate)
    }
    terrain.update(time)
    for (const f of allFlows) f.update(dt, animate)
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / .6)
      const k = 1 - (1 - tween.t) ** 3
      camera.position.lerpVectors(tween.fromPosition, tween.toPosition, k)
      controls.target.lerpVectors(tween.fromTarget, tween.toTarget, k)
      camera.zoom = THREE.MathUtils.lerp(tween.fromZoom, tween.toZoom, k); camera.updateProjectionMatrix()
      if (tween.t >= 1) tween = null
    }
    controls.update()
    renderer.render(scene, camera); labels.render(scene, camera); impact.render(camera)
    recording?.onFrame()
  }
  render()

  const setRecording = (next:RecordingOptions | null) => {
    if (next && !recording) pixelRatioBeforeRecording = renderer.getPixelRatio()
    const wasRecording = Boolean(recording)
    recording = next
    if (!next && wasRecording && pixelRatioBeforeRecording) renderer.setPixelRatio(pixelRatioBeforeRecording)
    resize(); dirty = true
  }
  const surface = () => ({ canvas:renderer.domElement, labels:labels.domElement, container })

  const zoomBy = (factor:number) => { if (state?.story) director.releaseCamera(); moveTo(camera.position.clone(), controls.target.clone(), camera.zoom * factor) }
  const rotateBy = (radians:number) => {
    if (state?.story) director.releaseCamera()
    const offset = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), radians)
    moveTo(controls.target.clone().add(offset), controls.target.clone(), camera.zoom)
  }
  // During the walkthrough "reset camera" returns to the story's current shot; otherwise to the home view.
  const resetView = () => { if (state?.story) { tween = null; director.resumeCamera(); return } moveTo(HOME.target.clone().add(HOME.offset), HOME.target.clone(), HOME.zoom) }
  /** Glides to a Community Impact hotspot at the current viewing angle. `shift` (px) moves it left/up on screen, clear of the panel. */
  const focusOn = (id:HotspotId, shift = { x:0, y:0 }) => {
    const zoom = Math.max(camera.zoom, 1.9), worldPerPx = (camera.right - camera.left) / zoom / Math.max(1, container.clientWidth)
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
    const target = impact.anchor(id).addScaledVector(right, shift.x * worldPerPx).addScaledVector(up, -shift.y * worldPerPx)
    moveTo(target.clone().add(camera.position.clone().sub(controls.target)), target, zoom)
  }
  const dispose = () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    container.removeEventListener('keydown', onKey)
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
    controls.stopListenToKeyEvents(); controls.dispose()
    impact.dispose()
    disposeTree(scene)
    sun.shadow.map?.dispose()
    renderer.renderLists.dispose(); renderer.dispose(); renderer.forceContextLoss()
    renderer.domElement.remove(); labels.domElement.remove()
  }
  return { update, zoomBy, rotateBy, resetView, focusOn, dispose, setRecording, surface }
}
