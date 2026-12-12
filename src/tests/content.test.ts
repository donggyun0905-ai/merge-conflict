import { describe, expect, it } from 'vitest'
import { campaign, carryOverMorning, quietDay } from '../data/campaign'
import type { Line } from '../data/messages'
import { generalPrompts } from '../data/replies'
import { missions, missionById } from '../missions'
import { allPrompts } from '../game/replies'

// Content is hand-written; these checks catch typos that would otherwise fail silently in the game.

/** Every line the game can post, with where it comes from. */
function allLines(): [string, Line][] {
  const lines: [string, Line][] = []
  for (const plan of campaign) plan.morning.forEach((l) => lines.push([`campaign Day ${plan.day}`, l]))
  carryOverMorning.forEach((l) => lines.push(['carryOverMorning', l]))
  quietDay(99).morning.forEach((l) => lines.push(['quietDay', l]))
  for (const m of missions) {
    m.story.assign.forEach((l) => lines.push([`${m.id} assign`, l]))
    m.story.complete.forEach((l) => lines.push([`${m.id} complete`, l]))
    for (const [step, ls] of Object.entries(m.story.steps ?? {}))
      ls.forEach((l) => lines.push([`${m.id} step ${step}`, l]))
  }
  for (const [id, options] of Object.entries(allPrompts)) {
    options.forEach((o, i) => o.reactions.forEach((r) => lines.push([`prompt ${id}[${i}] reaction`, r])))
  }
  return lines
}

describe('콘텐츠 검사', () => {
  it('미션 id가 겹치지 않는다', () => {
    const ids = missions.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('캠페인의 날짜는 겹치지 않고, 업무 id는 실제 미션이다', () => {
    const days = campaign.map((p) => p.day)
    expect(new Set(days).size).toBe(days.length)
    for (const plan of campaign) {
      expect(plan.day).toBeGreaterThanOrEqual(0) // 0일차 오리엔테이션부터
      for (const id of plan.missions) expect(missionById[id], `Day ${plan.day}: 없는 미션 ${id}`).toBeTruthy()
    }
  })

  it('대사가 가리키는 답장 선택지(prompt)는 모두 존재한다', () => {
    for (const [where, line] of allLines()) {
      if (line.prompt) expect(allPrompts[line.prompt], `${where}: 없는 prompt "${line.prompt}"`).toBeTruthy()
    }
  })

  it('답장 선택지 id는 미션끼리, 공통 선택지와도 겹치지 않는다', () => {
    const ids = [Object.keys(generalPrompts), ...missions.map((m) => Object.keys(m.story.prompts ?? {}))].flat()
    expect(ids.length).toBe(new Set(ids).size)
  })

  it('답장 선택지는 2개 이상이고 반응이 있다', () => {
    for (const [id, options] of Object.entries(allPrompts)) {
      expect(options.length, id).toBeGreaterThanOrEqual(2)
      for (const o of options) expect(o.reactions.length, `${id}: "${o.text}"`).toBeGreaterThan(0)
    }
  })

  it('고정 시각(at)은 HH:MM 형식의 근무 시간이다', () => {
    for (const [where, line] of allLines()) {
      if (!line.at) continue
      expect(line.at, where).toMatch(/^\d\d:\d\d$/)
      expect(line.at >= '09:00' && line.at <= '18:00', `${where}: ${line.at}`).toBe(true)
    }
  })

  it('미션의 단계별 대사는 실제 단계에 붙어 있다', () => {
    for (const m of missions) {
      const stepIds = new Set(m.steps.map((s) => s.id))
      for (const id of Object.keys(m.story.steps ?? {}))
        expect(stepIds.has(id), `${m.id}: 없는 단계 "${id}"`).toBe(true)
    }
  })

  it('미션마다 힌트, 풀이, 지시 대사가 있다', () => {
    for (const m of missions) {
      for (const s of m.steps) expect(s.hint.trim(), `${m.id}/${s.id} 힌트`).not.toBe('')
      expect(m.solution.length, `${m.id} 풀이`).toBeGreaterThan(0)
      expect(m.story.assign.length, `${m.id} 지시 대사`).toBeGreaterThan(0)
      expect(m.parSeconds).toBeGreaterThan(0)
      expect(m.parCommands).toBeGreaterThan(0)
    }
  })
})
