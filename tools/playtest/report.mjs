#!/usr/bin/env node
// 플레이 기록 모으기 (G-10a): reads the files exported from the pause menu
// (`플레이 기록 내보내기`) and prints the steps that took longest.
//
//   node tools/playtest/report.mjs 기록1.json 기록2.json … [--top 10]
//
// Also checks the G-10b success criteria: Day 0~1 within 60 minutes, and no step stuck
// for over 10 minutes without asking for a hint.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const LONG_MS = 10 * 60_000
const DAY1_MS = 60 * 60_000

/** Steps of every file, keyed by mission#step: players, median and longest time, counts. */
export function slowestSteps(files, top = 10) {
  const by = new Map()
  for (const file of files) {
    for (const s of file.steps ?? []) {
      const key = `${s.mission}#${s.step}`
      const row = by.get(key) ?? {
        mission: s.mission,
        step: s.step,
        label: s.label,
        times: [],
        hints: 0,
        stuck: 0,
        fails: 0,
        unfinished: 0,
      }
      row.times.push(s.ms)
      row.hints += s.hints
      row.stuck += s.stuck
      row.fails += s.fails
      if (!s.done) row.unfinished += 1
      by.set(key, row)
    }
  }
  const median = (xs) => {
    const a = [...xs].sort((x, y) => x - y)
    const m = Math.floor(a.length / 2)
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
  }
  return [...by.values()]
    .map(({ times, ...r }) => ({ ...r, players: times.length, medianMs: median(times), maxMs: Math.max(...times) }))
    .sort((a, b) => b.medianMs - a.medianMs || b.maxMs - a.maxMs)
    .slice(0, top)
}

/** The G-10b criteria for one file: time spent on Day 0 and 1, and steps stuck long without a hint. */
export function criteria(file) {
  const steps = file.steps ?? []
  const firstDaysMs = steps.filter((s) => s.day <= 1).reduce((n, s) => n + s.ms, 0)
  const stuckLong = steps.filter((s) => s.hints === 0 && s.ms > LONG_MS).map((s) => `${s.mission}#${s.step}`)
  return { firstDaysMs, firstDaysOk: firstDaysMs <= DAY1_MS, stuckLong }
}

const min = (ms) => `${(ms / 60_000).toFixed(1)}분`

export function report(files, top = 10) {
  const lines = [`플레이 기록 ${files.length}개`, '', `오래 걸린 단계 ${top}개 (중앙값 순)`, '']
  lines.push('| 업무 | 단계 | 사람 | 중앙값 | 가장 긴 | 힌트 | 막힘 | 헛손질 | 못 끝냄 |')
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const r of slowestSteps(files, top))
    lines.push(
      `| ${r.mission} | ${r.label ?? r.step} | ${r.players} | ${min(r.medianMs)} | ${min(r.maxMs)} | ${r.hints} | ${r.stuck} | ${r.fails} | ${r.unfinished} |`,
    )
  lines.push('', '성공 기준 (G-10b)', '')
  files.forEach((f, i) => {
    const c = criteria(f)
    lines.push(
      `- ${i + 1}번: 0~1일차 ${min(c.firstDaysMs)} (${c.firstDaysOk ? '60분 안' : '60분 넘음'}), 힌트 없이 10분 넘게 멈춘 단계 ${c.stuckLong.length}개${c.stuckLong.length ? ` (${c.stuckLong.join(', ')})` : ''}`,
    )
  })
  return lines.join('\n')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2)
  const at = args.indexOf('--top')
  const top = at >= 0 ? Number(args.splice(at, 2)[1]) || 10 : 10
  if (!args.length) {
    console.error('쓰는 법: node tools/playtest/report.mjs 기록1.json 기록2.json … [--top 10]')
    process.exit(1)
  }
  const files = args.map((p) => {
    const f = JSON.parse(readFileSync(p, 'utf8'))
    if (f.format !== 'merge-conflict-playtest') throw new Error(`${p}: 플레이 기록 파일이 아니에요`)
    return f
  })
  console.log(report(files, top))
}
