import type { Site } from "../data/sites";
export type Weights = { renewable:number; neglect:number; jobs:number; infra:number; topo:number };
export type Score = { composite:number; renewable:number; neglect:number; jobs:number; infra:number; topo:number; feasible:boolean; gates:string[] };
export const scoreSite = (site:Site, facilityKw:number, weights:Weights):Score => {
  const renewable=Math.min(100,site.renewable_pct*.6+(site.surplus_kw/facilityKw)*20);
  const neglect=Math.min(100,site.unserved_grid_score*.4+site.rationing_frequency_score*.3+site.untapped_resource_score*.3);
  const jobs=site.local_jobs_potential, infra=Math.max(0,100-site.fibre_km*4), topo=Math.max(0,100-site.slope_deg*5+(site.elevation_m>1500?15:0));
  const total=Object.values(weights).reduce((a,b)=>a+b,0)||1;
  const composite=(renewable*weights.renewable+neglect*weights.neglect+jobs*weights.jobs+infra*weights.infra+topo*weights.topo)/total;
  const gates=[...(site.surplus_kw<facilityKw?[`Surplus ${site.surplus_kw} kW is below ${facilityKw} kW facility demand`]:[]),...(site.slope_deg>12?[`Slope ${site.slope_deg}° exceeds the 12° development gate`]:[])];
  return {composite,renewable,neglect,jobs,infra,topo,feasible:!gates.length,gates};
};
