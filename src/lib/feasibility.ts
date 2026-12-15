import type { Feasibility, GateCheck, Site } from '../types/site'

/** Prototype slope screen in degrees (single source for the gate and its explanations). */
export const MAX_SLOPE_DEG = 12

/** Prototype hard gates: screening constraints, not engineering certification. */
export function evaluateFeasibility(site:Site, targetLoadKw:number, maxPopDensity:number):Feasibility {
  const failsPower = site.surplus_kw < targetLoadKw
  const failsSlope = site.slope_deg > MAX_SLOPE_DEG
  const failsDensity = site.population_density_km2 > maxPopDensity
  const reasons = [
    failsPower && `Estimated usable surplus (${site.surplus_kw.toLocaleString()} kW) is below the selected ${targetLoadKw.toLocaleString()} kW IT load.`,
    failsSlope && `Slope (${site.slope_deg}°) exceeds the ${MAX_SLOPE_DEG}° prototype screen.`,
    failsDensity && `Population density (${site.population_density_km2.toLocaleString()} people/km²) exceeds the selected ${maxPopDensity.toLocaleString()} people/km² maximum; this conflicts with the land-buffer constraint.`
  ].filter((reason): reason is string => Boolean(reason))
  const checks:GateCheck[] = [
    { id:'power', label:'Power', measured:site.surplus_kw, limit:targetLoadKw, unit:'kW', rule:'minimum', passes:!failsPower },
    { id:'slope', label:'Slope', measured:site.slope_deg, limit:MAX_SLOPE_DEG, unit:'°', rule:'maximum', passes:!failsSlope },
    { id:'density', label:'Density', measured:site.population_density_km2, limit:maxPopDensity, unit:'people/km²', rule:'maximum', passes:!failsDensity }
  ]
  return { failsPower, failsSlope, failsDensity, passedGates: !failsPower && !failsSlope && !failsDensity, reasons, checks }
}
