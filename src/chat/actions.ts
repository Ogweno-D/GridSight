import type { DashboardSettings } from '../lib/dashboard'
import type { Mode, Weights } from '../types/site'
import type { DashboardAction, NavigationTarget } from './types'

/** The dashboard's own state setters, passed in by the app. The assistant never owns dashboard state. */
export interface DashboardController {
  selectSite(siteId:string):void
  setMode(mode:Mode):void
  setTargetLoad(kw:number):void
  setMaxPopDensity(value:number):void
  setWeights(weights:Weights):void
}

export function applyDashboardAction(action:DashboardAction, controller:DashboardController) {
  switch (action.type) {
    case 'selectSite': controller.selectSite(action.siteId); break
    case 'setMode': controller.setMode(action.mode); break
    case 'setTargetLoad': controller.setTargetLoad(action.kw); break
    case 'setMaxPopDensity': controller.setMaxPopDensity(action.value); break
    case 'setWeights': controller.setWeights(action.weights); break
    case 'applySettings': applySettings(action.settings, controller); break
    case 'reveal': revealSection(action.target); break
  }
}

function applySettings(settings:Partial<DashboardSettings>, controller:DashboardController) {
  if (settings.mode) controller.setMode(settings.mode)
  if (settings.targetLoadKw !== undefined) controller.setTargetLoad(settings.targetLoadKw)
  if (settings.maxPopDensity !== undefined) controller.setMaxPopDensity(settings.maxPopDensity)
  if (settings.weights) controller.setWeights({ ...settings.weights })
}

/** Element ids added to the existing dashboard markup; the focus target makes keyboard users land somewhere useful. */
const TARGETS:Record<NavigationTarget, { scroll:string; focus:string }> = {
  controls:{ scroll:'#site-controls', focus:'#site-controls input' },
  weights:{ scroll:'#scoring-weights', focus:'#site-controls .weight input' },
  candidates:{ scroll:'#candidate-sites', focus:'#candidate-sites .card.selected' },
  map:{ scroll:'#site-map', focus:'#site-map .leaflet-container' },
  details:{ scroll:'#site-details', focus:'#site-details h2' }
}

export function revealSection(target:NavigationTarget) {
  // Wait a frame so state changes from the same reply (e.g. selecting a site) have rendered.
  requestAnimationFrame(() => {
    const { scroll, focus } = TARGETS[target]
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.querySelector(scroll)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block:'start' })
    const focusable = document.querySelector<HTMLElement>(focus)
    if (!focusable) return
    if (!focusable.matches('input, button, [tabindex]')) focusable.setAttribute('tabindex', '-1')
    focusable.focus({ preventScroll:true })
  })
}
