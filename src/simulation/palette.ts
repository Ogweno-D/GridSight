// Colours and legend copy shared by the 3D scene and the React panels (no three.js import, so panels stay light).
// Flow hues were checked with the dataviz palette validator: no 5-hue set clears every colour-vision pair, so each
// flow also has its own route, line style (solid / dashed / dotted) and in-scene label. Bar colours are the dark-band
// steps of the same hues and pass the adjacent-pair checks on the panel surface.
export const FLOW_COLOURS = {
  generation:'#33d49a',
  potential:'#33d49a',
  community:'#e2a94f',
  supply:'#9d7bff',
  battery:'#38bdf8',
  fibre:'#f472b6',
  shortfall:'#e15f57'
} as const
export type FlowKind = keyof typeof FLOW_COLOURS

export const BAR_COLOURS = { community:'#c08528', supply:'#8f72f2', remaining:'#20b07e', notCounted:'#3a4a53' } as const

export type SwatchStyle = 'solid' | 'dashed' | 'dotted' | 'ring'
export interface LegendEntry { kind:FlowKind; label:string; detail:string; style:SwatchStyle }
export const FLOW_LEGEND:LegendEntry[] = [
  { kind:'generation', label:'Renewable generation', detail:'Source → substation', style:'solid' },
  { kind:'community', label:'Community demand', detail:'Served first', style:'solid' },
  { kind:'potential', label:'Potential surplus', detail:'Not guaranteed', style:'dashed' },
  { kind:'supply', label:'Compute supply', detail:'Up to the potential surplus', style:'solid' },
  { kind:'battery', label:'Battery charge / discharge', detail:'Illustrative', style:'solid' },
  { kind:'fibre', label:'Fibre data traffic', detail:'Illustrative', style:'dotted' },
  { kind:'shortfall', label:'Shortfall', detail:'Load exceeds potential surplus', style:'ring' }
]

/** 0 at night, 1 in full daylight. Shared so the scene lighting and the panel's day/night styling agree. */
export function daylight(hour:number):number {
  const sun = Math.sin(Math.PI * (hour - 6) / 12)
  return Math.max(0, Math.min(1, sun * 2.2 + 0.15))
}
