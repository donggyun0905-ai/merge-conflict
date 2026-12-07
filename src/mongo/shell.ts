import type { Disk } from '../terminal/fs'
import { Mongo } from './engine'
import type { MongoDump, MongoSession } from './engine'

/** Where the server keeps its data on each disk. */
export const MONGO_DIR = '/var/lib/mongodb'
export const MONGO_DATA = `${MONGO_DIR}/data.json`

/** One server per disk; calls take turns so two windows never interleave. */
const queues = new Map<string, Promise<unknown>>()

/** Open the server on a disk, run `fn`, and save if anything changed. */
export function withMongo<T>(disk: Disk, fn: (m: Mongo) => T | Promise<T>, now?: () => number): Promise<T> {
  const before = queues.get(disk.name) ?? Promise.resolve()
  const run = before.then(async () => {
    const m = new Mongo(now)
    if (await disk.exists(MONGO_DATA)) {
      try {
        m.load(JSON.parse(await disk.readText(MONGO_DATA)) as MongoDump)
      } catch {
        // Unreadable data files start empty, like a fresh dbPath.
      }
    }
    m.expire()
    const out = await fn(m)
    if (m.dirty) {
      await disk.mkdirp(MONGO_DIR)
      await disk.writeText(MONGO_DATA, JSON.stringify(m.dump()))
    }
    return out
  })
  queues.set(
    disk.name,
    run.catch(() => undefined),
  )
  return run
}

/** Run one typed line for a shell connection: mongosh's output as lines. */
export function runMongoLine(disk: Disk, line: string, session: MongoSession): Promise<string[]> {
  if (!line.trim()) return Promise.resolve([])
  return withMongo(disk, (m) => m.run(line, session))
}
