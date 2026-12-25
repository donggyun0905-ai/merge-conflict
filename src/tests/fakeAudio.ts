/** A stand-in for Web Audio that records what gets scheduled (Node has no AudioContext). */

export interface Call {
  kind: 'set' | 'exp' | 'target' | 'start' | 'stop'
  value?: number
  time: number
  /** For start: the oscillator's frequency set last (Hz). */
  freq?: number
}
export const calls: Call[] = []
export const audit = { nodes: 0 }

export class FakeParam {
  value = 1
  last = 0
  setValueAtTime(value: number, time: number) {
    this.last = value
    calls.push({ kind: 'set', value, time })
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    calls.push({ kind: 'exp', value, time })
  }
  linearRampToValueAtTime(value: number, time: number) {
    calls.push({ kind: 'exp', value, time })
  }
  setTargetAtTime(value: number, time: number) {
    this.last = value
    calls.push({ kind: 'target', value, time })
  }
}
export class FakeNode {
  gain = new FakeParam()
  frequency = new FakeParam()
  Q = new FakeParam()
  delayTime = new FakeParam()
  threshold = new FakeParam()
  knee = new FakeParam()
  ratio = new FakeParam()
  attack = new FakeParam()
  release = new FakeParam()
  loop = false
  type = ''
  buffer: unknown = null
  constructor() {
    audit.nodes++
  }
  connect<T>(n: T) {
    return n
  }
  disconnect() {}
  start(time: number) {
    calls.push({ kind: 'start', time, freq: this.frequency.last || undefined })
  }
  stop(time: number) {
    calls.push({ kind: 'stop', time })
  }
}
/** Every fake context made, newest last. */
export const contexts: FakeContext[] = []

export class FakeContext {
  constructor() {
    contexts.push(this)
  }
  state = 'running'
  currentTime = 10
  sampleRate = 8000
  destination = new FakeNode()
  createGain = () => new FakeNode()
  createDelay = () => new FakeNode()
  createDynamicsCompressor = () => new FakeNode()
  createOscillator = () => new FakeNode()
  createBiquadFilter = () => new FakeNode()
  createBufferSource = () => new FakeNode()
  createBuffer = (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
  resume = async () => {}
  suspend = async () => {}
  close = async () => {}
}

/** Make `new AudioContext()` give a fake; `last()` is the one it made last. */
export function installFakeAudio(): { last: () => FakeContext | null } {
  ;(globalThis as { AudioContext?: unknown }).AudioContext = FakeContext
  return { last: () => contexts.at(-1) ?? null }
}
export function removeFakeAudio() {
  delete (globalThis as { AudioContext?: unknown }).AudioContext
}
export function clearCalls() {
  calls.length = 0
  audit.nodes = 0
}
