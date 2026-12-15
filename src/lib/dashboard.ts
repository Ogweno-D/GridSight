import type { Mode, ScoreFactor, SiteResult, Weights } from '../types/site'

/** Dashboard vocabulary and control limits shared by the dashboard and the assistant. */
export const MODE_LABELS:Record<Mode,string> = { surplus:'Surplus Energy Sites', investment:'New Investment Sites' }
export const MODE_LENS_LABELS:Record<Mode,string> = { surplus:'existing energy', investment:'future investment' }
export const FACTOR_LABELS:Record<ScoreFactor,string> = { renewable:'Renewable surplus & clean mix', neglect:'Energy need & rationing', jobs:'Jobs & community co-benefits', infrastructure:'Fibre & grid infrastructure', topography:'Terrain, cooling & density' }

export interface RangeControl { min:number; max:number; step:number }
export const TARGET_LOAD_CONTROL:RangeControl = { min:100, max:5000, step:100 }
export const DENSITY_CAP_CONTROL:RangeControl = { min:500, max:6000, step:100 }
export const WEIGHT_CONTROL:RangeControl = { min:0, max:100, step:1 }

export interface DashboardSettings { mode:Mode; targetLoadKw:number; maxPopDensity:number; weights:Weights }
export const DEFAULT_SETTINGS:DashboardSettings = { mode:'surplus', targetLoadKw:300, maxPopDensity:3500, weights:{ renewable:25, neglect:30, jobs:15, infrastructure:15, topography:15 } }
export const DEFAULT_SELECTED_SITE = 'gitugu'

/** Map marker colours: failing sites are red; passing sites are green above 70, otherwise amber ("Trade-offs"). */
export type MarkerStatus = 'pass' | 'tradeoff' | 'fail'
export const MARKER_GREEN_ABOVE = 70
export const MARKER_STYLES:Record<MarkerStatus,{ colour:string; colourName:string; label:string }> = { pass:{ colour:'#21c58b', colourName:'green', label:'Passes screen' }, tradeoff:{ colour:'#e2a94f', colourName:'amber', label:'Trade-offs' }, fail:{ colour:'#e15f57', colourName:'red', label:'Fails gate' } }
export const markerStatus = (result:Pick<SiteResult,'feasible'|'score'>):MarkerStatus => !result.feasible ? 'fail' : result.score > MARKER_GREEN_ABOVE ? 'pass' : 'tradeoff'

/** Clamps a value to a range control and rounds it to the nearest step the slider can show. */
export const snapToControl = (value:number, control:RangeControl) => Math.min(control.max, Math.max(control.min, control.min + Math.round((value - control.min) / control.step) * control.step))
/** Every value a range control can take, ascending. */
export const controlSteps = (control:RangeControl) => Array.from({ length: Math.floor((control.max - control.min) / control.step) + 1 }, (_, i) => control.min + i * control.step)
