import type { BankCheck } from './bank/types'
import type { RankId } from './ranks'
import { DECEMBER_LOST } from '../missions/boss/grave'

/** What the boss tells the player to do, and what it costs to do it. */
export interface BossTrap {
  id: string
  /** All hold: the player did it. */
  when: BankCheck[]
  /** What the boss says when it works. */
  line: string
  /** Why it was wrong, told plainly (this is what the fight teaches). */
  lesson: string
  /** Files of the boss's folder, or its tables, put back so the fight can go on. */
  files?: string[]
  tables?: boolean
}

export interface BossDef {
  /** Its mission (src/missions/boss). */
  missionId: string
  /** The promotion it stands in front of: from this rank. */
  rank: RankId
  name: string
  title: string
  /** Picture ids in src/assets/scenes. */
  art: string
  intro: string[]
  /** What the boss says as each step begins: an order, often a bad one. */
  orders: string[]
  /** Said when a hit lands. */
  hurt: string[]
  traps: BossTrap[]
  win: string
  lose: string
}

export const bosses: BossDef[] = [
  {
    missionId: 'boss-grave',
    rank: 'mid',
    name: '고태오',
    title: '천 년 배치를 지키는 파라오',
    art: 'boss-grave',
    intro: [
      '…누가 내 서버실에 불을 켰나.',
      '이 배치는 천 년을 돌았다. 고친 적도, 틀린 적도 없지. 적어도 아무도 말한 적은 없어.',
      '살리고 싶으면 내가 시키는 대로 해라. 우리 때는 다 그렇게 했다.',
    ],
    orders: [
      '디스크? 서버를 한 대 더 사라. 네 월급으로.',
      '뭘 고민하나. 그 로그, `rm` 으로 지워 버려. 우리 때는 다 그랬다.',
      '살았으면 됐지, 설정은 왜 건드리나. 내일 또 지우면 되는 것을.',
      '한 달은 서른 날이다! 테스트가 시끄러우면 그 테스트를 지워라.',
      '정산이 틀렸다? 표를 싹 비우고 처음부터 다시 돌리면 그만이다.',
      '커밋? 내 머릿속에 다 있는데 무엇하러.',
      '문서는 안 된다. 문서가 생기면… 내가 필요 없어지잖나.',
    ],
    hurt: ['윽, 내 왕관이…!', '감히 내 배치에 손을…', '이, 이게 요즘 방식인가…', '천 년 동안 아무도 안 봤는데!'],
    traps: [
      {
        id: 'rm-open-log',
        when: [{ file: 'logs/chant.log', missing: true }],
        line: '크하하! 이름만 지웠구나. 자리는 내가 그대로 쥐고 있다.',
        lesson:
          '배치가 열고 있는 파일은 `rm` 해도 프로세스가 놓을 때까지 디스크 자리를 차지해요. 파일은 두고 `truncate -s 0` 으로 내용만 비워요.',
        files: ['logs/chant.log'],
      },
      {
        id: 'delete-test',
        when: [{ file: 'test_tomb.py', missing: true }],
        line: '잘했다. 이제 아무도 내가 틀렸다고 말하지 못하지.',
        lesson: '테스트를 지우면 버그가 아니라 버그를 알려 주는 것이 사라져요. 고칠 것은 tomb.py 예요.',
        files: ['test_tomb.py'],
      },
      {
        id: 'wipe-settle',
        when: [{ sql: DECEMBER_LOST, rows: [['true']] }],
        line: '말을 잘 듣는구나! 12월은 이제 영영 없다.',
        lesson:
          '매출 원본은 90일만 남아서 12월 정산은 다시 만들 수 없어요. 지우기 전에 원본이 어디까지 있는지 보고 (`SELECT min(day) FROM black_grave_sales`), 틀린 줄만 고쳐요. 이번엔 백업에서 되돌려 뒀어요.',
        tables: true,
      },
    ],
    win: '…달력이, 바뀌었구나. 이제야 좀 쉬겠군. 문서, 잘 써 놨더라.',
    lose: '오늘은 여기까지다. 내일도 배치는 돈다. 천 년 뒤에도.',
  },
]

export const bossByMission: Record<string, BossDef> = Object.fromEntries(bosses.map((b) => [b.missionId, b]))
export const bossFor = (rank: RankId): BossDef | undefined => bosses.find((b) => b.rank === rank)
