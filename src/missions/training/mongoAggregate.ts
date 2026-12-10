import { newMongoSession } from '../../mongo/engine'
import { runMongoLine, withMongo } from '../../mongo/shell'
import type { Doc } from '../../mongo/values'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 2차 · MongoDB 고치기와 집계 (미들, before `member-schema-migration`): change many
 * documents at once (updateMany with $set), take a field away and rename one ($unset · $rename),
 * then count with a pipeline ($match → $group → $sort). Everything happens in the practice
 * collection `edu.people`; the company's databases stay as they are. Changes are checked from the
 * documents; the pipeline (it changes nothing) from the command log, which the terminal, the Mongo
 * shell app and the explorer's Aggregations tab all fill.
 */
export const EDU_DB = 'edu'
export const EDU_COLL = 'people'

/** Six people; two still have the old `tel`, three a leftover `tmp`. */
export const PEOPLE: Doc[] = [
  { _id: 1, name: '하늘', team: 'data', active: true, tmp: 'x' },
  { _id: 2, name: '재현', team: 'data', active: true, tel: '010-1111-2222' },
  { _id: 3, name: '지윤', team: 'data', active: false },
  { _id: 4, name: '성호', team: 'backend', active: true, tmp: 'x' },
  { _id: 5, name: '태식', team: 'infra', active: true, tel: '010-3333-4444', tmp: 'x' },
  { _id: 6, name: '유나', team: 'backend', active: true },
]
const DATA_TEAM = PEOPLE.filter((p) => p.team === 'data').length
const HAD_TEL = PEOPLE.filter((p) => 'tel' in p).length

async function prepare(disk: Disk) {
  const s = newMongoSession(EDU_DB)
  await runMongoLine(disk, `db.${EDU_COLL}.drop()`, s)
  await runMongoLine(disk, `db.${EDU_COLL}.insertMany(${JSON.stringify(PEOPLE)})`, s)
}

const people = (ws: Workspace) => withMongo(ws.disk, (m) => m.docs(EDU_DB, EDU_COLL))

/** A mongosh line from the terminal (`mongosh … --eval '…'`), the shell app, or the explorer. */
const ranMongo = (ws: Workspace, re: RegExp) => ranCommand(ws, ['mongo', 'shell'], re)

/** Every data-team person has floor 7 (and nobody else got it). */
async function floorsSet(ws: Workspace) {
  const all = await people(ws)
  const seventh = all.filter((p) => p.floor === 7)
  return seventh.length === DATA_TEAM && seventh.every((p) => p.team === 'data')
}

async function cleaned(ws: Workspace) {
  const all = await people(ws)
  return (
    all.length === PEOPLE.length &&
    all.every((p) => !('tmp' in p) && !('tel' in p)) &&
    all.filter((p) => typeof p.phone === 'string').length === HAD_TEL
  )
}

/** A pipeline that filters, groups and sorts, in that order. */
const aggregated = (ws: Workspace) =>
  ranMongo(ws, new RegExp(`\\b${EDU_COLL}\\.aggregate\\s*\\(.*\\$match\\b.*\\$group\\b.*\\$sort\\b`))

const SET = `db.people.updateMany({ team: "data" }, { $set: { floor: 7 } })`
const UNSET = `db.people.updateMany({}, { $unset: { tmp: "" } })`
const RENAME = `db.people.updateMany({ tel: { $exists: true } }, { $rename: { tel: "phone" } })`
const AGG = `db.people.aggregate([{ $match: { active: true } }, { $group: { _id: "$team", n: { $sum: 1 } } }, { $sort: { n: -1 } }])`
const sh = (js: string) => `mongosh ${EDU_DB} --eval '${js}'`

export const mongoAggregateTraining: MissionDef = {
  id: 'edu-mongo-aggregate',
  title: '기초 교육: MongoDB 여러 문서 고치기와 집계',
  summary: `연습 컬렉션 ${EDU_DB}.${EDU_COLL} (6명) 에서 여러 문서를 한 번에 고치고 ($set · $unset · $rename), 팀별 인원을 집계한다 ($match → $group → $sort).`,
  rank: '미들',
  skill: 'MongoDB',
  service: '기초 교육',
  from: 'angel',
  chapter: 'mongo-index',
  names: [`${EDU_DB}.${EDU_COLL}`],
  parSeconds: 300,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'set',
      label: 'data 팀 모두에게 floor: 7 넣기 (updateMany · $set)',
      hint: `\`${sh(SET)}\`. 답의 matchedCount 3 · modifiedCount 3 을 봐요. 바탕화면 Mongo 셸에서는 따옴표 안만 쳐요.`,
      gui: `**Mongo 셸** 앱 → 왼쪽 edu 의 \`people\` → 필터 \`{ team: "data" }\` → \`찾기\` → \`맞는 문서 모두 고치기\` → 바꿀 내용 \`{ $set: { floor: 7 } }\` → \`3개 고치기\`.`,
      check: floorsSet,
      async stuck(ws) {
        const all = await people(ws)
        const seventh = all.filter((p) => p.floor === 7)
        if (seventh.length && seventh.length < DATA_TEAM)
          return `floor 가 ${seventh.length}명에게만 들어갔어요. updateOne 은 맞는 첫 문서 하나만 고쳐요. \`${SET}\` 처럼 updateMany 를 써요.`
        if (all.length < PEOPLE.length || all.some((p) => p.team === 'data' && !p.name))
          return `문서가 통째로 바뀐 것 같아요. 고칠 때는 \`{ $set: { … } }\` 처럼 연산자를 써요. 교육을 다시 받으면 처음 6명으로 돌아가요.`
        return null
      },
    },
    {
      id: 'clean',
      label: '남은 칸 tmp 지우고 tel 을 phone 으로 (updateMany · $unset · $rename)',
      hint: `\`${sh(UNSET)}\` 다음 \`${sh(RENAME)}\`. 빈 거르개 {} 는 "모든 문서" 예요. $unset 의 값 ("") 은 아무거나 괜찮아요.`,
      gui: `같은 방법으로: 필터 \`{}\` 에 \`{ $unset: { tmp: "" } }\`, 그다음 필터 \`{ tel: { $exists: true } }\` 에 \`{ $rename: { tel: "phone" } }\` → 고치기.`,
      check: cleaned,
    },
    {
      id: 'aggregate',
      label: '일하는 사람만 팀별로 세서 많은 순으로 ($match → $group → $sort)',
      hint: `\`${sh(AGG)}\`. 단계는 위에서 아래로 흘러요.`,
      gui: `\`집계\` 탭 → 1단계 \`$match\` 에 \`{ active: true }\`, \`+ 단계 추가\` 로 \`$group\` 에 \`{ _id: "$team", n: { $sum: 1 } }\`, \`$sort\` 에 \`{ n: -1 }\` → \`실행\`. 단계마다 남은 문서 수가 보여요.`,
      check: async (ws) => aggregated(ws) && (await cleaned(ws)),
      async stuck(ws) {
        if (ranMongo(ws, /\.aggregate\s*\(.*\$group\b.*\$match\b/))
          return '$group 다음에 $match 를 두면, 이미 팀별로 묶인 결과에서 active 를 찾아서 아무것도 안 남아요. $match 를 맨 앞에 둬요.'
        if (ranMongo(ws, /\.aggregate\s*\(.*\$group\s*:\s*\{\s*_id\s*:\s*["']team["']/))
          return '$group 의 _id 는 "$team" 처럼 $ 를 붙여야 그 칸의 값이에요. "team" 은 그냥 글자라 한 묶음이 돼요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '여러 문서를 한 번에 ($set)',
      commands: [sh(SET), sh(`db.people.find({ team: "data" }, { name: 1, floor: 1 })`)],
      text: 'updateMany(거르개, 바꿀 것). 바꿀 것에는 꼭 $set 같은 연산자를 써요. 연산자 없이 문서를 주면 오류가 나요 (replaceOne 이 따로 있어요).',
    },
    {
      title: '칸 지우기 · 이름 바꾸기 ($unset · $rename)',
      commands: [sh(UNSET), sh(RENAME), sh('db.people.find({}, { _id: 0, name: 1, phone: 1 })')],
      text: '스키마를 바꿀 때 쓰는 것들이에요. $rename 은 칸이 있는 문서만 바꿔서, 없는 문서는 그대로예요.',
    },
    {
      title: '집계 파이프라인',
      commands: [sh(AGG)],
      text: 'SQL 로는 WHERE active → GROUP BY team → ORDER BY n DESC. data 와 backend 가 2명, infra 가 1명이에요. $out 단계를 끝에 붙이면 결과를 새 컬렉션에 써요 (백업에 써요).',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '회원 스키마를 바꾸는 일이 와요. 그 전에 Mongo 2부 교육, {{jaehyun}} 님이 해 줄 거예요.' },
      {
        from: 'jaehyun',
        text: `음… 연습 컬렉션 \`${EDU_DB}.${EDU_COLL}\` 에 6명을 넣어 뒀어요. 먼저 여러 명을 한 번에 고쳐요: \`${sh(SET)}\``,
      },
    ],
    steps: {
      set: [
        {
          from: 'jaehyun',
          text: `음… 3명이 바뀌었죠. 이제 정리: \`${sh(UNSET)}\` 하고 \`${sh(RENAME)}\`. 냉장고 이름표 바꾸기예요.`,
        },
      ],
      clean: [{ from: 'jaehyun', text: `마지막은 집계예요. 팀별로 몇 명인지: \`${sh(AGG)}\`` }],
    },
    complete: [
      {
        from: 'jaehyun',
        text: '음… 잘했어요. updateMany 에는 연산자, 파이프라인은 위에서 아래로. 회원 이관 때도 먼저 세어 보고, 백업 ($out) 부터요.',
      },
    ],
  },
}
