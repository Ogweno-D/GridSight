export type Confidence = 'Confirmed' | 'Modelled' | 'Pending verification' | 'Illustrative'
export type Mode = 'surplus' | 'investment'
export interface Site { id:string; name:string; county:string; lat:number; lng:number; elevation_m:number; slope_deg:number; population_density_km2:number; generation_kw:number; surplus_kw:number; renewable_pct:number; fibre_km:number; community_demand_kw:number; local_jobs_potential:number; unserved_grid_score:number; rationing_frequency_score:number; untapped_resource_score:number; confidence:Confidence; profile:number[]; modeFit:{surplus:number;investment:number} }
export interface Weights { renewable:number; neglect:number; jobs:number; infrastructure:number; topography:number }
export type ScoreFactor = keyof Weights
export type GateId = 'power' | 'slope' | 'density'
/** One hard gate as evaluated by the engine. `rule: 'minimum'` means `measured` must reach `limit`; `'maximum'` means it must not exceed it. */
export interface GateCheck { id:GateId; label:string; measured:number; limit:number; unit:string; rule:'minimum'|'maximum'; passes:boolean }
export interface Feasibility { failsPower:boolean; failsSlope:boolean; failsDensity:boolean; passedGates:boolean; reasons:string[]; checks:GateCheck[] }
/** How the composite score was built: normalised weight shares, weighted points per factor, their sum, and the lens-fit percentage applied. */
export interface ScoreBreakdown { shares:Weights; contributions:Weights; blended:number; lens:Mode; lensFit:number }
export interface SiteResult { site:Site; renewable:number; neglect:number; jobs:number; infrastructure:number; topography:number; density:number; score:number; feasible:boolean; reason:string; feasibility:Feasibility; breakdown:ScoreBreakdown }
