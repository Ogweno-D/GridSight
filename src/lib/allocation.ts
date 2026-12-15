import type { SiteResult } from '../types/site'

export interface SiteAllocation { safeAllocatableKw:number; allocatedKw:number; allocationPctOfTotal:number }
export interface FleetAllocation {
  perSite:Record<string,SiteAllocation>
  allocations:{id:string; name:string; allocatedKw:number; pctOfTotal:number}[]
  totalClusterLoadKw:number; maxAllocationPct:number; totalAllocatedKw:number; shortfallKw:number
}

/** Safe headroom a single site can offer without exceeding its off-peak utilisation cap. */
export const safeAllocation=(surplusKw:number, maxAllocationPct:number)=>Math.round(surplusKw*(maxAllocationPct/100))

/**
 * Greedy distribution of the cluster load across the ranked sites, in ranked order.
 * Eligible: slope <= 12°, density <= max, and a positive safe allocation.
 */
export function allocateFleet(ranked:SiteResult[], totalClusterLoadKw:number, maxAllocationPct:number, maxPopDensity:number):FleetAllocation {
  const perSite:Record<string,SiteAllocation>={}
  const allocations:FleetAllocation['allocations']=[]
  let remaining=totalClusterLoadKw
  for (const result of ranked) {
    const site=result.site
    const safe=safeAllocation(site.surplus_kw, maxAllocationPct)
    const eligible=site.slope_deg<=12 && site.population_density_km2<=maxPopDensity && safe>0
    const allocatedKw=eligible ? Math.min(safe, Math.max(0, remaining)) : 0
    remaining-=allocatedKw
    const allocationPctOfTotal=totalClusterLoadKw>0 ? Math.round(allocatedKw/totalClusterLoadKw*100) : 0
    perSite[site.id]={safeAllocatableKw:safe, allocatedKw, allocationPctOfTotal}
    if (allocatedKw>0) allocations.push({id:site.id, name:site.name, allocatedKw, pctOfTotal:allocationPctOfTotal})
  }
  return {perSite, allocations, totalClusterLoadKw, maxAllocationPct, totalAllocatedKw:totalClusterLoadKw-remaining, shortfallKw:remaining}
}
