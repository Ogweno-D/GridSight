// Where everything sits in the diorama (world units are illustrative, not metres). North is -z.
export type XZ = [number, number]
export type Rect = [number, number, number, number] // x0, z0, x1, z1

export const WORLD = { x0:-42, x1:42, z0:-34, z1:34 }

export const PADS = {
  substation:[-6, -8, 6, 0] as Rect,
  battery:[4, 11, 14, 17.5] as Rect,
  dataCentre:[16, 9, 38, 31] as Rect,
  solar:[11, -32, 39, -12.5] as Rect,
  geothermal:[1, -32, 10.5, -19] as Rect,
  community:[-28, 7.5, -4, 32] as Rect
}

export const LAKE = { x:-22, z:-25.5, rx:9, rz:4.8, water:6.0 }
export const DAM = { z:-20.4, x0:-28.5, x1:-15.5, crest:6.95 }
export const POWERHOUSE:XZ = [-22, -9.6]
export const RIVER:XZ[] = [[-22, -7.2], [-24.6, -3], [-28.6, 3], [-31.6, 10], [-34.6, 18], [-36.8, 26], [-38.6, 34.4]]

export const ROADS:{ points:XZ[]; width:number; surface:'tarmac' | 'murram' }[] = [
  { points:[[-42.4, 5.2], [-30, 5], [-15, 5.5], [0, 5.2], [15, 5.4], [30, 5], [42.4, 5.2]], width:2.3, surface:'tarmac' },
  { points:[[1.5, 5.2], [1.5, 0.2]], width:1.4, surface:'murram' },
  { points:[[22, 5.3], [22, 9.4]], width:1.6, surface:'murram' },
  { points:[[30, 5], [30, -12.2]], width:1.3, surface:'murram' },
  { points:[[-18.5, 5.5], [-19, -7.5]], width:1.3, surface:'murram' },
  { points:[[-16, 5.5], [-16, 31.5]], width:1.3, surface:'murram' },
  { points:[[-27.5, 14], [-5, 14]], width:1.2, surface:'murram' },
  { points:[[-26, 22.5], [-6, 22.5]], width:1.2, surface:'murram' }
]

/** Overhead distribution routes (pole positions). The first point is the sending end. */
export const LINES = {
  hydro:[[-21.2, -8.6], [-15.5, -8.8], [-10.5, -7.8], [-6.6, -5.8]] as XZ[],
  solar:[[14.5, -11.4], [10.5, -9.6], [6.6, -6.2]] as XZ[],
  geothermal:[[6, -19.4], [5.2, -14], [4, -8.6]] as XZ[],
  community:[[-6.6, -1.2], [-9.5, 3], [-13.5, 6.8], [-17.6, 9]] as XZ[],
  communityWest:[[-17.6, 9], [-21.5, 12.4], [-24.5, 17.6]] as XZ[],
  communitySouth:[[-17.6, 9], [-14, 19.5], [-11, 26.5]] as XZ[],
  communityEast:[[-17.6, 9], [-10.5, 12.2], [-6.4, 18.6]] as XZ[],
  potential:[[3.4, 0.4], [5.2, 4.4], [7, 8.4]] as XZ[],
  supply:[[7, 8.4], [11.5, 9.2], [15.5, 10.2], [18.6, 11.6]] as XZ[],
  battery:[[7, 8.4], [5.6, 10.6], [5.8, 12.6]] as XZ[]
}
export const JUNCTION:XZ = [7, 8.4]

export const FIBRE:XZ[] = [[31.5, 13.2], [35.6, 10.6], [39.2, 7.6], [42.5, 7.4]]
export const COMMUNITY_HUB:XZ = [-17.6, 9]

/** Story-only spots ("See GridSight in Action"): illustrative props and overlays. Vegetation keeps clear of them. */
export const STORY = {
  column:[8.6, -4.6, 14.6, -0.4] as Rect,
  kiosk:[15.4, 0.8, 20.6, 3.9] as Rect,
  tent:[-3, 21.2, 4, 27.6] as Rect,
  apprentices:[8.6, 17.7, 12.4, 19.6] as Rect
}
export const COLUMN_AT:XZ = [10.6, -2.4]
export const KIOSK_AT:XZ = [18, 2.3]
export const TENT_AT:XZ = [0.5, 24.4]
/** Possible shared-fibre extensions from the campus to the school and the clinic (story only, never committed). */
export const FIBRE_EXTENSION = {
  school:[[19.6, 6.95], [8, 6.85], [-4, 6.8], [-15.2, 6.9], [-18.6, 7.25], [-19.5, 8.2]] as XZ[],
  clinic:[[-15.2, 6.9], [-15.05, 12], [-15.05, 17.3], [-13.5, 17.3]] as XZ[]
}

export function insideRect(x:number, z:number, rect:Rect, margin = 0) {
  return x > rect[0] - margin && x < rect[2] + margin && z > rect[1] - margin && z < rect[3] + margin
}
export function distanceToPolyline(x:number, z:number, points:XZ[]):number {
  let best = Infinity
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1]
    const dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)))
  }
  return best
}
