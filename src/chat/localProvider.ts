import { DEFAULT_SETTINGS, type DashboardSettings } from '../lib/dashboard'
import type { SiteResult } from '../types/site'
import { planAction, snapDensity, snapLoad, snapWeight } from './commands'
import { parseMessage, type Command, type ParsedMessage, type Topic } from './intents'
import { findResult, selectedResult } from './knowledge'
import {
  analysisReply, compareReply, computeReply, confidenceReply, densityAllReply, densityReply, energyAllReply, energyReply, factorReply, fallbackReply,
  gatesAllReply, gatesReply, glossaryReply, helpReply, infrastructureAllReply, infrastructureReply, markerReply, measureReply, navigateReply,
  overviewReply, rankReasonReply, rankingReply, recommendReply, scheduleReply, scoreGeneralReply, scoreReply, settingsReply, terrainAllReply,
  terrainReply, thanksReply, unknownPlaceReply, unsupportedReply, whatIfReply
} from './replies'
import type { ChatProvider, ChatReply, ChatRequest, DashboardAction, DashboardSnapshot } from './types'

const SITE_TOPICS = new Set<Topic>(['overview', 'gates', 'factor', 'score', 'schedule', 'energy', 'compute', 'density', 'terrain', 'infrastructure', 'confidence', 'analysis', 'marker', 'rankReason'])

interface Memory { lastTopic?:Topic; lastSiteIds:string[]; undo?:DashboardAction }

/** Converts a parsed command into a dashboard action, snapped to what the sliders can show. */
function commandToAction(command:Command, snapshot:DashboardSnapshot, memory:Memory):DashboardAction | undefined {
  const { settings } = snapshot
  switch (command.kind) {
    case 'select': return { type:'selectSite', siteId:command.siteId }
    case 'mode': return { type:'setMode', mode:command.mode }
    case 'targetLoad': return { type:'setTargetLoad', kw: snapLoad(command.relative ? settings.targetLoadKw + command.value : command.value) }
    case 'densityCap': return { type:'setMaxPopDensity', value: snapDensity(command.relative ? settings.maxPopDensity + command.value : command.value) }
    case 'weight': return { type:'setWeights', weights:{ ...settings.weights, [command.factor]: snapWeight(command.value) } }
    case 'resetWeights': return { type:'applySettings', settings:{ weights:{ ...DEFAULT_SETTINGS.weights } }, reason:'reset' }
    case 'resetAll': return { type:'applySettings', settings:DEFAULT_SETTINGS, reason:'reset' }
    case 'reveal': return { type:'reveal', target:command.target }
    case 'undo': return memory.undo
  }
}

function snappingNote(command:Command, action:DashboardAction | undefined, snapshot:DashboardSnapshot):string | undefined {
  if (command.kind === 'targetLoad' && action?.type === 'setTargetLoad') {
    const requested = command.relative ? snapshot.settings.targetLoadKw + command.value : command.value
    if (requested !== action.kw) return `The compute-load slider runs from 100 to 5,000 kW in 100 kW steps, so I used ${action.kw.toLocaleString()} kW (you asked for ${requested.toLocaleString()} kW).`
  }
  if (command.kind === 'densityCap' && action?.type === 'setMaxPopDensity') {
    const requested = command.relative ? snapshot.settings.maxPopDensity + command.value : command.value
    if (requested !== action.value) return `The density-cap slider runs from 500 to 6,000 people/km² in steps of 100, so I used ${action.value.toLocaleString()} (you asked for ${requested.toLocaleString()}).`
  }
  if (command.kind === 'weight' && action?.type === 'setWeights' && action.weights[command.factor] !== command.value) return `Weights run from 0 to 100, so I used ${action.weights[command.factor]}%.`
  return undefined
}

function resolveSites(parsed:ParsedMessage, snapshot:DashboardSnapshot, memory:Memory):SiteResult[] {
  const explicit = parsed.siteIds.map(id => findResult(snapshot, id)).filter((result):result is SiteResult => Boolean(result))
  if (parsed.topN) return snapshot.ranked.slice(0, parsed.topN)
  if (explicit.length) return explicit
  if (parsed.selectedRef) return [selectedResult(snapshot)]
  if (parsed.pronoun && memory.lastSiteIds.length) {
    const last = findResult(snapshot, memory.lastSiteIds[0])
    if (last) return [last]
  }
  return []
}

const differsFromCurrent = (changes:Partial<DashboardSettings>, settings:DashboardSettings) =>
  (Object.keys(changes) as (keyof DashboardSettings)[]).some(key => JSON.stringify(changes[key]) !== JSON.stringify(settings[key]))

/** Fully local, deterministic provider: rule-based understanding + engine-backed answers. */
export function createLocalProvider():ChatProvider & { welcome(snapshot:DashboardSnapshot):ChatReply; planAction:typeof planAction } {
  const memory:Memory = { lastSiteIds:[] }

  function answer(message:string, snapshot:DashboardSnapshot):ChatReply {
    const parsed = parseMessage(message, snapshot)
    if (!parsed.text) return fallbackReply(snapshot)

    if (parsed.command) {
      const action = commandToAction(parsed.command, snapshot, memory)
      if (!action) return { blocks:[{ kind:'text', text:'There is nothing to undo yet.' }], basis:snapshot.settings }
      const { reply, undo } = planAction(action, snapshot)
      if (undo) memory.undo = undo
      if (parsed.command.kind === 'select') {
        memory.lastSiteIds = [parsed.command.siteId]
        if (parsed.command.reveal) reply.apply = [...(reply.apply ?? []), { type:'reveal', target:parsed.command.reveal }]
      }
      const note = snappingNote(parsed.command, action, snapshot)
      if (note) reply.blocks.push({ kind:'note', text:note })
      return reply
    }

    const sites = resolveSites(parsed, snapshot, memory)
    const site = sites[0]
    if (parsed.hypothetical && differsFromCurrent(parsed.hypothetical, snapshot.settings)) return remember(whatIfReply(snapshot, parsed.hypothetical, site), 'gates', sites)
    if (parsed.unsupported) return unsupportedReply(snapshot, parsed.unsupported)
    if (parsed.glossaryTerm) return glossaryReply(snapshot, parsed.glossaryTerm)
    if (parsed.unknownPlace && !sites.length) return unknownPlaceReply(snapshot, parsed.unknownPlace)
    if (parsed.measure) return measureReply(snapshot, parsed.measure.measure, parsed.measure.direction)

    let topic:Topic | undefined = parsed.topics[0]
    // Carry the topic only into genuine follow-ups ("what about Ruiru?", "and Olkaria?", "Ruiru?"), never into explicit requests like "Explain Ruiru".
    if (memory.lastTopic && SITE_TOPICS.has(memory.lastTopic) && parsed.siteIds.length && (parsed.followUp || !topic) && parsed.topics.every(candidate => candidate === 'overview')) topic = memory.lastTopic
    if (!topic) topic = sites.length ? 'overview' : undefined
    if (!topic) return fallbackReply(snapshot)

    const target = site ?? selectedResult(snapshot)
    const all = parsed.scope === 'all' && !site
    switch (topic) {
      case 'help': return helpReply(snapshot)
      case 'greeting': return helpReply(snapshot, true)
      case 'thanks': return thanksReply(snapshot)
      case 'settings': return settingsReply(snapshot)
      case 'navigate': return navigateReply(snapshot, parsed.navTarget)
      case 'recommend': return remember(recommendReply(snapshot, site), 'overview', sites)
      case 'compare': {
        if (all && !parsed.topN) return rankingReply(snapshot)
        let compared = sites
        if (compared.length === 1) {
          const anchor = compared[0].site.id === snapshot.selectedSiteId ? snapshot.ranked.find(result => result.site.id !== compared[0].site.id)! : selectedResult(snapshot)
          compared = [anchor, compared[0]]
        }
        if (!compared.length) compared = [selectedResult(snapshot), snapshot.ranked.find(result => result.site.id !== snapshot.selectedSiteId)!]
        return remember(compareReply(snapshot, compared), 'overview', compared)
      }
      case 'ranking': return site ? remember(rankReasonReply(snapshot, site, sites[1]), 'rankReason', sites) : rankingReply(snapshot)
      case 'rankReason': return remember(rankReasonReply(snapshot, target, sites[1]), 'rankReason', [target])
      case 'gates': return all ? gatesAllReply(snapshot) : remember(gatesReply(snapshot, target), topic, [target])
      case 'factor': return remember(factorReply(snapshot, target, parsed.factor ?? 'jobs'), topic, [target])
      case 'score': return site || parsed.pronoun ? remember(scoreReply(snapshot, target), topic, [target]) : scoreGeneralReply(snapshot)
      case 'schedule': return remember(scheduleReply(snapshot, target), topic, [target])
      case 'energy': return all ? energyAllReply(snapshot) : remember(energyReply(snapshot, target), topic, [target])
      case 'compute': return site ? remember(computeReply(snapshot, site), topic, [site]) : computeReply(snapshot)
      case 'density': return all ? densityAllReply(snapshot) : remember(densityReply(snapshot, target), topic, [target])
      case 'terrain': return all ? terrainAllReply(snapshot) : remember(terrainReply(snapshot, target), topic, [target])
      case 'infrastructure': return all ? infrastructureAllReply(snapshot) : remember(infrastructureReply(snapshot, target), topic, [target])
      case 'confidence': return site ? remember(confidenceReply(snapshot, site), topic, [site]) : confidenceReply(snapshot)
      case 'analysis': return remember(analysisReply(snapshot, target), topic, [target])
      case 'marker': return site ? remember(markerReply(snapshot, site), topic, [site]) : markerReply(snapshot)
      case 'overview': return all ? rankingReply(snapshot) : remember(overviewReply(snapshot, target), topic, [target])
    }
  }

  function remember(reply:ChatReply, topic:Topic, sites:SiteResult[]) {
    memory.lastTopic = topic
    if (sites.length) memory.lastSiteIds = sites.map(result => result.site.id)
    return reply
  }

  return {
    id:'local-deterministic',
    label:'GridSight local assistant (deterministic, offline)',
    respond:async (request:ChatRequest) => answer(request.message, request.snapshot),
    welcome:(snapshot:DashboardSnapshot) => helpReply(snapshot),
    planAction:(action, snapshot) => {
      const planned = planAction(action, snapshot)
      if (planned.undo) memory.undo = planned.undo
      return planned
    }
  }
}
