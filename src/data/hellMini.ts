import type { StaffId } from './staff'

/**
 * Where each small portrait (`src/assets/hell/mini-<id>.webp`, the standing picture made small) goes in
 * a figure's 100×230 box, so everyone's head is the same size and in the middle. The pictures end
 * at the waist: `hem` is how wide they are there, and `coat` the colour the drawn coat goes on with.
 */
export interface MiniFit {
  x: number
  w: number
  h: number
  hem: [number, number]
  coat: string
}

/** Only those with a desk on the subsidiary's floor (officeLife.ts `blackFloorPeople`). */
export const hellMini: Partial<Record<StaffId, MiniFit>> = {
  angel: { x: 6.5, w: 86.7, h: 113.9, hem: [6.5, 93.1], coat: '#18181c' },
  park: { x: 2.1, w: 95.4, h: 126.5, hem: [2.3, 94.4], coat: '#200a11' },
  seojun: { x: 9.2, w: 83.5, h: 136.7, hem: [19.0, 83.0], coat: '#110808' },
  sungho: { x: 7.7, w: 107.1, h: 139.5, hem: [33.7, 86.6], coat: '#282528' },
  yuna: { x: -1.3, w: 102.1, h: 157.1, hem: [19.8, 81.5], coat: '#1c1718' },
}
