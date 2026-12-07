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
