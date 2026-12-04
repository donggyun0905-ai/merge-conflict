// isomorphic-git expects Node's Buffer to exist in the browser.
import { Buffer } from 'buffer'

;(globalThis as unknown as { Buffer: typeof Buffer }).Buffer ??= Buffer
