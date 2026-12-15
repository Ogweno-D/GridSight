import type { DashboardSettings } from '../lib/dashboard'
import type { Mode, Site, SiteResult, Weights } from '../types/site'

/**
 * Read-only view of the dashboard at the moment a question is asked.
 * `ranked` is exactly what the dashboard renders (output of the deterministic engine).
 */
export interface DashboardSnapshot {
  settings:DashboardSettings
  sites:Site[]
  ranked:SiteResult[]
  selectedSiteId:string
  /** Runner-up as shown in the site drawer, so assistant text matches the drawer. */
  runnerUpSiteId?:string
}

export type NavigationTarget = 'controls' | 'weights' | 'candidates' | 'map' | 'details'

/** Changes the assistant may make to the dashboard. They all go through the dashboard's own state setters. */
export type DashboardAction =
  | { type:'selectSite'; siteId:string; reason?:'undo' }
  | { type:'setMode'; mode:Mode }
  | { type:'setTargetLoad'; kw:number }
  | { type:'setMaxPopDensity'; value:number }
  | { type:'setWeights'; weights:Weights }
  | { type:'applySettings'; settings:Partial<DashboardSettings>; reason?:'undo' | 'reset' }
  | { type:'reveal'; target:NavigationTarget }

export interface ActionButton { label:string; action:DashboardAction }

/** Structured reply content. Providers return blocks; the UI decides how to render them. */
export type ReplyBlock =
  | { kind:'heading'; text:string; sub?:string }
  | { kind:'text'; text:string }
  | { kind:'bullets'; items:string[] }
  | { kind:'checks'; items:{ label:string; passes:boolean; detail:string }[] }
  | { kind:'facts'; items:{ label:string; value:string }[] }
  | { kind:'table'; caption:string; columns:string[]; rows:{ label:string; values:string[] }[] }
  | { kind:'note'; text:string }

export interface ChatReply {
  blocks:ReplyBlock[]
  /** Optional buttons the user can press (for example "Select Ruiru"). */
  actions?:ActionButton[]
  /** Applied immediately; only for explicit commands such as "set the load to 600 kW". */
  apply?:DashboardAction[]
  /** Follow-up questions offered as chips. */
  suggestions?:string[]
  /** Settings the answer was computed with; shown as a "Based on" line so stale answers are obvious. */
  basis?:DashboardSettings
}

export interface ChatTurn { role:'user' | 'assistant'; text:string }
export interface ChatRequest { message:string; history:ChatTurn[]; snapshot:DashboardSnapshot }

/**
 * Anything that can answer a question about the dashboard.
 * The bundled provider is fully local and deterministic. A future language-model provider should
 * call its own backend (never hold API keys in the browser) and ground every figure in the
 * tool functions exported from `knowledge.ts`.
 */
export interface ChatProvider {
  readonly id:string
  readonly label:string
  respond(request:ChatRequest):Promise<ChatReply>
  /** Optional opening message for an empty conversation. */
  welcome?(snapshot:DashboardSnapshot):ChatReply
  /** Optional: explain an action-button press. The UI falls back to `planAction` from `commands.ts`. */
  planAction?(action:DashboardAction, snapshot:DashboardSnapshot):{ reply:ChatReply; undo?:DashboardAction }
}
