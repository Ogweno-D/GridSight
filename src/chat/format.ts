import { MODE_LABELS, type DashboardSettings } from '../lib/dashboard'
import type { ScoreFactor } from '../types/site'

/** Presentation helpers only; no scoring or feasibility logic lives here. */
export const kw = (value:number) => `${value.toLocaleString()} kW`
export const people = (value:number) => `${value.toLocaleString()} people/km²`
export const percentShare = (share:number) => `${Math.round(share * 100)}%`
export const points = (value:number) => value.toFixed(1)
export const scoreOutOf100 = (score:number) => `${score}/100`
/** Matches the site drawer: whole numbers for derived factors, as-is for jobs and terrain. */
export const factorValue = (factor:ScoreFactor, value:number) => factor === 'topography' ? String(value) : value.toFixed(0)
export const ordinal = (n:number) => `#${n}`
export const plural = (count:number, one:string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
export const listNames = (names:string[]) => names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

const clock = (hour:number) => `${String(hour).padStart(2, '0')}:00`
/** Turns hour indexes into readable ranges, merging a run that wraps past midnight. */
export function hourRanges(hours:number[]):string {
  if (!hours.length) return 'none'
  if (hours.length === 24) return 'all 24 modelled hours'
  const sorted = [...new Set(hours)].sort((a, b) => a - b)
  const runs:[number, number][] = []
  for (const hour of sorted) {
    const last = runs[runs.length - 1]
    if (last && hour === last[1] + 1) last[1] = hour
    else runs.push([hour, hour])
  }
  if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === 23) {
    const tail = runs.pop()!
    runs[0] = [tail[0], runs[0][1]]
  }
  return runs.map(([start, end]) => `${clock(start)}–${clock((end + 1) % 24)}`).join(', ')
}

export const settingsSummary = (settings:DashboardSettings) =>
  `${MODE_LABELS[settings.mode]} · ${kw(settings.targetLoadKw)} IT load · density cap ${people(settings.maxPopDensity)}`
