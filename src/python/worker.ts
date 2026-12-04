/// <reference lib="webworker" />
import type { PyodideAPI } from 'pyodide'
import { PYODIDE_CDN, execute } from './execute'
import type { PyRequest } from './execute'

// Pyodide (≈10 MB) comes from the CDN the first time Python runs, then from the browser cache.
const ready: Promise<PyodideAPI> = import(/* @vite-ignore */ `${PYODIDE_CDN}pyodide.mjs`).then(
  (m: { loadPyodide: (o: { indexURL: string }) => Promise<PyodideAPI> }) => m.loadPyodide({ indexURL: PYODIDE_CDN }),
)

ready.then(
  () => self.postMessage({ type: 'ready' }),
  (e: unknown) => self.postMessage({ type: 'load-error', message: String((e as Error)?.message ?? e) }),
)

self.onmessage = async (e: MessageEvent<PyRequest>) => {
  const py = await ready
  try {
    self.postMessage({ type: 'result', result: await execute(py, e.data) })
  } catch (err) {
    self.postMessage({
      type: 'result',
      result: { stdout: '', stderr: String((err as Error)?.message ?? err), exitCode: 1, changed: [] },
    })
  }
}
