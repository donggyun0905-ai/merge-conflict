export type Kind = 'cast' | 'place' | 'scene' | 'wallpaper' | 'sprite'

export interface CastMember {
  id: string
  name: string
  alias: string
  desc: string
  kind: 'cast'
  group: string
}

export interface Entry {
  id: string
  kind: Exclude<Kind, 'cast'>
  group: string
  prompt: string
  special: boolean
}

export type Item = CastMember | Entry

export interface Catalog {
  blocks: Record<string, string>
  cast: CastMember[]
  entries: Entry[]
}

export function parseBlocks(md: string): Record<string, string>
export function kindOf(id: string): Exclude<Kind, 'cast'>
export function isSpecial(id: string): boolean
export function parseCatalog(md: string): Catalog
export function castIn(prompt: string, cast: CastMember[]): CastMember[]
export function targetOf(item: Item): {
  file: string
  width: number
  height: number
  maxKB: number
  cutout?: boolean
}
export function buildPrompt(catalog: Catalog, id: string): { item: Item; text: string; refs: string[]; aspect: string }
export function findItem(catalog: Catalog, id: string): Item | undefined
export function allItems(catalog: Catalog): Item[]
