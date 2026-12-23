/**
 * Pictures for scenes, made with the picture tool (tools/art) and kept in src/assets/scenes as
 * `<id>.webp`. A scene shows a picture when there is one and plays as before (drawn places and
 * people) when there is not, so code never waits for pictures.
 *
 * Vite gives each file a hashed name under /assets/, which the service worker caches like the
 * rest of the build.
 */

const files = import.meta.glob<string>('../assets/scenes/*.webp', { eager: true, query: '?url', import: 'default' })

/** Picture id (the file name without `.webp`) → its address. */
export const sceneArt: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]),
)

/** The address of a picture, or undefined when it has not been made yet. */
export const artUrl = (id: string | undefined): string | undefined => (id ? sceneArt[id] : undefined)

/** The people-free backdrop of a place (`place-<place>`), if it was made. */
export const placeArt = (place: string): string | undefined => sceneArt[`place-${place}`]

/** The backdrop picture the stage shows (by day `place-<place>-day`, if there is one): the head office's; the subsidiary's desk stays drawn. */
export const backdropArt = (place: string, black: boolean, day = false): string | undefined =>
  black && place === 'desk' ? undefined : ((day ? placeArt(`${place}-day`) : undefined) ?? placeArt(place))

const spriteFiles = import.meta.glob<string>('../assets/sprites/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

/** Standing pictures of people for scenes on a picture backdrop: `<person>-<mood>.webp`. */
export const sprites: Record<string, string> = Object.fromEntries(
  Object.entries(spriteFiles).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]),
)

/** A person's standing picture in a mood (else their usual one), or undefined (then the drawn figure). */
export const spriteUrl = (person: string, mood: string): string | undefined =>
  sprites[`${person}-${mood}`] ?? sprites[`${person}-neutral`]
