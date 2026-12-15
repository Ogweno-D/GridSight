/** Deterministic, rule-based understanding of user messages. No network calls, no model. */
import type { DashboardSettings } from '../lib/dashboard'
import type { Mode, ScoreFactor, Site } from '../types/site'
import type { Measure } from './knowledge'
import type { DashboardSnapshot, NavigationTarget } from './types'

export type Topic =
  | 'help' | 'greeting' | 'thanks' | 'settings' | 'analysis' | 'recommend' | 'compare' | 'rankReason' | 'marker'
  | 'gates' | 'factor' | 'score' | 'schedule' | 'energy' | 'compute' | 'density' | 'terrain' | 'infrastructure'
  | 'confidence' | 'ranking' | 'navigate' | 'overview'

export type Command =
  | { kind:'select'; siteId:string; reveal?:NavigationTarget }
  | { kind:'mode'; mode:Mode }
  | { kind:'targetLoad'; value:number; relative:boolean }
  | { kind:'densityCap'; value:number; relative:boolean }
  | { kind:'weight'; factor:ScoreFactor; value:number }
  | { kind:'resetWeights' }
  | { kind:'resetAll' }
  | { kind:'reveal'; target:NavigationTarget }
  | { kind:'undo' }

export interface ParsedMessage {
  raw:string
  text:string
  siteIds:string[]
  /** "this site", "selected" — the dashboard selection. */
  selectedRef:boolean
  /** "it", "that one" — the site discussed last. */
  pronoun:boolean
  topN?:number
  scope:'site' | 'all'
  topics:Topic[]
  factor?:ScoreFactor
  measure?:{ measure:Measure; direction:'asc' | 'desc' }
  command?:Command
  hypothetical?:Partial<DashboardSettings>
  navTarget?:NavigationTarget | 'lens' | 'agent'
  glossaryTerm?:GlossaryTerm
  unsupported?:string
  unknownPlace?:string
  followUp:boolean
}

export type GlossaryTerm = 'pue' | 'itLoad' | 'facilityDemand' | 'surplus' | 'gate' | 'densityCap' | 'lens' | 'spatial' | 'composite' | 'confidence' | 'need' | 'runnerUp' | 'normalised'

export function normalise(raw:string) {
  return raw.toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/['’]s\b/g, '')
    .replace(/[’'`]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/km\^?2|km²|sq\.? ?km|square kilomet(er|re)s?/g, 'km2')
    .replace(/[^a-z0-9.%/#\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const GENERIC_NAME_WORDS = new Set(['mini', 'grid', 'hub', 'site', 'zone', 'edge', 'belt', 'tea', 'small', 'hydro', 'solar', 'geothermal', 'highland', 'micro', 'peri', 'urban', 'and', 'the', 'of', 'energy', 'power'])
const aliasCache = new WeakMap<Site[], Map<string, string>>()
/** Site aliases come from the data (id, distinctive name words, county words), so new sites work automatically. */
function siteAliases(sites:Site[]) {
  const cached = aliasCache.get(sites)
  if (cached) return cached
  const owners = new Map<string, Set<string>>()
  const add = (alias:string, id:string) => { if (alias.length < 3) return; owners.set(alias, (owners.get(alias) ?? new Set()).add(id)) }
  for (const site of sites) {
    add(normalise(site.id), site.id)
    add(normalise(site.name), site.id)
    for (const word of normalise(site.name).split(/[\s-]+/)) if (!GENERIC_NAME_WORDS.has(word)) add(word, site.id)
    for (const word of normalise(site.county).split(/[\s,-]+/)) add(word, site.id)
  }
  const aliases = new Map<string, string>()
  for (const [alias, ids] of owners) if (ids.size === 1) aliases.set(alias, [...ids][0])
  aliasCache.set(sites, aliases)
  return aliases
}

const escape = (value:string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function findSites(text:string, snapshot:DashboardSnapshot) {
  const positions = new Map<string, number>()
  for (const [alias, id] of siteAliases(snapshot.sites)) {
    const match = new RegExp(`\\b${escape(alias)}\\b`).exec(text)
    if (match && match.index < (positions.get(id) ?? Infinity)) positions.set(id, match.index)
  }
  const ranked = snapshot.ranked
  const refs:[RegExp, () => string | undefined][] = [
    [/\b(top|best|first|leading|highest[- ]ranked|top[- ]ranked|number one|#1|no\.? ?1)( site| candidate| option| location| one)\b|\btop[- ]ranked\b|\bnumber one\b|#1\b/, () => ranked[0]?.site.id],
    [/\brunner[- ]?up\b|\bsecond[- ]?(place|ranked|best|site)\b|#2\b|\bnumber two\b/, () => ranked[1]?.site.id],
    [/\b(worst|last[- ]placed|bottom[- ]ranked|lowest[- ]ranked)\b|\b(last|bottom) (site|candidate|one)\b/, () => ranked[ranked.length - 1]?.site.id]
  ]
  for (const [pattern, pick] of refs) {
    const match = pattern.exec(text); const id = pick()
    if (match && id && !positions.has(id)) positions.set(id, match.index)
  }
  return [...positions.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id)
}

const TOPIC_PATTERNS:[Topic, RegExp, number][] = [
  ['help', /\b(help|what can you (do|answer|tell)|how (do|can) i use (this|you|it)|what (can|should|could) i ask|examples?|capabilit\w*)\b/g, 3],
  ['greeting', /^(hi|hello|hey|hiya|jambo|hujambo|habari|good (morning|afternoon|evening))\b/g, 2],
  ['thanks', /\b(thanks|thank you|thx|asante|cheers)\b/g, 2],
  ['settings', /\b(settings?|set ?up|configuration|current (filters?|weights|parameters|state)|active (filters?|settings|weights)|my (weights|filters|settings|parameters)|filters?|what (have|did) i (set|select|choose)|whats? (is )?selected)\b/g, 2],
  ['analysis', /\b(full|detailed|complete|deep|whole) (analysis|report|assessment)\b|\bdecision agent\b|\brisks?\b|\bdiligence\b|\bnext steps?\b|\bcaveats?\b|\bwhat should (we|i) (check|verify)\b/g, 3],
  ['recommend', /\b(recommend\w*|should (we|i) (pick|choose|invest|build|go|use)|which (site|one|location) should|where should (we|i)|best (site|option|choice|location|place|candidate)|suggest\w*)\b/g, 3],
  ['compare', /\b(compare\w*|comparison|vs|versus|differ\w*|better than|worse than|against|side by side|stack up|which is better|or)\b/g, 2],
  ['rankReason', /\b(why|how come|what makes|reason)\b.*\b(rank\w*|position|placed|first|top|second|third|above|ahead|higher|lower|below|behind|last|beats?|wins?|leads?|outrank\w*)\b/g, 3],
  ['marker', /\b(colou?r|green|amber|orange|yellow|red|marker|dot|pin|legend)\b/g, 2],
  ['gates', /\b(gates?|pass(es|ed|ing)?|fail(s|ed|ing|ures?)?|feasib\w*|screen(ed|ing)?|eligib\w*|disqualif\w*|ruled? out|excluded|hard (checks?|constraints?|rules?)|checks?|constraints?|block(ed|ing)?|qualif\w*)\b/g, 2],
  ['factor', /\b(jobs?|employment|co-?benefits?|energy need|need score|neglect\w*|rationing|unserved|underserved|untapped)\b/g, 2],
  ['score', /\b(scor(e|es|ed|ing)|weights?|weighting|weighted|composite|points|calculat\w*|formula|factors?|driv(e|es|ing|ers?))\b/g, 2],
  ['schedule', /\b(when|what time|hours?|time of day|schedul\w*|night\w*|daytime|overnight|around the clock|24 ?\/ ?7|24-? ?hours?|peak|off-?peak|profile)\b/g, 2],
  ['energy', /\b(energy|surplus|power|generat\w*|hydro\w*|solar|geotherm\w*|renewables?|electric\w*|supply|mini-?grid|kwh|capacity|megawatts?|kilowatts?)\b/g, 1],
  ['compute', /\b(compute|it load|load|pue|facility|overhead|servers?|gpus?|inference|racks?|data ?cent(er|re)s?|workloads?|how (much|big))\b/g, 1],
  ['density', /\b(densit\w*|population|people|crowd\w*|populated|land-? ?buffer|sparse\w*|settlements?|residents|inhabitants)\b/g, 2],
  ['terrain', /\b(terrain|slopes?|elevation|altitude|topograph\w*|flat\w*|steep\w*|cool(ing|er|est)?|height|hill\w*|spatial|gradient|mountain\w*)\b/g, 2],
  ['infrastructure', /\b(fib(re|er)|infrastructure|infra|connectiv\w*|internet|network\w*|bandwidth|interconnect\w*|backhaul|broadband)\b/g, 2],
  ['confidence', /\b(confiden\w*|data quality|reliab\w*|verif\w*|illustrative|modell?ed|pending|sources?|trust\w*|accura\w*|real data|assumptions?|how sure)\b/g, 2],
  ['ranking', /\b(rank\w*|leaderboard|order|which sites|list|all (the )?sites|candidates|shortlist|top|best|worst|overall)\b/g, 1],
  ['navigate', /\b(where (is|are|can|do) (i|the)|how (do|can) i (change|set|adjust|find|open|see|select|switch|use|reset|undo)|navigate|find the)\b/g, 3],
  ['overview', /\b(suitab\w*|good|viable|viability|explain\w*|tell me|overview|summar\w*|describe|should|worth|okay|ok|potential|about|promising|opportunit\w*|strengths?|weakness\w*|pros|cons|plain language)\b/g, 1]
]

const FACTOR_WORDS:[ScoreFactor, RegExp][] = [
  ['renewable', /\b(renewables?|clean (mix|energy)|renewable surplus)\b/],
  ['neglect', /\b(energy need|need|neglect\w*|rationing|unserved|underserved|untapped)\b/],
  ['jobs', /\b(jobs?|employment|co-?benefits?|community benefits?)\b/],
  ['infrastructure', /\b(infra(structure)?|fib(re|er)|connectivity)\b/],
  ['topography', /\b(terrain|topography|spatial|cooling)\b/]
]

const MEASURE_WORDS:[Measure, RegExp][] = [
  ['surplus', /\bsurplus\b/],
  ['capacity', /\b(capacity|generation|installed)\b/],
  ['slope', /\b(slopes?|flat\w*|steep\w*)\b/],
  ['elevation', /\b(elevation|altitude|highest up)\b/],
  ['density', /\b(densit\w*|population|populated|crowded|sparse\w*)\b/],
  ['fibre', /\bfib(re|er)\b/],
  ['renewableShare', /\b(renewable share|clean\w*|renewable (mix|percentage))\b/],
  ['jobs', /\b(jobs?|employment)\b/],
  ['score', /\bscor(e|es|ing)\b/]
]
const DESC_WORDS = /\b(most|highest|largest|biggest|greatest|max(imum)?|strongest|more|higher|steepest|densest|furthest|farthest|cleanest)\b/
const ASC_WORDS = /\b(least|lowest|smallest|fewest|min(imum)?|weakest|less|lower|flattest|sparsest|closest|nearest|shortest)\b/

const UNSUPPORTED:[RegExp, string][] = [
  [/\b(irradiance|insolation|sun ?hours|wind ?speeds?|wind resource|rainfall|river flow|hydrology)\b/, 'resource measurements (irradiance, wind or river flow)'],
  [/\b(temperatures?|climate|weather|humidity)\b/, 'temperature or climate'],
  [/\b(costs?|price[sd]?|pricing|tariffs?|capex|opex|budget|roi|return on investment|payback|usd|kes|dollars?|shillings?|revenue|profit\w*)\b/, 'cost, price or financial'],
  [/\b(latency|ping)\b/, 'network latency'],
  [/\b(water|flood\w*|earthquakes?|seismic|crime|security)\b/, 'water, hazard or security'],
  [/\b(carbon|emissions?|co2)\b/, 'carbon or emissions'],
  [/\b(land price|ownership|title deeds?|tax\w*|subsid\w*|permit status)\b/, 'land ownership, tax or permit status'],
  [/\b(how many jobs|number of jobs|job count|headcount)\b/, 'job-count']
]

const OTHER_PLACES = /\b(nairobi|mombasa|kisumu|eldoret|garissa|machakos|nyeri|thika|malindi|kitui|meru|embu|naivasha|kakamega|kisii|isiolo|marsabit|wajir|mandera|lamu|voi|narok|kajiado|kitale|bungoma|homa bay|migori|kilifi|kwale|nyahururu|siaya|busia|vihiga|bomet|kapsabet|iten|kabarnet|maralal|moyale|kampala|addis ababa|dar es salaam|arusha)\b/

const GLOSSARY:[GlossaryTerm, RegExp][] = [
  ['pue', /\b(pue|power usage effectiveness)\b/],
  ['facilityDemand', /\bfacility demand\b/],
  ['itLoad', /\b(it load|it-load|compute load|target load)\b/],
  ['densityCap', /\b(land-? ?buffer|density cap|max(imum)? population density|population cap)\b/],
  ['lens', /\b(lens|lenses|surplus energy sites|new investment sites|investment mode|surplus mode|modes?)\b/],
  ['spatial', /\b(spatial( density)? score|spatial|terrain score)\b/],
  ['composite', /\b(composite( score)?|overall score)\b/],
  ['confidence', /\b(confidence( labels?)?|modell?ed|illustrative|pending verification|confirmed)\b/],
  ['need', /\b(energy need|neglect|need score)\b/],
  ['runnerUp', /\brunner[- ]?up\b/],
  ['normalised', /\b(auto-? ?normali[sz]ed|normali[sz]ed|normali[sz]ation)\b/],
  ['gate', /\b(hard gates?|gates?|hard checks?)\b/],
  ['surplus', /\b(usable surplus|estimated surplus|surplus)\b/]
]
const DEFINITION_QUESTION = /^(what (is|are|does|do)|whats|what s|define|definition of|meaning of|what do you mean by|explain (the )?(term|word|meaning))\b|\bmean\??$|\bstand for\b/

const NAV_TARGETS:[NavigationTarget | 'lens' | 'agent', RegExp][] = [
  ['weights', /\b(weights?|weight sliders?|scoring weights)\b/],
  ['candidates', /\b(candidates?|candidate list|site list|cards?|list of sites)\b/],
  ['details', /\b(details?|drawer|detail panel|site panel|chart|energy profile)\b/],
  ['lens', /\b(lens|mode|toggle|surplus energy sites|new investment sites)\b/],
  ['agent', /\b(decision agent|agent)\b/],
  ['map', /\b(map|markers?)\b/],
  ['controls', /\b(controls?|sliders?|site analysis|filters?|settings|target load|density cap|compute load)\b/]
]

const SET_VERBS = /\b(set|change|make|put|move|adjust|use|try|update|increase|raise|bump|boost|decrease|lower|reduce|drop|cut)\b/
const UP_VERBS = /\b(increase|raise|bump|boost|up)\b/
const QUESTION_START = /^(what|why|how|which|is|are|does|do|can|could|should|would|where|when|who|will)\b/

function powerKw(text:string) {
  const match = /(\d+(?:\.\d+)?)\s*(mw|megawatts?|kw|kilowatts?)\b/.exec(text)
  if (!match) return undefined
  return Number(match[1]) * (match[2].startsWith('m') ? 1000 : 1)
}
const firstNumber = (text:string) => { const match = /(?<![#\w.])(\d+(?:\.\d+)?)(?![\d.])(?!\s*(?:°|deg|km\b|m\b|hours?\b|h\b))/.exec(text); return match ? Number(match[1]) : undefined }

function parseCommand(text:string, siteIds:string[], topicScore:Map<Topic, number>):Command | undefined {
  const lead = text.replace(/^(please |pls |can you |could you |would you |kindly |now |ok |okay |then |and )+/, '')
  if (/^(undo|revert|go back|undo that|undo (the )?last( change)?)\b/.test(lead)) return { kind:'undo' }
  if (/\b(reset|restore)\b|\bback to (the )?defaults?\b/.test(lead) && !QUESTION_START.test(lead)) return /\bweights?\b/.test(lead) ? { kind:'resetWeights' } : { kind:'resetAll' }
  if (QUESTION_START.test(lead) && !/^(can|could|would) you\b/.test(text)) return undefined
  const isRelative = /\bby \d/.test(lead)
  const sign = isRelative && !UP_VERBS.test(lead) ? -1 : 1
  const modeWord = /\b(new )?investment\b/.test(lead) ? 'investment' : /\b(surplus energy|surplus) (sites|lens|mode|view)\b|\bsurplus\b$/.test(lead) ? 'surplus' : undefined
  if (modeWord && /^(switch|change|go|move|use|set|toggle|flip|show|view|open)\b/.test(lead) && !powerKw(lead)) return { kind:'mode', mode:modeWord }
  if (SET_VERBS.test(lead)) {
    const factor = FACTOR_WORDS.find(([, pattern]) => pattern.test(lead))?.[0]
    const number = firstNumber(lead)
    if (factor && number !== undefined && (/\bweights?\b|%|percent/.test(lead) || !/\b(load|kw|mw|density|cap)\b/.test(lead))) return { kind:'weight', factor, value:number }
    if (/\b(density|cap|population|people|land-? ?buffer)\b/.test(lead) && number !== undefined && powerKw(lead) === undefined) return { kind:'densityCap', value: sign * number, relative:isRelative }
    const power = powerKw(lead)
    if (power !== undefined) return { kind:'targetLoad', value: sign * power, relative:isRelative }
    if (/\b(load|compute|target)\b/.test(lead) && number !== undefined) return { kind:'targetLoad', value: sign * number, relative:isRelative }
  }
  const revealVerb = /^(go to|show( me)?|open|take me to|jump to|scroll to|bring up|view|display|focus( on)?)\b/.test(lead)
  if (revealVerb && !siteIds.length) {
    const target = NAV_TARGETS.find(([, pattern]) => pattern.test(lead))?.[0]
    if (target && target !== 'lens' && target !== 'agent') return { kind:'reveal', target }
  }
  const selectVerb = /^(select|pick|choose|highlight|focus( on)?|go to|jump to|take me to|open|show( me)?|view|display|zoom( in)?( on| to)?|cent(er|re) on)\b/.test(lead)
  const questionTopics = [...topicScore.entries()].filter(([topic, score]) => score > 0 && !['overview', 'ranking', 'navigate', 'marker'].includes(topic))
  if (selectVerb && siteIds.length === 1 && !questionTopics.length) {
    const reveal = /\b(details?|drawer)\b/.test(lead) ? 'details' : /\bmap\b/.test(lead) ? 'map' : undefined
    return { kind:'select', siteId:siteIds[0], reveal }
  }
  return undefined
}

function parseHypothetical(text:string, current:DashboardSettings):Partial<DashboardSettings> | undefined {
  if (!/\b(what if|what happens|what would happen|suppose|imagine|hypothetical\w*|if (i|we|the|my)|would|at \d|with (a |an )?\d)\b/.test(text)) return undefined
  const changes:Partial<DashboardSettings> = {}
  const power = powerKw(text)
  if (power !== undefined) changes.targetLoadKw = power
  const density = /(\d+(?:\.\d+)?)\s*(people|persons|per km2|\/km2|\/ km2|km2)\b/.exec(text) ?? (/\b(density|cap|land-? ?buffer)\b/.test(text) ? /(?:cap|density|buffer)[^\d]{0,25}(\d+(?:\.\d+)?)/.exec(text) : null)
  if (density && power === undefined) changes.maxPopDensity = Number(density[1])
  else if (density && /\b(density|cap|people|buffer)\b/.test(text)) changes.maxPopDensity = Number(density[1])
  const factor = FACTOR_WORDS.find(([, pattern]) => pattern.test(text))?.[0]
  const weight = factor && /\b(weights?|weighted|weighting)\b|%|percent/.test(text) ? /(\d+(?:\.\d+)?)\s*(%|percent)?/.exec(text.replace(/^.*?\b(weights?|weighted|weighting)\b/, '')) ?? /(\d+(?:\.\d+)?)\s*(%|percent)/.exec(text) : null
  if (factor && weight) changes.weights = { ...current.weights, [factor]: Number(weight[1]) }
  if (/\b(new )?investment (lens|mode|view|sites)\b|\bswitch(ed)? to (the )?(new )?investment\b/.test(text)) changes.mode = 'investment'
  else if (/\bsurplus (energy )?(lens|mode|view|sites)\b|\bswitch(ed)? to (the )?surplus\b/.test(text)) changes.mode = 'surplus'
  return Object.keys(changes).length ? changes : undefined
}

export function parseMessage(raw:string, snapshot:DashboardSnapshot):ParsedMessage {
  const text = normalise(raw)
  const siteIds = findSites(text, snapshot)
  const topicScore = new Map<Topic, number>()
  for (const [topic, pattern, weight] of TOPIC_PATTERNS) {
    const count = [...text.matchAll(pattern)].length
    if (count) topicScore.set(topic, count * weight)
  }
  if (topicScore.has('compare') && /\bor\b/.test(text) && !/\b(compare\w*|vs|versus|differ\w*|better|worse|against|side by side|stack up)\b/.test(text) && siteIds.length < 2) topicScore.delete('compare')
  const factorMention = FACTOR_WORDS.find(([, pattern]) => pattern.test(text))?.[0]
  if (factorMention && /\b(score|scores|factor|rating|points|mean|means)\b/.test(text)) topicScore.set('factor', (topicScore.get('factor') ?? 0) + 3)
  if (topicScore.has('thanks') && topicScore.size > 1) topicScore.delete('thanks')
  if (topicScore.has('greeting') && topicScore.size > 1) topicScore.delete('greeting')
  const order = TOPIC_PATTERNS.map(([topic]) => topic)
  const topics = [...topicScore.entries()].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0])).map(([topic]) => topic)

  const factor = factorMention
  const topMatch = /\btop (two|three|four|2|3|4)\b/.exec(text)
  const topN = topMatch ? ({ two:2, three:3, four:4 } as Record<string, number>)[topMatch[1]] ?? Number(topMatch[1]) : undefined
  const scope = !siteIds.length && (topN || /\b(which|all|any|every|list|how many|each)\b.*\bsites?\b|\bsites\b|\bwhich (one|ones|location|locations)\b|\bwhere\b.*\b(most|least|best|highest|lowest)\b/.test(text)) ? 'all' : 'site'

  let measure:ParsedMessage['measure']
  const measureWord = MEASURE_WORDS.find(([, pattern]) => pattern.test(text))?.[0]
  const desc = DESC_WORDS.test(text), asc = ASC_WORDS.test(text)
  if (measureWord && !siteIds.length && (desc || asc || /\b(sort|rank|order|list)\w* (the )?(sites )?by\b/.test(text))) {
    const special = /\bflattest\b/.test(text) ? 'asc' : /\bsteepest\b/.test(text) ? 'desc' : /\b(closest|nearest)\b/.test(text) ? 'asc' : /\b(furthest|farthest)\b/.test(text) ? 'desc' : undefined
    measure = { measure:measureWord, direction: special ?? (asc && !desc ? 'asc' : desc && !asc ? 'desc' : 'desc') }
    if (/\b(sort|rank|order|list)\w* (the )?(sites )?by\b/.test(text) && !desc && !asc) measure.direction = measureDefaultDirection(measureWord)
  }

  const command = parseCommand(text, siteIds, topicScore)
  const hypothetical = command ? undefined : parseHypothetical(text, snapshot.settings)
  const navTarget = topicScore.has('navigate') || /^(where|how do i|how can i)\b/.test(text) ? NAV_TARGETS.find(([, pattern]) => pattern.test(text))?.[0] : undefined
  const selectedRef = /\b(this|selected|current|chosen|highlighted) (site|one|location|candidate)\b|\bhere\b|\bselected\b/.test(text)
  const pronoun = /\b(it|its|that site|that one|there|this one)\b/.test(text)
  const glossaryTerm = !siteIds.length && !selectedRef && !pronoun && DEFINITION_QUESTION.test(text) ? GLOSSARY.find(([, pattern]) => pattern.test(text))?.[0] : undefined
  const unsupported = UNSUPPORTED.find(([pattern]) => pattern.test(text))?.[1]
  const place = siteIds.length ? undefined : OTHER_PLACES.exec(text)?.[1] ?? capitalisedUnknown(raw, snapshot)

  return {
    raw, text, siteIds,
    selectedRef, pronoun,
    topN, scope, topics, factor, measure, command, hypothetical,
    navTarget, glossaryTerm, unsupported,
    unknownPlace: place ? place.replace(/\b\w/g, letter => letter.toUpperCase()) : undefined,
    followUp: /^(and|what about|how about|same for|and for|now|also)\b/.test(text)
  }
}

const measureDefaultDirection = (measure:Measure) => (['slope', 'density', 'fibre'] as Measure[]).includes(measure) ? 'asc' : 'desc'

const KNOWN_WORDS = /^(i|im|ai|pue|it|kenya|kenyan|gridsight|ok|okay|mw|kw|km|gpu|gpus|new|investment|surplus|energy|sites?|lens|mode|the|what|which|why|how|is|are|does|do|can|could|should|would|tell|show|explain|compare|please|thanks|hello|hi|hey|and|or|vs|about|for|at|in|of|me|my|our|we|you|your|map|score|scores|gate|gates|density|slope|fibre|fiber|power|load|compute|terrain|confidence|modelled|illustrative|pending|confirmed|decision|agent|select|set|switch|reset|undo|help|where|when|who|will|mini-grid|hub|zone|belt|edge|grid|highland|micro-grid)$/
/** A capitalised word after "about/at/in/for/is" that is not a known site or term, e.g. "Is Mombasa suitable?". */
function capitalisedUnknown(raw:string, snapshot:DashboardSnapshot) {
  const match = /\b(?:about|at|in|for|near|around|is|of|with)\s+([A-Z][a-z]{2,}(?:\s[A-Z][a-z]{2,})?)/.exec(raw)
  if (!match) return undefined
  const candidate = normalise(match[1])
  if (candidate.split(' ').some(word => KNOWN_WORDS.test(word))) return undefined
  if ([...TOPIC_PATTERNS.map(([, pattern]) => pattern), ...GLOSSARY.map(([, pattern]) => pattern)].some(pattern => new RegExp(pattern.source).test(candidate))) return undefined
  if (siteAliases(snapshot.sites).has(candidate)) return undefined
  return candidate
}
