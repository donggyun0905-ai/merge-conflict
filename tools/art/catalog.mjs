// Reads docs/CUTSCENE_PROMPTS.md into a list of pictures to make.
// Pure functions only (no files, no network) so the tests can run them on the real document.

/** Style blocks are ```text fences whose text starts with a tag like [STYLE]. */
export function parseBlocks(md) {
  const blocks = {}
  for (const m of md.matchAll(/```text\n([\s\S]*?)```/g)) {
    const tag = m[1].match(/^\[([A-Z]+)\]/)
    if (tag) blocks[tag[1]] = m[1].slice(tag[0].length).replace(/\s+/g, ' ').trim()
  }
  return blocks
}

const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim())

const ID = /^[a-z][a-zA-Z0-9-]*$/

/** What a picture is, from its id. Cast ids come from the cast table instead. */
export function kindOf(id) {
  if (id.startsWith('place-')) return 'place'
  if (id.startsWith('wp-')) return 'wallpaper'
  if (id.startsWith('sprite-')) return 'sprite'
  return 'scene'
}

/** Reward pictures get the [SPECIAL] block: bond 100 and the special CGs. */
export const isSpecial = (id) => /^bond-.*-100$/.test(id) || id.startsWith('special-')

/**
 * Every table row whose first cell is an id becomes an entry. The prompt is the last cell.
 * The table under the "캐릭터" heading is the cast: id · Korean name · words to look for · looks.
 */
export function parseCatalog(md) {
  const cast = []
  const entries = []
  let section = ''
  let group = ''
  for (const line of md.split('\n')) {
    const h2 = line.match(/^## (.+)/)
    if (h2) {
      section = h2[1]
      group = h2[1].replace(/^\d+\.\s*/, '')
      continue
    }
    const h3 = line.match(/^### (.+)/)
    if (h3) {
      group = h3[1].replace(/^[\d-]+\.\s*/, '')
      continue
    }
    if (!line.startsWith('|')) continue
    const c = cells(line)
    // Skip header rows (`| id | … |`) and anything that is not an id.
    if (c[0] === 'id' || !ID.test(c[0]) || c.length < 2) continue
    if (section.includes('캐릭터')) {
      cast.push({ id: c[0], name: c[1], alias: c[2], desc: c[c.length - 1], kind: 'cast', group: '캐릭터 시트' })
    } else {
      entries.push({ id: c[0], kind: kindOf(c[0]), group, prompt: c[c.length - 1], special: isSpecial(c[0]) })
    }
  }
  return { blocks: parseBlocks(md), cast, entries }
}

/** Cast members a prompt names, in the order they first appear. */
export function castIn(prompt, cast) {
  return cast
    .map((p) => ({ p, at: prompt.search(new RegExp(`\\b${p.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.p)
}

/** Where a picked picture goes in the repository, and its size. */
export function targetOf(item) {
  if (item.kind === 'cast') return { file: `tools/art/refs/${item.id}.webp`, width: 768, height: 1024, maxKB: 150 }
  if (item.kind === 'wallpaper')
    return { file: `src/assets/wallpapers/${item.id}.webp`, width: 1920, height: 1080, maxKB: 350 }
  // Standing people: the magenta background is cut out (engine.mjs), `sprite-angel-smile` → angel-smile.webp.
  if (item.kind === 'sprite')
    return {
      file: `src/assets/sprites/${item.id.slice('sprite-'.length)}.webp`,
      width: 800,
      height: 1200,
      maxKB: 160,
      cutout: true,
    }
  return { file: `src/assets/scenes/${item.id}.webp`, width: 1600, height: 900, maxKB: 250 }
}

/**
 * The text and reference pictures to send for one item.
 * Returns { text, refs: cast ids whose sheets go along, aspect }.
 */
export function buildPrompt(catalog, id) {
  const { blocks, cast } = catalog
  const item = findItem(catalog, id)
  if (!item) throw new Error(`없는 그림 id: ${id}`)
  const parts = [blocks.STYLE]
  if (item.kind === 'cast') {
    parts.push(blocks.SHEET, `${item.alias}: ${item.desc}`)
    return { item, text: parts.join('\n\n'), refs: [], aspect: '3:4' }
  }
  if (item.kind === 'place') {
    parts.push(blocks.PLACE, item.prompt)
    return { item, text: parts.join('\n\n'), refs: [], aspect: '16:9' }
  }
  if (item.kind === 'wallpaper') {
    parts.push(blocks.WALLPAPER, item.prompt)
    return { item, text: parts.join('\n\n'), refs: [], aspect: '16:9' }
  }
  if (item.kind === 'sprite') {
    const who = castIn(item.prompt, cast)
    parts.push(
      blocks.SPRITE,
      'Character (the attached reference image; match the face, hair and clothes exactly):\n' +
        who.map((p) => `- ${p.alias}: ${p.desc}`).join('\n'),
      `Expression: ${item.prompt}`,
    )
    return { item, text: parts.join('\n\n'), refs: who.map((p) => p.id), aspect: '2:3' }
  }
  if (item.special) parts.push(blocks.SPECIAL)
  parts.push(blocks.PLAYER)
  const people = castIn(item.prompt, cast)
  if (people.length) {
    parts.push(
      'Characters (the attached reference images are, in order: ' +
        people.map((p) => p.alias).join(', ') +
        '; match their faces, hair and clothes exactly):\n' +
        people.map((p) => `- ${p.alias}: ${p.desc}`).join('\n'),
    )
  }
  parts.push(`Scene: ${item.prompt}`)
  return { item, text: parts.join('\n\n'), refs: people.map((p) => p.id), aspect: '16:9' }
}

export function findItem(catalog, id) {
  return catalog.cast.find((c) => c.id === id) ?? catalog.entries.find((e) => e.id === id)
}

export const allItems = (catalog) => [...catalog.cast, ...catalog.entries]
