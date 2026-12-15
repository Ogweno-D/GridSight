import { DENSITY_CAP_CONTROL, FACTOR_LABELS, MODE_LABELS, TARGET_LOAD_CONTROL, WEIGHT_CONTROL, snapToControl, type DashboardSettings } from '../lib/dashboard'
import { PUE, SCORE_FACTORS, facilityDemand } from '../lib/scoring'
import { kw, listNames, ordinal, people, scoreOutOf100 } from './format'
import { compareRankings, failingChecks, facilityDemandKw, findResult, rankOf, shortName, simulate } from './knowledge'
import type { ChatReply, DashboardAction, DashboardSnapshot, NavigationTarget } from './types'

export const NAVIGATION_LABELS:Record<NavigationTarget, string> = {
  controls:'Site analysis controls', weights:'scoring weights', candidates:'candidate list', map:'Kenya opportunity map', details:'selected-site details'
}

export const snapLoad = (kwValue:number) => snapToControl(kwValue, TARGET_LOAD_CONTROL)
export const snapDensity = (value:number) => snapToControl(value, DENSITY_CAP_CONTROL)
export const snapWeight = (value:number) => snapToControl(value, WEIGHT_CONTROL)

/** Settings an action would produce, or undefined for actions that do not change settings. */
export function settingsAfter(action:DashboardAction, settings:DashboardSettings):DashboardSettings | undefined {
  switch (action.type) {
    case 'setMode': return { ...settings, mode:action.mode }
    case 'setTargetLoad': return { ...settings, targetLoadKw:action.kw }
    case 'setMaxPopDensity': return { ...settings, maxPopDensity:action.value }
    case 'setWeights': return { ...settings, weights:action.weights }
    case 'applySettings': return { ...settings, ...action.settings }
    default: return undefined
  }
}

const statusText = (snapshot:DashboardSnapshot, siteId:string) => {
  const result = findResult(snapshot, siteId)
  if (!result) return ''
  const failing = failingChecks(result)
  return `${ordinal(rankOf(snapshot, siteId))} of ${snapshot.ranked.length}, ${scoreOutOf100(result.score)}, ${failing.length ? `fails ${listNames(failing.map(check => check.label.toLowerCase()))}` : 'passes all hard gates'}`
}

/** Plain-language summary of how the engine's ranking changes between two snapshots. */
export function outcomeLines(before:DashboardSnapshot, after:DashboardSnapshot, omitSiteId?:string):string[] {
  const change = compareRankings(before, after)
  const lines:string[] = []
  if (change.nowPassing.length) lines.push(`Now passing: ${listNames(change.nowPassing.map(result => result.site.name))}.`)
  if (change.nowFailing.length) lines.push(`Now failing: ${listNames(change.nowFailing.map(result => result.site.name))}.`)
  lines.push(change.nowPassing.length || change.nowFailing.length
    ? `${change.passing.length} of ${after.ranked.length} sites pass all hard gates.`
    : `No site changes pass/fail status (${change.passing.length} of ${after.ranked.length} pass).`)
  if (change.topAfter && change.topBefore && change.topAfter.site.id !== change.topBefore.site.id) lines.push(`New top site: ${change.topAfter.site.name} (${scoreOutOf100(change.topAfter.score)}), replacing ${change.topBefore.site.name}.`)
  else if (change.topAfter) lines.push(`Top site is still ${change.topAfter.site.name} (${scoreOutOf100(change.topAfter.score)}).`)
  if (after.selectedSiteId !== change.topAfter?.site.id && after.selectedSiteId !== omitSiteId) {
    const selected = findResult(after, after.selectedSiteId)
    if (selected) lines.push(`Selected site ${shortName(selected.site)}: ${statusText(after, selected.site.id)}.`)
  }
  return lines
}

function describeSettingChanges(before:DashboardSettings, after:DashboardSettings):string[] {
  const lines:string[] = []
  if (before.mode !== after.mode) lines.push(`Lens: ${MODE_LABELS[before.mode]} → ${MODE_LABELS[after.mode]}`)
  if (before.targetLoadKw !== after.targetLoadKw) lines.push(`Target IT load: ${kw(before.targetLoadKw)} → ${kw(after.targetLoadKw)} (facility demand ${kw(facilityDemand(after.targetLoadKw))} at PUE ${PUE})`)
  if (before.maxPopDensity !== after.maxPopDensity) lines.push(`Density cap: ${people(before.maxPopDensity)} → ${people(after.maxPopDensity)}`)
  for (const factor of SCORE_FACTORS) if (before.weights[factor] !== after.weights[factor]) lines.push(`${FACTOR_LABELS[factor]} weight: ${before.weights[factor]}% → ${after.weights[factor]}%`)
  return lines
}

/**
 * Plans a dashboard change: what will be applied, what it means (from the engine), and how to undo it.
 * Used both for typed commands and for action buttons, so both paths explain changes identically.
 */
export function planAction(action:DashboardAction, snapshot:DashboardSnapshot):{ reply:ChatReply; undo?:DashboardAction } {
  if (action.type === 'reveal') return { reply:{ blocks:[{ kind:'text', text:`Showing the ${NAVIGATION_LABELS[action.target]}.` }], apply:[action] } }
  if (action.type === 'selectSite') {
    const result = findResult(snapshot, action.siteId)
    if (!result) return { reply:{ blocks:[{ kind:'text', text:'That site is not in the current dashboard data.' }] } }
    const details:DashboardAction = { type:'reveal', target:'details' }
    if (snapshot.selectedSiteId === action.siteId) return { reply:{ blocks:[{ kind:'text', text:`${result.site.name} is already selected (${statusText(snapshot, action.siteId)}).` }], actions:[{ label:'Open site details', action:details }], basis:snapshot.settings } }
    const undo:DashboardAction = { type:'selectSite', siteId:snapshot.selectedSiteId, reason:'undo' }
    const failing = failingChecks(result)
    return {
      undo,
      reply:{
        blocks:[{ kind:'text', text:`Selected ${result.site.name} on the map and in the site details. It is ${statusText(snapshot, action.siteId)}.` }],
        apply:[action],
        actions:[{ label:'Open site details', action:details }, { label:'Undo', action:undo }],
        suggestions:[`Explain ${shortName(result.site)} in plain language`, failing.length ? `How could ${shortName(result.site)} pass?` : `What is the energy surplus at ${shortName(result.site)}?`],
        basis:snapshot.settings
      }
    }
  }
  const nextSettings = settingsAfter(action, snapshot.settings)!
  const changes = describeSettingChanges(snapshot.settings, nextSettings)
  if (!changes.length) return { reply:{ blocks:[{ kind:'text', text:'The dashboard is already using those settings, so nothing changed.' }], basis:snapshot.settings } }
  const after = simulate(snapshot, nextSettings)
  const undo:DashboardAction = { type:'applySettings', settings:snapshot.settings, reason:'undo' }
  const reason = action.type === 'applySettings' ? action.reason : undefined
  return {
    undo,
    reply:{
      blocks:[
        { kind:'text', text: reason === 'undo' ? 'Undid the last change:' : reason === 'reset' ? 'Reset to the default settings:' : 'Updated the dashboard:' },
        { kind:'bullets', items:changes },
        { kind:'text', text:'What changes in the ranking:' },
        { kind:'bullets', items:outcomeLines(snapshot, after) }
      ],
      apply:[action],
      actions:[{ label:'Undo', action:undo }],
      suggestions:[`Which sites pass?`, `Explain ${shortName(findResult(after, after.selectedSiteId)?.site ?? after.ranked[0].site)} in plain language`],
      basis:nextSettings
    }
  }
}

/** Facility demand phrase used across replies. */
export const facilityPhrase = (snapshot:DashboardSnapshot) => `${kw(facilityDemandKw(snapshot))} facility demand (IT load × PUE ${PUE})`
