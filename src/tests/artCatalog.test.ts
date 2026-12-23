import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { allItems, buildPrompt, castIn, parseCatalog, targetOf } from '../../tools/art/catalog.mjs'
import { blackCast } from '../data/blackCast'
import { staff } from '../data/staff'

// The picture tool reads docs/CUTSCENE_PROMPTS.md as its catalog: check the document stays readable.
const catalog = parseCatalog(readFileSync('docs/CUTSCENE_PROMPTS.md', 'utf8'))

describe('그림 목록 (CUTSCENE_PROMPTS.md)', () => {
  it('has every style block the tool needs', () => {
    for (const tag of ['STYLE', 'PLAYER', 'SPECIAL', 'PLACE', 'WALLPAPER', 'SHEET', 'SPRITE'])
      expect(catalog.blocks[tag], tag).toBeTruthy()
  })

  it('has the 14 head-office people and 4 of the hell company, each with a reference sheet', () => {
    expect(catalog.cast).toHaveLength(18)
    for (const c of catalog.cast) expect(existsSync(`tools/art/refs/${c.id}.webp`), c.id).toBe(true)
    // Korean names match the game's staff lists.
    const names = new Set([...staff.map((s) => s.name), ...Object.values(blackCast).map((p) => p?.name)])
    for (const c of catalog.cast) expect(names.has(c.name), c.name).toBe(true)
  })

  it('keeps ids unique and prompts non-empty', () => {
    const ids = allItems(catalog).map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const e of catalog.entries) expect(e.prompt.length, e.id).toBeGreaterThan(20)
    expect(catalog.entries.some((e) => e.id === 'id')).toBe(false)
  })

  it('only the CTO wears glasses', () => {
    const withGlasses = catalog.cast.filter((c) => /glasses/.test(c.desc) && !/no glasses/.test(c.desc))
    expect(withGlasses.map((c) => c.id)).toEqual(['baek'])
  })

  it('finds the people a scene names, by their full words', () => {
    const ids = (prompt: string) => castIn(prompt, catalog.cast).map((c) => c.id)
    expect(ids('Team lead Han hands a badge, Seojun clapping')).toEqual(['han', 'seojun'])
    // "Han river" is a place, not 한결.
    expect(ids('Dawn by the Han river, Haneul waves')).toEqual(['haneul'])
  })

  it('every scene with people sends their sheets, and rewards get the special block', () => {
    const p = buildPrompt(catalog, 'bond-angel-100')
    expect(p.refs).toEqual(['han'])
    expect(p.text).toContain(catalog.blocks.SPECIAL)
    const g = buildPrompt(catalog, 'contest-win')
    expect(g.refs).toHaveLength(5)
    expect(g.text).not.toContain(catalog.blocks.SPECIAL)
    // Every 인연 100 scene names its person.
    for (const e of catalog.entries.filter((x) => x.id.startsWith('bond-')))
      expect(buildPrompt(catalog, e.id).refs.length, e.id).toBeGreaterThan(0)
  })

  it('puts pictures where the game will look for them', () => {
    expect(targetOf(catalog.entries.find((e) => e.id === 'place-rooftop')!).file).toBe(
      'src/assets/scenes/place-rooftop.webp',
    )
    expect(targetOf(catalog.entries.find((e) => e.id === 'wp-jeju')!).file).toBe('src/assets/wallpapers/wp-jeju.webp')
    expect(targetOf(catalog.cast[0]).file).toBe('tools/art/refs/baek.webp')
  })

  it('standing pictures: one person with their sheet, cut out into src/assets/sprites under the game id', () => {
    const sprites = catalog.entries.filter((e) => e.kind === 'sprite')
    expect(sprites).toHaveLength(26)
    const ids = new Set(staff.map((s) => s.id))
    for (const e of sprites) {
      const t = targetOf(e)
      expect(t.cutout, e.id).toBe(true)
      const [person, mood] = t.file.replace('src/assets/sprites/', '').replace('.webp', '').split('-')
      expect(ids.has(person as (typeof staff)[number]['id']), e.id).toBe(true)
      expect(['neutral', 'smile']).toContain(mood)
      const p = buildPrompt(catalog, e.id)
      expect(p.refs, e.id).toHaveLength(1)
      expect(p.aspect).toBe('2:3')
      expect(p.text).toContain(catalog.blocks.SPRITE)
    }
    expect(buildPrompt(catalog, 'sprite-angel-smile').refs).toEqual(['han'])
  })
})
