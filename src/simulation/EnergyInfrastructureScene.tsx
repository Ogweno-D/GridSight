import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { MonitorX, RefreshCcw } from 'lucide-react'
import { createEnergyScene, type EnergyScene, type RecordingOptions, type RecordingSurface, type SceneState } from './scene/createEnergyScene'
import type { HotspotId } from './impact/benefits'

export interface SceneHandle {
  zoomBy(factor:number):void; rotateBy(radians:number):void; resetView():void; focusOn(id:HotspotId, shift?:{ x:number; y:number }):void
  /** Video export hooks (see createEnergyScene): recording mode and the rendered canvas/labels. */
  setRecording(options:RecordingOptions | null):void
  surface():RecordingSurface | null
}
interface Props { state:SceneState; description:string; onHotspot?(id:HotspotId):void; onStoryTick?(index:number, t:number):void; onStoryEnd?(index:number):void }

export function webglAvailable():boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')))
  } catch { return false }
}

/** Hosts the three.js scene: creates it on mount, feeds it state, and disposes every GPU resource on unmount. */
const EnergyInfrastructureScene = forwardRef<SceneHandle, Props>(function EnergyInfrastructureScene({ state, description, onHotspot, onStoryTick, onStoryEnd }, ref) {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<EnergyScene | null>(null)
  const [status, setStatus] = useState<'ready' | 'unsupported' | 'lost'>(() => webglAvailable() ? 'ready' : 'unsupported')
  const [attempt, setAttempt] = useState(0)
  // Read through a ref so a new callback identity never recreates the scene.
  const hotspotHandler = useRef(onHotspot)
  hotspotHandler.current = onHotspot
  const storyHandlers = useRef({ onStoryTick, onStoryEnd })
  storyHandlers.current = { onStoryTick, onStoryEnd }

  useEffect(() => {
    if (status !== 'ready' || !host.current) return
    try {
      scene.current = createEnergyScene(host.current, {
        onContextLost:() => setStatus('lost'), onHotspot:id => hotspotHandler.current?.(id),
        onStoryTick:(index, t) => storyHandlers.current.onStoryTick?.(index, t), onStoryEnd:index => storyHandlers.current.onStoryEnd?.(index)
      })
    } catch { setStatus('unsupported'); return }
    const created = scene.current
    return () => { created.dispose(); if (scene.current === created) scene.current = null }
  }, [status, attempt])

  useEffect(() => { scene.current?.update(state) }, [state, status, attempt])

  useImperativeHandle(ref, () => ({
    zoomBy:factor => scene.current?.zoomBy(factor),
    rotateBy:radians => scene.current?.rotateBy(radians),
    resetView:() => scene.current?.resetView(),
    focusOn:(id, shift) => scene.current?.focusOn(id, shift),
    setRecording:options => scene.current?.setRecording(options),
    surface:() => scene.current?.surface() ?? null
  }), [])

  if (status !== 'ready') return <div className="sim-scene sim-fallback" role="status">
    <MonitorX size={30} aria-hidden="true"/>
    {status === 'unsupported'
      ? <><b>3D view unavailable</b><p>This browser or device doesn’t support WebGL, so the scene can’t be drawn. The controls and live figures still work: they come from GridSight’s data and decision engine, not from the 3D view.</p></>
      : <><b>3D view paused</b><p>The graphics context was lost (often after a GPU reset or switching tabs on low memory). The live figures are unaffected.</p><button type="button" className="sim-button" onClick={() => { setStatus('ready'); setAttempt(value => value + 1) }}><RefreshCcw size={14} aria-hidden="true"/> Restart 3D view</button></>}
  </div>

  return <div className="sim-scene" ref={host} tabIndex={0} role="group" aria-roledescription="3D scene" aria-label="3D energy infrastructure scene. Drag to orbit, scroll or pinch to zoom, right-drag to pan. With focus here, arrow keys pan and plus or minus zoom." aria-describedby="sim-scene-description">
    <p id="sim-scene-description" className="sim-sr-only">{description}</p>
  </div>
})
export default EnergyInfrastructureScene
