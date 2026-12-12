import type { Disk } from '../terminal/fs'
import { withKafka } from './engine'

/**
 * A topic for practising Structured Streaming (docs/GAPS_PLAN.md G-6b): fine-dust readings from three
 * stations, one a minute from 09:00 to 09:29, as JSON with the event time in `ts`. A few readings from
 * 08:4x arrive at the very end (a station's network was down and it sent its backlog late), so a
 * query with a watermark drops them and one without keeps them.
 */
export const DUST_TOPIC = 'dust-readings'
export const DUST_STATIONS = ['jongno', 'gangnam', 'mapo']
export const DUST_DAY = '2026-03-06'
/** The late readings: [station, minute after 08:00, pm10]. */
export const DUST_LATE: [string, number, number][] = [
  ['mapo', 41, 88],
  ['mapo', 43, 91],
  ['mapo', 47, 95],
]

const pad = (n: number) => String(n).padStart(2, '0')
const at = (h: number, m: number) => `${DUST_DAY} ${pad(h)}:${pad(m)}:00`

/** pm10 at a station and minute: a steady pattern so tests and missions can work out the answer. */
export const dustPm10 = (station: number, minute: number) => 30 + station * 10 + (minute % 7) * 3

export function dustRecords() {
  const out: { key: string; value: string }[] = []
  for (let m = 0; m < 30; m++)
    for (const [i, station] of DUST_STATIONS.entries())
      out.push({ key: station, value: JSON.stringify({ station, pm10: dustPm10(i, m), ts: at(9, m) }) })
  for (const [station, m, pm10] of DUST_LATE)
    out.push({ key: station, value: JSON.stringify({ station, pm10, ts: at(8, m) }) })
  return out
}

/** Make the topic (3 partitions) and fill it once. */
export async function seedDust(disk: Disk) {
  await withKafka(disk, (k) => {
    if (k.topicNames().includes(DUST_TOPIC)) return
    k.createTopic(DUST_TOPIC, 3, 3, { 'retention.ms': '-1' })
    k.produce(DUST_TOPIC, dustRecords())
  })
}
