// Browser pieces the game relies on, for tests that run in Node.
import 'fake-indexeddb/auto'

const data = new Map<string, string>()
globalThis.localStorage = {
  getItem: (key) => data.get(key) ?? null,
  setItem: (key, value) => void data.set(key, String(value)),
  removeItem: (key) => void data.delete(key),
  clear: () => data.clear(),
  key: (i) => [...data.keys()][i] ?? null,
  get length() {
    return data.size
  },
}

const session = new Map<string, string>()
globalThis.sessionStorage = {
  getItem: (key) => session.get(key) ?? null,
  setItem: (key, value) => void session.set(key, String(value)),
  removeItem: (key) => void session.delete(key),
  clear: () => session.clear(),
  key: (i) => [...session.keys()][i] ?? null,
  get length() {
    return session.size
  },
}
