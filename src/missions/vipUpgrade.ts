import { ranSqlMatching } from '../sql/console'
import { sameRows } from '../sql/db'
import type { MissionDef } from './types'

const HEAVY = `SELECT member_id FROM commute_reports GROUP BY member_id HAVING count(*) >= 3`
const EXPECTED_VIP = `SELECT id FROM members WHERE id % 10 = 0 OR id IN (${HEAVY})`

export const vipUpgrade: MissionDef = {
  id: 'vip-upgrade-reporters',
  title: '열심히 제보한 회원 VIP 승급',
  summary: '출근길 제보를 3번 이상 한 회원을 찾아 VIP로 올린다. 기존 VIP는 그대로.',
  rank: '주니어',
  skill: 'SQL',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'sql-change',
  tool: 'sql',
  parSeconds: 300,
  parCommands: 5,

  setup: async () => {},
  async setupDb(db) {
    await db.exec(`UPDATE members SET grade = CASE WHEN id % 10 = 0 THEN 'VIP' ELSE 'BASIC' END;`)
  },

  steps: [
    {
      id: 'find',
      label: '제보 3번 이상 한 회원 찾기',
      hint: '`commute_reports` 를 `GROUP BY member_id` 로 묶고 `HAVING count(*) >= 3` 으로 걸러요.',
      check: async (ws) => ranSqlMatching(ws, /commute_reports[\s\S]*group\s+by[\s\S]*having/i),
    },
    {
      id: 'upgrade',
      label: '그 회원들을 VIP로 바꾸기 (다른 회원은 그대로)',
      hint: "`UPDATE members SET grade = 'VIP' WHERE id IN (찾은 쿼리)`. WHERE 없이 실행하면 전원 VIP가 돼요!",
      check: (ws) => sameRows(ws.db, `SELECT id FROM members WHERE grade = 'VIP'`, EXPECTED_VIP),
    },
    {
      id: 'verify',
      label: 'VIP가 몇 명인지 확인하기',
      hint: "`SELECT count(*) FROM members WHERE grade = 'VIP'`",
      check: async (ws) => ranSqlMatching(ws, /select[\s\S]*count[\s\S]*from\s+members[\s\S]*vip/i),
    },
  ],

  solution: [
    {
      title: '대상 찾기',
      sql: [`SELECT member_id, count(*) AS reports FROM commute_reports GROUP BY member_id HAVING count(*) >= 3;`],
      text: 'WHERE 는 묶기 전에, HAVING 은 묶은 뒤(count 결과)에 거르는 조건이에요.',
    },
    {
      title: '승급',
      sql: [`BEGIN;`, `UPDATE members SET grade = 'VIP' WHERE id IN (${HEAVY});`, `COMMIT;`],
      text: '찾은 쿼리를 그대로 IN (…) 안에 넣어요. 몇 행이 바뀌는지 보고 이상하면 ROLLBACK.',
    },
    {
      title: '확인',
      sql: [`SELECT count(*) FROM members WHERE grade = 'VIP';`],
      text: '기존 VIP 12명과 겹치는 사람도 있어서 단순 합보다 적게 나와요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        at: '09:04',
        text: '주니어 첫 업무다. 마케팅에서 "출근길 제보 3번 이상 한 회원 VIP로 올려 달래". 운영 DB야. 실수하면 바로 민원이다.',
        prompt: 'd-vip',
      },
      {
        from: 'angel',
        at: '09:06',
        text: 'DB 클라이언트에서 해요! 바꾸기 전에 SELECT로 대상부터 확인하고, UPDATE는 `BEGIN;` 안에서 하면 실수해도 ROLLBACK 할 수 있어요.',
      },
    ],
    steps: {
      find: [{ from: 'angel', text: '대상 확인 완료! 이제 그 목록 그대로 UPDATE 해요. WHERE 꼭 확인!' }],
      upgrade: [{ from: 'devil', text: '바뀐 행 수 맞네. 확인 쿼리 한 번 돌려 봐.' }],
    },
    complete: [
      { from: 'devil', text: '마케팅에 넘겼다. 주니어 첫 업무 통과.' },
      { from: 'angel', text: '운영 DB 첫 UPDATE 무사 통과 🎉 SELECT로 먼저 확인하는 습관, 계속 가져가요!' },
    ],
    prompts: {
      'd-vip': [
        {
          text: '대상부터 SELECT로 확인하고 진행하겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 그 순서가 맞아.' }],
        },
        {
          text: '바로 UPDATE 하겠습니다!',
          effects: { devil: -3 },
          reactions: [{ from: 'devil', text: '…지난번 DB 사고 벌써 잊었어?' }],
        },
      ],
    },
  },
}
