import { withMongo } from '../mongo/shell'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * Dativus member profiles in MongoDB come in three shapes: the current one (schemaVersion 2),
 * the old flat one, and an even older one that called the phone "tel". The new app only reads
 * version 2. Back up, then move every old document to the new shape without losing a phone.
 */
export const DB = 'dativus'
export const COLL = 'members'
export const BRIEF = `${HOME}/members-v2.md`
const total = () => perDeal(300, 340, 280, 360)
/** Members already in the new shape. */
const done = () => perDeal(100, 120, 90, 130)
const old = () => total() - done()
const tels = () => members().filter((m) => m.shape === 'tel').length

interface Member {
  _id: number
  name: string
  phone: string
  grade: string
  shape: 'v2' | 'v1' | 'tel'
}

const FAMILY = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임']
const GIVEN = ['하늘', '서준', '유나', '민재', '지우', '도윤', '서연', '현우', '수아', '태오']
const GRADES = ['basic', 'basic', 'silver', 'gold']

export function members(): Member[] {
  return Array.from({ length: total() }, (_, i) => {
    const id = 1001 + i
    return {
      _id: id,
      name: `${FAMILY[i % 10]}${GIVEN[(i * 3) % 10]}`,
      phone: `010-${String(2000 + ((i * perDeal(37, 41, 43, 47)) % 7000)).padStart(4, '0')}-${String(1000 + ((i * 53) % 9000)).padStart(4, '0')}`,
      grade: GRADES[i % 4]!,
      shape: i < done() ? 'v2' : i % 10 === perDeal(3, 7, 1, 6) ? 'tel' : 'v1',
    }
  })
}

const asDoc = (m: Member): Record<string, unknown> =>
  m.shape === 'v2'
    ? { _id: m._id, schemaVersion: 2, profile: { name: m.name }, contact: { phone: m.phone }, grade: m.grade }
    : m.shape === 'v1'
      ? { _id: m._id, name: m.name, phone: m.phone, grade: m.grade }
      : { _id: m._id, name: m.name, tel: m.phone, grade: m.grade }

const BRIEF_TXT = `# 회원 문서 v2 이관

새 회원 앱은 schemaVersion 2 문서만 읽어요.

    { _id, schemaVersion: 2, profile: { name }, contact: { phone }, grade }

dativus.members 에 아직 옛 모양 문서가 있어요. 전부 v2 로 옮겨 주세요.
- 이관 전에 컬렉션 전체를 백업해 주세요. 이름은 members_backup 으로 시작하게.
- 전화번호가 하나라도 빠지면 안 돼요 (본인 인증에 써요).
`

async function prepare(disk: Disk) {
  if (await disk.exists(BRIEF)) return
  await disk.mkdirp(HOME)
  await disk.writeText(BRIEF, BRIEF_TXT)
  await withMongo(disk, (m) => {
    if (m.collections(DB).includes(COLL)) return
    m.seed(DB, COLL, members().map(asDoc), [{ name: 'grade_1', key: [['grade', 1]] }])
  })
}

/** A full copy taken before the migration: every member, still in the old shapes. */
async function backedUp(ws: Workspace): Promise<boolean> {
  const want = members()
  return withMongo(ws.disk, (m) =>
    m
      .collections(DB)
      .filter((c) => c.startsWith('members_backup'))
      .some((c) => {
        const docs = m.docs(DB, c)
        if (docs.length !== total()) return false
        const byId = new Map(docs.map((d) => [d._id, d]))
        return want.every((w) => {
          const d = byId.get(w._id)
          if (!d) return false
          if (w.shape === 'v2') return d.schemaVersion === 2
          return d.name === w.name && (w.shape === 'v1' ? d.phone : d.tel) === w.phone
        })
      }),
  )
}

async function migrated(ws: Workspace): Promise<boolean> {
  const want = members()
  return withMongo(ws.disk, (m) => {
    const docs = m.docs(DB, COLL)
    if (docs.length !== total()) return false
    const byId = new Map(docs.map((d) => [d._id, d]))
    return want.every((w) => {
      const d = byId.get(w._id)
      if (!d) return false
      const profile = d.profile as { name?: unknown } | undefined
      const contact = d.contact as { phone?: unknown } | undefined
      return (
        d.schemaVersion === 2 &&
        profile?.name === w.name &&
        contact?.phone === w.phone &&
        d.grade === w.grade &&
        !('name' in d) &&
        !('phone' in d) &&
        !('tel' in d)
      )
    })
  })
}

export const memberMigration: MissionDef = dealtMission(() => ({
  id: 'member-schema-migration',
  title: `새 회원 앱에서 회원 ${old()}명이 안 보인다`,
  summary:
    'Dativus 회원 문서(MongoDB)가 세 가지 모양으로 섞여 있어, v2 만 읽는 새 앱에서 옛 회원이 사라졌다. 백업부터 하고, 옛 모양을 모두 v2 로 옮긴다. 전화번호가 tel 로 저장된 문서도 빠뜨리지 않는다.',
  rank: '미들',
  skill: 'MongoDB · 데이터 이관',
  service: 'Dativus',
  from: 'angel',
  chapter: 'mongo-migration',
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'backup',
      label: '이관 전에 members 를 members_backup… 컬렉션으로 통째로 백업',
      hint: `\`db.members.aggregate([{ $out: "members_backup_0306" }])\` 는 결과(여기선 전체)를 새 컬렉션에 써요. \`db.members_backup_0306.countDocuments()\` 로 ${total()}개인지 확인해요.`,
      check: backedUp,
      async stuck(ws) {
        const late = await withMongo(ws.disk, (m) =>
          m
            .collections(DB)
            .filter((c) => c.startsWith('members_backup'))
            .some((c) => m.docs(DB, c).every((d) => d.schemaVersion === 2)),
        )
        return late
          ? '백업에 옛 모양 문서가 하나도 없어요. 이관한 뒤에 백업한 것 같아요. 백업은 바꾸기 전 모습이어야 되돌릴 수 있어요.'
          : null
      },
    },
    {
      id: 'migrate',
      label: '모든 문서를 schemaVersion 2 모양으로 (전화번호 빠짐없이)',
      hint: '먼저 모양을 세요: `db.members.countDocuments({ schemaVersion: { $exists: false } })`, `db.members.countDocuments({ tel: { $exists: true } })`. tel 을 phone 으로 맞춘 뒤(`$rename: { tel: "phone" }`), 옛 문서 전체를 `{ $rename: { name: "profile.name", phone: "contact.phone" }, $set: { schemaVersion: 2 } }` 로 옮겨요.',
      check: migrated,
    },
  ],

  solution: [
    {
      title: '모양 세기',
      commands: [
        'cat ~/members-v2.md',
        `mongosh dativus --eval 'db.members.countDocuments({ schemaVersion: 2 })'`,
        `mongosh dativus --eval 'db.members.countDocuments({ schemaVersion: { $exists: false } })'`,
        `mongosh dativus --eval 'db.members.countDocuments({ tel: { $exists: true } })'`,
        `mongosh dativus --eval 'db.members.findOne({ tel: { $exists: true } })'`,
      ],
      text: `v2 ${done()}개, 옛 모양 ${old()}개. 그중 ${tels()}개는 전화번호가 phone 이 아니라 tel 에 있다. 이대로 한 번에 옮기면 그 ${tels()}명의 전화번호가 빠진다.`,
    },
    {
      title: '백업',
      commands: [
        `mongosh dativus --eval 'db.members.aggregate([{ $out: "members_backup_0306" }])'`,
        `mongosh dativus --eval 'db.members_backup_0306.countDocuments()'`,
      ],
      text: '$out 으로 컬렉션 전체를 복사한다. 이관이 틀리면 여기서 되돌린다.',
    },
    {
      title: '이관',
      commands: [
        `mongosh dativus --eval 'db.members.updateMany({ tel: { $exists: true } }, { $rename: { tel: "phone" } })'`,
        `mongosh dativus --eval 'db.members.updateMany({ schemaVersion: { $exists: false } }, { $rename: { name: "profile.name", phone: "contact.phone" }, $set: { schemaVersion: 2 } })'`,
        `mongosh dativus --eval 'db.members.countDocuments({ schemaVersion: { $ne: 2 } })'`,
        `mongosh dativus --eval 'db.members.countDocuments({ "contact.phone": { $exists: false } })'`,
      ],
      text: '오타 모양(tel)을 먼저 맞추고, 옛 모양 전체를 v2 로. 남은 옛 문서 0, 전화번호 없는 문서 0 을 확인한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: `새 회원 앱을 열었더니 회원 ${total()}명 중 ${done()}명만 보여요. 나머지는 옛날 모양 문서라 새 앱이 못 읽는대요. 문재현 책임님이 정리한 걸 ~/members-v2.md 에 뒀어요.`,
        prompt: 'a-member-mig',
      },
    ],
    steps: {
      backup: [
        { from: 'angel', text: '백업 좋아요! 이제 옛 모양이 몇 가지인지부터 세 보세요. 하나가 아닐 수도 있어요.' },
      ],
    },
    complete: [
      { from: 'angel', text: `${total()}명 다 보여요! 전화번호도 빠짐없고요. tel 로 된 문서까지 찾아낸 거 대단해요.` },
      { from: 'devil', text: '백업 이름에 날짜 붙인 거 좋다. 일주일 지나면 지워.' },
    ],
    prompts: {
      'a-member-mig': [
        {
          text: '백업부터 하고, 옛 문서가 어떤 모양들인지 세어 보겠습니다.',
          effects: { angel: 4 },
          reactions: [{ from: 'angel', text: '완벽한 순서예요. 되돌릴 곳부터!' }],
        },
        {
          text: '새 앱이 옛 모양도 읽게 코드를 고치면 안 될까요?',
          effects: { angel: 1 },
          reactions: [
            {
              from: 'angel',
              text: '당장은 그것도 방법이에요. 그런데 모양이 계속 늘어나요. 이번엔 데이터를 한 모양으로 맞춰요.',
            },
          ],
        },
      ],
    },
  },
}))
