import { Box, RotateCcw } from 'lucide-react'
import type { Ref } from 'react'
import { TARGET_LOAD_CONTROL } from '../lib/dashboard'
import { PUE } from '../lib/scoring'
import type { Site } from '../types/site'
import { SOURCE_LABELS, formatKw, hourLabel, type LayerToggles, type SimulationModel, type SourceKind, type SourceToggles } from './model'

interface Props {
  headingRef:Ref<HTMLHeadingElement>
  sites:Site[]
  model:SimulationModel
  siteId:string; onSite(id:string):void
  itLoadKw:number; onLoad(kw:number):void
  hour:number; onHour(hour:number):void
  sources:SourceToggles; onSources(next:SourceToggles):void
  layers:LayerToggles; onLayers(next:LayerToggles):void
  onReset():void
}

function Switch({ label, detail, checked, onChange }:{ label:string; detail?:string; checked:boolean; onChange(value:boolean):void }) {
  return <label className="sim-switch">
    <input type="checkbox" role="switch" checked={checked} onChange={event => onChange(event.target.checked)}/>
    <span className="sim-switch-track" aria-hidden="true"/>
    <span className="sim-switch-text">{label}{detail && <small>{detail}</small>}</span>
  </label>
}

export default function SimulationControls(props:Props) {
  const { model, sources, layers } = props
  const short = model.site.name.split(' ')[0]
  const sourceDetail = (kind:SourceKind) => kind === model.source ? `${short}’s modelled profile` : `Illustrative · not in ${short}’s profile`
  const kinds:SourceKind[] = model.source === 'geothermal' ? ['solar', 'hydro', 'geothermal'] : ['solar', 'hydro']
  return <div className="sim-controls">
    <h2 ref={props.headingRef} tabIndex={-1}><Box size={17} aria-hidden="true"/> 3D simulation</h2>
    <p className="sim-intro">Opened with the dashboard’s settings. Changes here don’t alter the dashboard.</p>

    <label className="sim-field">Site
      <select value={props.siteId} onChange={event => props.onSite(event.target.value)}>
        {props.sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
      </select>
      <small>{model.site.county} · {SOURCE_LABELS[model.source].toLowerCase()} profile · {model.site.confidence.toLowerCase()} data</small>
    </label>

    <label className="sim-field">Compute demand (IT load) <strong>{formatKw(props.itLoadKw)}</strong>
      <input type="range" aria-label="Compute demand (kW)" min={TARGET_LOAD_CONTROL.min} max={TARGET_LOAD_CONTROL.max} step={TARGET_LOAD_CONTROL.step} value={props.itLoadKw} onChange={event => props.onLoad(+event.target.value)}/>
    </label>
    <div className="demand">Facility demand <b>{formatKw(model.facilityKw)}</b><small>IT load × PUE {PUE}; power gate uses the IT load</small></div>

    <label className="sim-field">Time of day <strong>{hourLabel(props.hour)}</strong>
      <input type="range" aria-label="Time of day (hour)" aria-valuetext={hourLabel(props.hour)} min={0} max={23} step={1} value={props.hour} onChange={event => props.onHour(+event.target.value)}/>
      <small>Moves the sun and reads the site’s hourly profile</small>
    </label>

    <fieldset className="sim-group"><legend>Generation</legend>
      {kinds.map(kind => <Switch key={kind} label={`${SOURCE_LABELS[kind]} generation`} detail={sourceDetail(kind)} checked={sources[kind]} onChange={value => props.onSources({ ...sources, [kind]:value })}/>)}
    </fieldset>
    <fieldset className="sim-group"><legend>Layers</legend>
      <Switch label="Battery storage" detail="Illustrative · no storage data" checked={layers.battery} onChange={value => props.onLayers({ ...layers, battery:value })}/>
      <Switch label="Community demand" detail="Hides it in the scene only" checked={layers.community} onChange={value => props.onLayers({ ...layers, community:value })}/>
      <Switch label="Scene labels" checked={layers.labels} onChange={value => props.onLayers({ ...layers, labels:value })}/>
      <Switch label="Community Impact" detail="Benefits panel, clickable pins, illustrative people" checked={layers.impact} onChange={value => props.onLayers({ ...layers, impact:value })}/>
    </fieldset>

    <button type="button" className="sim-button sim-reset" onClick={props.onReset}><RotateCcw size={14} aria-hidden="true"/> Reset simulation</button>
  </div>
}
