// Community Impact: plain-language content and its status for the selected site. Pure data (no three.js, no network).
//
// Honesty rules encoded here:
//  - Direct benefits need a signed agreement or verified project commitment. GridSight holds none for any site,
//    so the direct list is always empty and says so; nothing is ever promoted to "direct" by the simulation.
//  - Potential benefits are opportunities that could arise if a project is implemented responsibly. They count
//    only while GridSight's engine passes the site at the chosen load; otherwise they are shown as "on hold".
//  - Illustrative items (people, vehicles and activity drawn in the scene) are for demonstration only.
// Site figures are read from the SimulationModel (dataset values and engine results); nothing is re-computed here.
import { PADS, FIBRE, distanceToPolyline, insideRect, type Rect, type XZ } from '../scene/layout'
import { SOURCE_LABELS, formatKw, type SimulationModel, type SourceKind } from '../model'

export type BenefitTier = 'direct' | 'potential' | 'illustrative'
export const TIERS:Record<BenefitTier, { label:string; meaning:string }> = {
  direct:{ label:'Direct', meaning:'Backed by a signed agreement or verified project commitment.' },
  potential:{ label:'Potential', meaning:'Could arise if a project is implemented responsibly. Not promised.' },
  illustrative:{ label:'Illustrative', meaning:'Drawn in the scene to show the idea. Not a forecast.' }
}

export type IconKey = 'briefcase' | 'store' | 'zap' | 'network' | 'graduation' | 'basket' | 'house' | 'clinic' | 'cable'
export type BenefitId = 'employment' | 'business' | 'energy' | 'infrastructure' | 'skills' | 'economy'
export type HotspotId = 'dataCentre' | 'shops' | 'energy' | 'grid' | 'school' | 'market' | 'homes' | 'clinic' | 'fibre'

export interface Benefit {
  id:BenefitId; letter:string; title:string; tagline:string; icon:IconKey
  /** One or two everyday sentences. */
  summary:string
  /** "Opportunities could include…" */
  points:string[]
  /** "What this does not promise" */
  limits:string[]
  hotspot:HotspotId
}

export const BENEFITS:Benefit[] = [
  {
    id:'employment', letter:'A', title:'Local employment', tagline:'Jobs building and running the site', icon:'briefcase', hotspot:'dataCentre',
    summary:'Building and running a small data centre needs people. Some of that work could go to people who live nearby.',
    points:['Construction and installation work while the site is built.', 'Electrical and technical maintenance once it is running.', 'Security and day-to-day facility operations.', 'Local cleaning, catering and transport services.'],
    limits:['Not a job for everyone: a small facility employs a limited number of people.', 'GridSight does not estimate job numbers. Hiring locally depends on the project’s own commitments.']
  },
  {
    id:'business', letter:'B', title:'Opportunities for local businesses', tagline:'New customers for local firms', icon:'store', hotspot:'shops',
    summary:'A project buys goods and services, and its workers and visitors spend money nearby.',
    points:['Local suppliers may provide materials, equipment hire and services.', 'Transport businesses, such as boda-bodas, matatus and delivery vans, may gain customers.', 'Shops, guest houses and food vendors may see more trade from staff and visitors.', 'Local contractors may win construction and maintenance work.'],
    limits:['Depends on the project choosing local suppliers. GridSight holds no procurement commitments for any site.']
  },
  {
    id:'energy', letter:'C', title:'Better use of renewable energy', tagline:'A customer for potential surplus', icon:'zap', hotspot:'energy',
    summary:'When renewable generation is more than the community uses and existing commitments need, a data centre could pay for some of that otherwise-unused potential surplus.',
    points:['Community demand and existing commitments are counted first.', 'Only the modelled potential surplus is considered for the data centre.', 'An extra paying customer could add a new revenue stream for the energy project.', 'Steadier revenue may help the project pay for maintenance and stay viable for longer.'],
    limits:['The surplus is modelled, not contracted or guaranteed.', 'Any revenue depends on a power-purchase agreement and tariff that GridSight does not hold.', 'It does not mean cheaper or free electricity for households.']
  },
  {
    id:'infrastructure', letter:'D', title:'Infrastructure development', tagline:'Power and fibre that could be shared', icon:'network', hotspot:'grid',
    summary:'Investment in power and fibre connections for a site could also help nearby businesses and communities, but only where shared access is agreed and technically possible.',
    points:['Upgraded substations, lines or storage may strengthen local supply.', 'A fibre route to the site may bring a connection point closer to town.', 'Shared use needs agreements, spare capacity and the relevant approvals.'],
    limits:['Data-centre infrastructure stays private unless an agreement says otherwise.', 'Fibre is not automatically available to everyone, and no improvement is guaranteed.']
  },
  {
    id:'skills', letter:'E', title:'Skills and technology', tagline:'Training and digital skills', icon:'graduation', hotspot:'school',
    summary:'Partnerships with local schools, colleges and training centres could help people gain skills that are useful well beyond one site.',
    points:['Technical training and apprenticeships.', 'Electrical and renewable-energy skills.', 'Digital skills development.', 'Pathways to future jobs in the technology sector.'],
    limits:['Training happens only if a partner commits to it. No partnership is on record in GridSight.']
  },
  {
    id:'economy', letter:'F', title:'Local economic activity', tagline:'More demand for local services', icon:'basket', hotspot:'market',
    summary:'Responsible investment can create demand for local services, and money spent locally can pass through other businesses too.',
    points:['More demand for local goods, food and services.', 'Wages and contracts spent locally can support other businesses.', 'It can contribute to wider development when paired with community agreements.'],
    limits:['The size of any effect is unknown. GridSight does not model economic impact.']
  }
]

export interface Hotspot {
  id:HotspotId; title:string; pin:string; icon:IconKey
  benefit:BenefitId | null
  /** Everyday explanation shown when the object is clicked. */
  explanation:string
  /** What could change in future, clearly separate from what exists today. */
  future:string
  limits:string[]
}

export const HOTSPOTS:Record<HotspotId, Hotspot> = {
  homes:{ id:'homes', title:'Homes', pin:'Homes', icon:'house', benefit:null,
    explanation:'Reliable electricity matters to households: for lighting, cooking, charging phones, keeping food cold and running small businesses from home.',
    future:'If a project goes ahead, extra revenue for the energy project could help pay for maintenance and reliability, and separate agreements could fund new connections. Neither happens automatically.',
    limits:['The data centre does not supply electricity to homes.', 'Electricity prices will not necessarily fall.'] },
  shops:{ id:'shops', title:'Local shops', pin:'Local business', icon:'store', benefit:'business',
    explanation:'Shops and service businesses could gain customers from construction crews, staff and visitors, and some could become suppliers to the site.',
    future:'More trade is possible while the site is built and run, but how much depends on local hiring and buying decisions.',
    limits:['No supplier or procurement agreement is on record.'] },
  market:{ id:'market', title:'Market', pin:'Local economy', icon:'basket', benefit:'economy',
    explanation:'Markets are where extra local spending shows up first: food, household goods and everyday services.',
    future:'Responsible investment may increase demand for local services over time.',
    limits:['GridSight does not model economic impact, so no figures are shown.'] },
  school:{ id:'school', title:'School and training', pin:'Skills', icon:'graduation', benefit:'skills',
    explanation:'A school or training centre is a natural partner for technical, renewable-energy and digital skills programmes.',
    future:'A partnership could offer training, apprenticeships and work placements, if a partner commits to it.',
    limits:['No training partnership is on record for this site.'] },
  clinic:{ id:'clinic', title:'Health centre', pin:'Health centre', icon:'clinic', benefit:'infrastructure',
    explanation:'Clinics need dependable power for lighting, vaccine fridges and medical equipment.',
    future:'Better supply for community facilities would depend on separate agreements, funding and grid capacity.',
    limits:['Not automatic: the data centre does not supply the clinic.'] },
  dataCentre:{ id:'dataCentre', title:'AI inference data centre', pin:'Jobs', icon:'briefcase', benefit:'employment',
    explanation:'A small modular data centre needs builders and installers at first, then technicians, security and support services once it is running.',
    future:'Some of these roles could be filled locally, especially with training partnerships.',
    limits:['GridSight does not estimate job numbers, and not everyone will get a job.'] },
  energy:{ id:'energy', title:'Renewable energy facility', pin:'Energy revenue', icon:'zap', benefit:'energy',
    explanation:'Renewable projects earn money by selling the electricity they generate. A data centre could be an additional customer for potential surplus, after the community’s needs are met.',
    future:'A steady extra customer may support the project’s long-term finances, if a power-purchase agreement is reached.',
    limits:['Community demand always comes first; the data centre does not take power from homes.', 'No power-purchase agreement is on record.'] },
  grid:{ id:'grid', title:'Substation and storage', pin:'Infrastructure', icon:'network', benefit:'infrastructure',
    explanation:'The substation routes electricity to the community first and then any potential surplus onwards. Battery storage can help manage when energy is available.',
    future:'Upgrades paid for by a project could strengthen local supply where shared use is agreed.',
    limits:['Battery storage is illustrative: GridSight holds no storage data.', 'Upgrades are not guaranteed.'] },
  fibre:{ id:'fibre', title:'Fibre connection', pin:'Fibre', icon:'cable', benefit:'infrastructure',
    explanation:'A data centre needs a fibre connection. Building a route to the site could bring a connection point closer to nearby businesses and institutions.',
    future:'Shared access is possible where operators agree and capacity exists.',
    limits:['Fibre is not automatically available to everyone.'] }
}

export const HOTSPOT_ORDER:HotspotId[] = ['energy', 'grid', 'dataCentre', 'fibre', 'homes', 'shops', 'market', 'school', 'clinic']
export const COMMUNITY_HOTSPOTS:ReadonlySet<HotspotId> = new Set(['homes', 'shops', 'market', 'school', 'clinic'])

/** What the scene draws only to illustrate the ideas above. */
export const ILLUSTRATIVE_SCENE = [
  'Technicians and security staff around the data centre',
  'Maintenance crews at the generation site and substation',
  'Students and an instructor outside the school',
  'Vendors and shoppers at the market and shops',
  'A matatu and a delivery truck on the main road'
]

// ── Site-specific status ──────────────────────────────────────────────────────────────────────────────

export type FactSource = 'dataset' | 'engine' | 'derived' | 'input' | 'simulated'
export interface ImpactFact { label:string; value:string; source:FactSource; note?:string }
export type BenefitState = 'potential' | 'onHold'
export interface BenefitStatus { state:BenefitState; note:string }

export interface ImpactSummary {
  /** Engine verdict the whole section depends on. */
  screenPasses:boolean
  screenNote:string
  /** Community-first statement built from dataset figures. */
  communityFirst:string
  counts:{ direct:number; potential:number; onHold:number; illustrative:number }
  status:Record<BenefitId, BenefitStatus>
  facts:Record<BenefitId, ImpactFact[]>
  hotspotFacts:Record<HotspotId, ImpactFact[]>
}

const score = (value:number) => `${value}/100`

export function buildImpact(model:SimulationModel):ImpactSummary {
  const { site, result } = model
  const short = site.name.split(' ')[0]
  const passes = result.feasible
  const powerShort = result.feasibility.failsPower
  const failing = result.feasibility.checks.filter(check => !check.passes).map(check => check.label.toLowerCase())
  const screenNote = passes
    ? `GridSight’s screen passes ${short} at ${formatKw(model.itLoadKw)}, so these opportunities are worth exploring, subject to verification and community agreement.`
    : `At ${formatKw(model.itLoadKw)}, GridSight’s screen does not pass ${short} (${failing.join(' and ')} gate${failing.length === 1 ? '' : 's'}). Until a project could pass, these opportunities are on hold.`
  const communityFirst = model.sourceOnline
    ? `${short}’s community demand of ${formatKw(model.communityKw)} is counted first. Only the modelled potential surplus of ${formatKw(model.surplusKw)} is considered for the data centre.`
    : `With ${SOURCE_LABELS[model.source].toLowerCase()} switched off there is no modelled generation, so neither the community’s ${formatKw(model.communityKw)} nor a data centre could be served.`

  const onHold = (note:string):BenefitStatus => ({ state:'onHold', note })
  const holdNote = `On hold: the site does not pass GridSight’s screen at ${formatKw(model.itLoadKw)}.`
  const generic:BenefitStatus = passes ? { state:'potential', note:'Potential: depends on how the project is implemented.' } : onHold(holdNote)
  const energy:BenefitStatus = passes
    ? { state:'potential', note:`Potential: the requested ${formatKw(model.itLoadKw)} fits within the ${formatKw(model.surplusKw)} modelled potential surplus, leaving ${formatKw(model.remainingKw)}.` }
    : powerShort
      ? onHold(`On hold: the requested ${formatKw(model.itLoadKw)} is more than the ${formatKw(model.surplusKw)} potential surplus. GridSight never makes up the difference from community demand.`)
      : onHold(holdNote)
  const status:Record<BenefitId, BenefitStatus> = { employment:generic, business:generic, energy, infrastructure:generic, skills:generic, economy:generic }
  const potential = Object.values(status).filter(s => s.state === 'potential').length

  const dataset = (label:string, value:string, note?:string):ImpactFact => ({ label, value, source:'dataset', note })
  const jobs = dataset('Jobs & community co-benefit score', score(site.local_jobs_potential), 'A relative screening score, not a job count')
  const density = dataset('Population density', `${site.population_density_km2.toLocaleString('en-GB')} people/km²`)
  const need = [dataset('Unserved-grid score', score(site.unserved_grid_score), 'Higher means more unmet electricity need'), dataset('Rationing-frequency score', score(site.rationing_frequency_score), 'Higher means more frequent supply cuts')]
  const community = dataset('Community demand', formatKw(model.communityKw), 'Counted before any surplus')
  const surplus:ImpactFact = { label:'Potential surplus', value:formatKw(model.surplusKw), source:model.sourceOnline ? 'dataset' : 'derived', note:'Modelled, not contracted' }
  const load:ImpactFact = { label:'Requested compute load', value:formatKw(model.itLoadKw), source:'input' }
  const remaining:ImpactFact = { label:model.remainingKw >= 0 ? 'Remaining potential surplus' : 'Shortfall', value:formatKw(Math.abs(model.remainingKw)), source:'derived', note:'Potential surplus minus the requested load' }
  const gate:ImpactFact = { label:'Power gate', value:powerShort ? 'Fails' : 'Passes', source:'engine' }
  const fibre = dataset('Distance to fibre', `${model.fibreKm} km`)
  const infra:ImpactFact = { label:'Fibre & grid infrastructure score', value:score(Math.round(model.infrastructureScore)), source:'engine' }
  const facility:ImpactFact = { label:'Facility demand', value:formatKw(model.facilityKw), source:'engine', note:'IT load including cooling overhead (PUE)' }
  const source:ImpactFact = { label:'Dataset generation source', value:`${SOURCE_LABELS[model.source]} · ${formatKw(model.capacityKw)}`, source:model.sourceOnline ? 'dataset' : 'derived' }
  const battery:ImpactFact = { label:'Battery in this hour', value:model.illustrative.battery, source:'simulated', note:'No storage data in GridSight' }
  const none = (label:string):ImpactFact => ({ label, value:'Not held', source:'dataset', note:'GridSight holds no data on this' })

  const facts:Record<BenefitId, ImpactFact[]> = {
    employment:[jobs, facility],
    business:[density, none('Local procurement commitments')],
    energy:[community, surplus, load, remaining, gate],
    infrastructure:[fibre, infra, ...need],
    skills:[none('Training partnerships')],
    economy:[none('Economic impact estimate')]
  }
  const hotspotFacts:Record<HotspotId, ImpactFact[]> = {
    homes:[community, density, ...need, none('Household connection and reliability data')],
    shops:facts.business, market:facts.economy, school:facts.skills,
    clinic:[community, none('Facility-level supply data')],
    dataCentre:[load, facility, jobs],
    energy:[source, community, surplus, remaining],
    grid:[community, remaining, battery],
    fibre:[fibre, infra]
  }
  return {
    screenPasses:passes, screenNote, communityFirst,
    counts:{ direct:0, potential, onHold:BENEFITS.length - potential, illustrative:ILLUSTRATIVE_SCENE.length },
    status, facts, hotspotFacts
  }
}

// ── Where things are in the scene (world x/z; the 3D layer adds ground height) ────────────────────────────

export interface Anchor { x:number; z:number; /** Height of the pin's foot above the ground (roof or deck level). */ lift:number; ring:number }
const ENERGY_ANCHORS:Record<SourceKind, Anchor> = {
  hydro:{ x:-25, z:-20.4, lift:1, ring:5 },
  solar:{ x:17, z:-16, lift:1.4, ring:6 },
  geothermal:{ x:8.5, z:-21, lift:4.5, ring:4.5 }
}
const ANCHORS:Record<Exclude<HotspotId, 'energy'>, Anchor> = {
  dataCentre:{ x:21.4, z:22.7, lift:3.9, ring:7 },
  grid:{ x:-4.5, z:-6.8, lift:1.2, ring:5 },
  fibre:{ x:33.55, z:11.9, lift:.6, ring:2.5 },
  homes:{ x:-22, z:24, lift:1.4, ring:4.5 },
  shops:{ x:-9.5, z:9.1, lift:2.4, ring:4 },
  market:{ x:-11.5, z:25.8, lift:2.6, ring:3 },
  school:{ x:-24.5, z:9.8, lift:2.9, ring:4 },
  clinic:{ x:-11.3, z:17.3, lift:2.2, ring:2.5 }
}
/** Pin position for a hotspot; the energy pin follows the site's dataset generation source. */
export const hotspotAnchor = (id:HotspotId, source:SourceKind):Anchor => id === 'energy' ? ENERGY_ANCHORS[source] : ANCHORS[id]

// Click zones, most specific first. Rects are x0, z0, x1, z1 in world units (see scene/layout.ts).
const ZONES:[HotspotId, Rect][] = [
  ['school', [-28, 7.8, -18.8, 12.2]], ['school', [-27.4, 15.2, -19, 21.2]],
  ['clinic', [-13.8, 15.4, -8.8, 19.2]],
  ['shops', [-14.6, 7.2, -4.4, 10.8]],
  ['market', [-14.2, 23.8, -8.8, 27.8]],
  ['homes', PADS.community],
  ['dataCentre', PADS.dataCentre],
  ['grid', PADS.substation], ['grid', PADS.battery],
  ['energy', PADS.solar], ['energy', PADS.geothermal], ['energy', [-33, -32, -11, -6]]
]
/** Which hotspot (if any) a clicked ground point belongs to. */
export function hotspotAt(x:number, z:number):HotspotId | null {
  if (distanceToPolyline(x, z, FIBRE as XZ[]) < 2) return 'fibre'
  for (const [id, rect] of ZONES) if (insideRect(x, z, rect)) return id
  return null
}

export const benefitById = (id:BenefitId) => BENEFITS.find(benefit => benefit.id === id)!
