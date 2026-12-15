import type { FleetAllocation } from './allocation'
import type { SiteResult, Weights } from '../types/site'

/**
 * Deterministic, local answer engine for the Consultant Copilot. No network calls.
 * Keyword routing order: data → licensing → economics → comparison → default.
 */
export function answerConsultantQuery(
  query:string,
  selectedSite:SiteResult|undefined,
  rankedSites:SiteResult[],
  weights:Weights,
  totalClusterLoadKw:number,
  maxAllocationPct:number,
  fleet:FleetAllocation
):string {
  if (!selectedSite) return 'No site is selected. Pick a site on the map or in the shortlist, then ask again.'
  const q=query.toLowerCase()
  const has=(words:string[])=>words.some(word=>q.includes(word))
  const site=selectedSite.site
  const alloc=fleet.perSite[site.id]
  const allocatedKw=alloc?.allocatedKw??0
  const allocPct=alloc?.allocationPctOfTotal??0
  const rank=rankedSites.findIndex(result=>result.site.id===site.id)+1

  if (has(['data','privacy','bank','hospital','restricted','sovereign','health','financial'])) {
    return `Kenya restricts cross-border movement of personal financial and health data. Regulated workloads from banks, insurers and hospitals therefore need to be processed on domestic inference compute. ${site.name} can host that on-site inference: its ${site.surplus_kw.toLocaleString()} kW surplus can serve a local cluster without moving records offshore. Confirm the exact data-protection obligations with counsel before any deployment.`
  }

  if (has(['licence','license','epra','grid','regulation','connect'])) {
    return `Pairing an embedded producer with a grid-linked compute node falls under interconnected mini-grid licensing and distributor arrangements. These rules are evolving under EPRA, so treat ${site.name}'s licensing path as open until it is confirmed with EPRA and the local distributor. On the current screen, the site ${selectedSite.feasible ? 'passes' : 'does not pass'} the power, slope and density gates.`
  }

  if (has(['community','cost','hydrobox','gitugu','jobs','roi'])) {
    const anchor=allocatedKw>0
      ? `The allocated ${allocatedKw.toLocaleString()} kW anchor load (${allocPct}% of the ${totalClusterLoadKw.toLocaleString()} kW cluster) gives the producer a predictable buyer, which supports mini-grid revenue and can help co-fund household connections.`
      : `${site.name} is not allocated in the ${totalClusterLoadKw.toLocaleString()} kW cluster at the current ${maxAllocationPct}% cap, so it does not yet provide an anchor load.`
    return `The Hydrobox + Gridless precedent at Gitugu (Murang'a) shows a small hydro mini-grid can run alongside community supply. For ${site.name}: ${anchor} Local jobs potential is ${site.local_jobs_potential}, and community demand is ${site.community_demand_kw.toLocaleString()} kW.`
  }

  if (has(['why','rank','compare','fleet','distribute','split'])) {
    const factors:[string,number][]=[['renewable surplus',selectedSite.renewable],['energy need',selectedSite.neglect],['jobs',selectedSite.jobs],['infrastructure',selectedSite.infrastructure],['topography',selectedSite.topography]]
    const strongest=factors.reduce((a,b)=>b[1]>a[1]?b:a)[0]
    const weakest=factors.reduce((a,b)=>b[1]<a[1]?b:a)[0]
    const split=fleet.allocations.length
      ? fleet.allocations.slice(0,4).map(a=>`${a.name} ${a.allocatedKw} kW (${a.pctOfTotal}%)`).join(' + ')
      : 'no eligible sites at the current caps'
    return `${site.name} ranks #${rank} of ${rankedSites.length} with a score of ${selectedSite.score}/100 under the current weights (renewable ${weights.renewable}%, need ${weights.neglect}%, jobs ${weights.jobs}%, infrastructure ${weights.infrastructure}%, topography ${weights.topography}%). Its strongest factor is ${strongest} and its weakest is ${weakest}. The ${totalClusterLoadKw.toLocaleString()} kW cluster is split at the ${maxAllocationPct}% safety cap as: ${split}.`
  }

  return `${site.name}: surplus ${site.surplus_kw.toLocaleString()} kW, elevation ${site.elevation_m.toLocaleString()} m, density ${site.population_density_km2.toLocaleString()} /km², fibre ${site.fibre_km} km. Ask about data rules, EPRA licensing, community ROI, or how the fleet load is split.`
}
