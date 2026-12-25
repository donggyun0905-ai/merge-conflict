import git from 'isomorphic-git'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ME, findTicket, openTicket, readTracker, saveTracker } from '../../tickets/tracker'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 이슈 트래커 (docs/GAPS_PLAN.md G-2d, 주니어 첫 아침), taught by 최유나: a practice
 * ticket `DTV-100` and a small practice repository `~/ticket-practice` with a typo in the README.
 * Move the ticket to 진행 중, fix the typo in a commit whose message carries the key, leave a comment
 * saying what changed, then move it to 리뷰 (완료 is the 팀장's). Judged by the tracker file and the
 * repository, so the app and the `ticket` command both count.
 */
export const TICKET_REPO = `${HOME}/ticket-practice`
export const PRACTICE_KEY = 'DTV-100'
const TYPO = '미세먼지 등굽'
const FIXED = '미세먼지 등급'

const README = (word: string) => `# ticket-practice

이슈 트래커 연습용 저장소예요.
- ${word} 경계는 config 에 있어요
- 커밋 메시지에는 티켓 키를 넣어요 (예: fix: DTV-100 …)
`

const YUNA = { name: '최유나', email: 'yuna@dativus.example' }

async function removeTree(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}

async function seedRepo(disk: Disk) {
  const { fs } = disk
  await disk.mkdirp(TICKET_REPO)
  await git.init({ fs, dir: TICKET_REPO, defaultBranch: 'main' })
  await disk.writeText(`${TICKET_REPO}/README.md`, README(TYPO))
  await git.add({ fs, dir: TICKET_REPO, filepath: 'README.md' })
  await git.commit({
    fs,
    dir: TICKET_REPO,
    message: 'docs: DTV-99 연습 저장소 README',
    author: { ...YUNA, timestamp: Math.floor(Date.parse('2026-02-25T10:00:00+09:00') / 1000), timezoneOffset: -540 },
  })
}

/** The practice ticket, fresh (a done or moved one from an earlier try is replaced). */
async function seedTicket(disk: Disk) {
  const s = await readTracker(disk)
  s.tickets = s.tickets.filter((t) => t.key !== PRACTICE_KEY)
  await saveTracker(disk, s)
  await openTicket(disk, {
    key: PRACTICE_KEY,
    missionId: null,
    title: '연습: ticket-practice README 오타 (등굽 → 등급)',
    reporter: '최유나',
  })
}

const practice = async (ws: Workspace) => findTicket(await readTracker(ws.disk), PRACTICE_KEY) ?? null

/** Commits after the seed, newest first. */
async function myCommits(ws: Workspace) {
  try {
    const log = await git.log({ fs: ws.disk.fs, dir: TICKET_REPO, ref: 'HEAD' })
    return log.slice(0, -1)
  } catch {
    return []
  }
}

const fixedInHead = async (ws: Workspace) => {
  try {
    const head = await git.resolveRef({ fs: ws.disk.fs, dir: TICKET_REPO, ref: 'HEAD' })
    const { blob } = await git.readBlob({ fs: ws.disk.fs, dir: TICKET_REPO, oid: head, filepath: 'README.md' })
    return new TextDecoder().decode(blob).includes(FIXED)
  } catch {
    return false
  }
}

async function committedWithKey(ws: Workspace) {
  const mine = await myCommits(ws)
  return (await fixedInHead(ws)) && !!mine[0] && mine[0].commit.message.includes(PRACTICE_KEY)
}

export const ticketTraining: MissionDef = {
  id: 'edu-ticket-basics',
  title: '기초 교육: 이슈 트래커 (티켓과 커밋 잇기)',
  summary:
    '연습 티켓 DTV-100 을 진행 중으로 옮기고, ~/ticket-practice 의 README 오타를 고쳐 티켓 키가 든 커밋으로 남긴 뒤, 무엇을 바꿨는지 댓글을 달고 리뷰로 옮긴다.',
  rank: '주니어',
  skill: 'Git · 이슈 트래커',
  service: '기초 교육',
  from: 'angel',
  chapter: 'collab-message',
  names: [PRACTICE_KEY],
  parSeconds: 300,
  parCommands: 8,

  async setup(disk) {
    await removeTree(disk, TICKET_REPO)
    await seedRepo(disk)
    await seedTicket(disk)
  },
  async prepareWork(disk) {
    if (!(await disk.exists(`${TICKET_REPO}/.git`))) await seedRepo(disk)
    const t = findTicket(await readTracker(disk), PRACTICE_KEY)
    if (!t || t.status === 'done') await seedTicket(disk)
  },

  steps: [
    {
      id: 'doing',
      label: `티켓 ${PRACTICE_KEY} 를 진행 중으로 옮기기`,
      hint: `\`ticket list\` 로 내 티켓을 보고, \`ticket view ${PRACTICE_KEY}\` 로 내용을 읽은 뒤 \`ticket move ${PRACTICE_KEY} 진행중\`.`,
      gui: `**이슈 트래커** 앱에서 \`${PRACTICE_KEY}\` 카드를 누르고 \`진행 중으로\` 버튼.`,
      check: async (ws) => {
        const t = await practice(ws)
        return !!t && t.status !== 'todo'
      },
    },
    {
      id: 'commit',
      label: `README 오타를 고쳐 티켓 키가 든 커밋으로 남기기`,
      hint: `\`cd ~/ticket-practice\`, \`code README.md\` 로 "등굽" 을 "등급" 으로 고치고 \`git commit -am "fix: ${PRACTICE_KEY} README 오타 수정"\`.`,
      gui: `**코드** 앱에서 \`~/ticket-practice/README.md\` 의 "등굽" 을 "등급" 으로 고쳐 저장한 뒤, **소스 제어** 앱에서 그 저장소를 열고 \`변경 사항\` 탭 → \`올리기\` → 메시지에 \`${PRACTICE_KEY}\` 를 넣어 커밋.`,
      check: committedWithKey,
      stuck: async (ws) => {
        const mine = await myCommits(ws)
        if (mine[0] && !mine[0].commit.message.includes(PRACTICE_KEY))
          return `커밋 메시지에 티켓 키가 없어요. \`git commit --amend -m "fix: ${PRACTICE_KEY} README 오타 수정"\` 으로 메시지를 고쳐요.`
        if (mine[0] && !(await fixedInHead(ws))) return 'README 의 "등굽" 이 아직 그대로예요. 고치고 다시 커밋해요.'
        return null
      },
    },
    {
      id: 'comment',
      label: '티켓에 무엇을 바꿨는지 댓글 달기',
      hint: `\`ticket comment ${PRACTICE_KEY} 'README 오타 수정, 커밋 fix: ${PRACTICE_KEY}'\`. 리뷰하는 사람이 티켓만 보고도 알 수 있게.`,
      gui: '이슈 트래커 앱의 티켓 화면 아래 댓글 칸에 쓰고 `댓글 달기`.',
      check: async (ws) => !!(await practice(ws))?.comments.some((c) => c.who === ME),
    },
    {
      id: 'review',
      label: '티켓을 리뷰로 옮기기',
      hint: `\`ticket move ${PRACTICE_KEY} 리뷰\`. 완료는 팀장이 확인하고 옮겨요.`,
      gui: '이슈 트래커 앱에서 `리뷰로` 버튼.',
      check: async (ws) => (await practice(ws))?.status === 'review',
    },
  ],

  solution: [
    {
      title: '티켓 보기 · 진행 중',
      commands: ['ticket list', `ticket view ${PRACTICE_KEY}`, `ticket move ${PRACTICE_KEY} 진행중`],
      edit: { file: `${TICKET_REPO}/README.md`, find: TYPO, replace: FIXED },
      text: '일을 시작할 때 티켓을 진행 중으로 옮기면 팀 보드에서 누가 무엇을 하는지 보인다. 같은 일을 두 사람이 하지 않게 된다.',
    },
    {
      title: '키가 든 커밋',
      commands: [
        'cd ~/ticket-practice',
        `git commit -am "fix: ${PRACTICE_KEY} README 오타 수정"`,
        'git log --oneline -2',
      ],
      text: '커밋 메시지의 키가 커밋과 티켓을 잇는다. 나중에 git log 를 보는 사람이 왜 바꿨는지 티켓으로 찾아간다.',
    },
    {
      title: '댓글',
      commands: [`ticket comment ${PRACTICE_KEY} 'README 오타 수정, 커밋 fix: ${PRACTICE_KEY}'`],
      text: '무엇을 바꿨는지 한 줄. 리뷰하는 사람은 티켓부터 본다.',
    },
    {
      title: '리뷰로',
      commands: [`ticket move ${PRACTICE_KEY} 리뷰`, `ticket view ${PRACTICE_KEY}`],
      text: '다 했으면 리뷰. 완료는 팀장이 확인하고 옮긴다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '주니어부터는 일을 티켓으로 관리해요. {{yuna}} 님이 이슈 트래커 쓰는 법을 알려 줄 거예요!',
      },
      {
        from: 'yuna',
        text: `최유나입니다. 연습 티켓 ${PRACTICE_KEY} 을 만들어 뒀습니다. 이슈 트래커 앱이나 ticket list 로 보세요. 시작하면 진행 중으로.`,
      },
    ],
    steps: {
      doing: [
        {
          from: 'yuna',
          text: '~/ticket-practice README 에 오타가 있습니다. 고쳐서 커밋. 메시지에 티켓 키를 넣으세요.',
        },
      ],
      commit: [{ from: 'yuna', text: '키가 들어갔네요. 티켓에 무엇을 바꿨는지 댓글 한 줄.' }],
      comment: [{ from: 'yuna', text: '이제 리뷰로 옮기세요. 완료는 팀장님이 확인하고 옮깁니다.' }],
    },
    complete: [
      {
        from: 'yuna',
        text: '이슈 트래커 끝입니다. 진행 중, 키가 든 커밋, 댓글, 리뷰. 앞으로 업무마다 티켓이 생깁니다. PR 에서 커밋에 키가 없으면 제가 코멘트를 답니다.',
      },
    ],
  },
}
