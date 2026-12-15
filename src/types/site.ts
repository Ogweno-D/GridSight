export type Confidence = 'Confirmed' | 'Modelled' | 'Pending verification' | 'Illustrative'
export type Mode = 'surplus' | 'new_investment'
export interface Site { id:string; name:string; county:string; lat:number; lng:number; elevation_m:number; slope_deg:number; population_density_km2:number; generation_kw:number; surplus_kw:number; renewable_pct:number; fibre_km:number; community_demand_kw:number; local_jobs_potential:number; unserved_grid_score:number; rationing_frequency_score:number; untapped_resource_score:number; confidence:Confidence; badges?:{generation:Confidence;surplus:Confidence;fibre:Confidence;note?:string}; profile:number[]; modeFit:{surplus:number;new_investment:number} }
export interface Weights { renewable:number; neglect:number; jobs:number; infrastructure:number; topography:number }
export interface Feasibility { failsPower:boolean; failsSlope:boolean; failsDensity:boolean; passedGates:boolean; reasons:string[] }
export interface SiteResult { site:Site; renewable:number; neglect:number; jobs:number; infrastructure:number; topography:number; density:number; score:number; feasible:boolean; reason:string; feasibility:Feasibility }
