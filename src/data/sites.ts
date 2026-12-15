export type Site = {
  id: string; name: string; county: string; lat: number; lng: number; elevation_m: number; slope_deg: number;
  generation_kw: number; surplus_kw: number; fibre_km: number; renewable_pct: number;
  unserved_grid_score: number; rationing_frequency_score: number; untapped_resource_score: number; local_jobs_potential: number;
  status: "Confirmed" | "Modelled"; source: string;
};

export const sites: Site[] = [
  { id:"gitugu", name:"Gitugu Mini-Grid", county:"Mathioya, Murang'a", lat:-0.6845,lng:36.9321,elevation_m:1680,slope_deg:6,generation_kw:638,surplus_kw:420,fibre_km:4.5,renewable_pct:100,unserved_grid_score:88,rationing_frequency_score:75,untapped_resource_score:92,local_jobs_potential:85,status:"Modelled",source:"Hydro 533 kW supplied; solar ~105 kW awaiting confirmation; surplus modelled." },
  { id:"ruiru",name:"Ruiru Peri-Urban Hub",county:"Kiambu",lat:-1.147,lng:36.96,elevation_m:1510,slope_deg:4,generation_kw:980,surplus_kw:360,fibre_km:2.2,renewable_pct:62,unserved_grid_score:38,rationing_frequency_score:34,untapped_resource_score:44,local_jobs_potential:78,status:"Modelled",source:"Illustrative screening values—verify supply and interconnection." },
  { id:"nanyuki",name:"Nanyuki Highland Micro-Grid",county:"Laikipia",lat:0.01,lng:37.07,elevation_m:1940,slope_deg:8,generation_kw:780,surplus_kw:480,fibre_km:8.1,renewable_pct:91,unserved_grid_score:69,rationing_frequency_score:58,untapped_resource_score:73,local_jobs_potential:74,status:"Modelled",source:"Illustrative screening values—verify supply and interconnection." },
  { id:"lodwar",name:"Lodwar KOSAP Solar Hub",county:"Turkana",lat:3.12,lng:35.6,elevation_m:515,slope_deg:3,generation_kw:1500,surplus_kw:780,fibre_km:31,renewable_pct:96,unserved_grid_score:94,rationing_frequency_score:90,untapped_resource_score:89,local_jobs_potential:91,status:"Modelled",source:"Illustrative screening values; solar variability, fibre and storage need validation." },
  { id:"kericho",name:"Kericho Small-Hydro & Tea Belt",county:"Kericho",lat:-0.37,lng:35.28,elevation_m:2020,slope_deg:14,generation_kw:1100,surplus_kw:620,fibre_km:9,renewable_pct:89,unserved_grid_score:55,rationing_frequency_score:49,untapped_resource_score:63,local_jobs_potential:82,status:"Modelled",source:"Illustrative screening values; slope exceeds prototype gate." },
  { id:"olkaria",name:"Olkaria Geothermal Edge Zone",county:"Nakuru",lat:-0.9,lng:36.31,elevation_m:1900,slope_deg:7,generation_kw:2400,surplus_kw:1300,fibre_km:5.8,renewable_pct:93,unserved_grid_score:42,rationing_frequency_score:30,untapped_resource_score:50,local_jobs_potential:68,status:"Modelled",source:"Illustrative screening values—contracted geothermal availability must be confirmed." }
];
