// Minimal hash routing: the dashboard stays at "#/" (or no hash) and the 3D simulation lives at "#/simulation".
// Kept free of three.js so the dashboard bundle only pulls the simulation chunk when the route is opened.
import { useSyncExternalStore } from 'react'

export type Route = 'dashboard' | 'simulation'
export const SIMULATION_HREF = '#/simulation'
export const DASHBOARD_HREF = '#/'

const read = ():Route => window.location.hash.replace(/\/+$/, '') === SIMULATION_HREF ? 'simulation' : 'dashboard'
const subscribe = (onChange:() => void) => { window.addEventListener('hashchange', onChange); return () => window.removeEventListener('hashchange', onChange) }

export const useRoute = ():Route => useSyncExternalStore(subscribe, read, () => 'dashboard')
