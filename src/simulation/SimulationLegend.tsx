import { useState } from 'react'
import { FLOW_COLOURS, FLOW_LEGEND, type SwatchStyle } from './palette'

function Swatch({ colour, style }:{ colour:string; style:SwatchStyle }) {
  if (style === 'ring') return <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true"><ellipse cx="13" cy="6" rx="10" ry="4.5" fill="none" stroke={colour} strokeWidth="2"/></svg>
  return <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true">
    <line x1="1" y1="6" x2="25" y2="6" stroke={colour} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={style === 'dashed' ? '6 4' : style === 'dotted' ? '1 4' : undefined} opacity={style === 'solid' ? .45 : 1}/>
    {style === 'solid' && <><circle cx="8" cy="6" r="3" fill={colour}/><circle cx="18" cy="6" r="3" fill={colour}/></>}
  </svg>
}

/** Compact flow legend along the bottom of the scene; collapsed by default on phones so it never hides the infrastructure. */
export default function SimulationLegend() {
  const [open] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 701px)').matches)
  return <details className="sim-legend" open={open}>
    <summary>Energy &amp; data flows <span>· conceptual simulation, not to scale</span></summary>
    <ul>{FLOW_LEGEND.map(entry => <li key={entry.kind}><Swatch colour={FLOW_COLOURS[entry.kind]} style={entry.style}/><span>{entry.label} <small>{entry.detail}</small></span></li>)}</ul>
    <p>Bead density follows the site’s dataset kW. Geometry, routes, distances and animation are illustrative.</p>
  </details>
}
