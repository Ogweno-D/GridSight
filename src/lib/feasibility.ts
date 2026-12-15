import type { Feasibility, Site } from '../types/site'

/** Prototype hard gates: screening constraints, not engineering certification. */
export function evaluateFeasibility(site:Site, targetLoadKw:number, maxPopDensity:number):Feasibility {
  const failsPower = site.surplus_kw < targetLoadKw
  const failsSlope = site.slope_deg > 12
  const failsDensity = site.population_density_km2 > maxPopDensity
  const reasons = [
    failsPower && `Estimated usable surplus (${site.surplus_kw.toLocaleString()} kW) is below the selected ${targetLoadKw.toLocaleString()} kW IT load.`,
    failsSlope && `Slope (${site.slope_deg}°) exceeds the 12° prototype screen.`,
    failsDensity && `Population density (${site.population_density_km2.toLocaleString()} people/km²) exceeds the selected ${maxPopDensity.toLocaleString()} people/km² maximum; this conflicts with the land-buffer constraint.`
  ].filter((reason): reason is string => Boolean(reason))
  return { failsPower, failsSlope, failsDensity, passedGates: !failsPower && !failsSlope && !failsDensity, reasons }
}
