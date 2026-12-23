import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { hasConflictMarkers } from '../terminal/git'
import { COWORKER, DEVIL, DUST_GRADE_PATH, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import { commitsOn, fileInCommit, isMerging, onBranch, pushedFile, workingFile } from './helpers'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

const RELEASE = 'release/1.4'
const EMOJI = 'feat/dust-emoji'

const header = `package commute;

/**
 * 미세먼지(PM10) 농도로 등급을 계산한다.
 * 환경부 기준 (단위: ㎍/㎥)
 *   좋음 0~30 / 보통 31~80 / 나쁨 81~150 / 매우 나쁨 151 이상
 */
public class DustGrade {

    public static String of(int pm10) {
`
const footer = `    }
}
`
const RELEASE_BODY = `        if (pm10 <= 30) return "좋음";
        if (pm10 <= 80) return "보통";
        if (pm10 <= 150) return "나쁨";
        return "매우 나쁨";
`
const EMOJI_BODY = `        if (pm10 <= 80) return "좋음 😀";
        if (pm10 <= 80) return "보통 🙂";
        if (pm10 <= 150) return "나쁨 😷";
        return "매우 나쁨 😱";
`

/** Both fixes together: the right thresholds and the emoji. */
export function resolvedOk(src: string | null): boolean {
  if (!src || hasConflictMarkers(src)) return false
  return (
    /pm10\s*<=\s*30\s*\)\s*return\s*"좋음 😀"/.test(src) &&
    /pm10\s*<=\s*80\s*\)\s*return\s*"보통 🙂"/.test(src) &&
    /pm10\s*<=\s*150\s*\)\s*return\s*"나쁨 😷"/.test(src) &&
    src.includes('"매우 나쁨 😱"') &&
    !/<=\s*80\s*\)\s*return\s*"좋음/.test(src)
  )
}

/** The release branch (with the grade fix) and a coworker's emoji branch, both off main. */
async function prepareBranches(disk: Disk) {
  if (!(await branchExists(disk, RELEASE))) {
    await commitToBranch(disk, {
      branch: RELEASE,
      files: { [DUST_GRADE_PATH]: header + RELEASE_BODY + footer },
      message: 'fix: 미세먼지 등급 기준 수정 (#12)',
      author: DEVIL,
      isoDate: '2026-11-28T18:10:00+09:00',
    })
  }
  if (!(await branchExists(disk, EMOJI))) {
    await commitToBranch(disk, {
      branch: EMOJI,
      files: { [DUST_GRADE_PATH]: header + EMOJI_BODY + footer },
      message: 'feat: 미세먼지 등급에 이모지 표시',
      author: COWORKER,
      isoDate: '2026-11-27T14:20:00+09:00',
    })
  }
}

async function mergedEmoji(ws: Workspace): Promise<boolean> {
  const emoji = (await commitsOn(ws, EMOJI))[0]?.oid
  return !!emoji && (await commitsOn(ws, RELEASE)).some((c) => c.oid === emoji)
}

/** The release branch has the coworker's work, with both fixes in the file. */
async function releaseOk(ws: Workspace): Promise<boolean> {
  const head = (await commitsOn(ws, RELEASE))[0]
  return !!head && (await mergedEmoji(ws)) && resolvedOk(await fileInCommit(ws, head.oid, DUST_GRADE_PATH))
}

export const releaseMerge: MissionDef = {
  id: 'release-merge-conflict',
  title: '릴리스 브랜치에 이모지 기능 합치기',
  summary: 'release/1.4 에 박 대리의 feat/dust-emoji 를 merge 하고, 같은 줄을 고친 충돌을 정리해서 올린다.',
  rank: '인턴',
  skill: 'Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'collab-merge',
  names: ['release/1.4', 'feat/dust-emoji'],
  parSeconds: 300,
  parCommands: 10,

  async setup(disk) {
    await disk.mkdirp(HOME)
    await seedCommuteApp(disk)
    await prepareBranches(disk)
  },
  prepareWork: prepareBranches,

  steps: [
    {
      id: 'switch',
      label: 'release/1.4 브랜치로 이동하기',
      hint: '`git branch` 로 목록을 보고 `git switch release/1.4`',
      check: async (ws) => (await onBranch(ws, RELEASE)) || (await mergedEmoji(ws)),
    },
    {
      id: 'merge',
      label: 'feat/dust-emoji 합치기 (merge)',
      hint: '`git merge feat/dust-emoji`. 충돌(CONFLICT)이 나도 정상이에요!',
      check: async (ws) => ((await onBranch(ws, RELEASE)) && (await isMerging(ws))) || (await mergedEmoji(ws)),
    },
    {
      id: 'resolve',
      label: '충돌 정리하기 (기준은 30, 이모지는 살리기)',
      hint: '`code src/DustGrade.java`. `<<<<<<<` 부터 `>>>>>>>` 까지가 충돌 부분이에요. 위는 release(기준 30), 아래는 박 대리(이모지). 둘 다 살려서 `if (pm10 <= 30) return "좋음 😀";` … 처럼 만들고 표시 줄은 모두 지워요.',
      check: async (ws) =>
        (await releaseOk(ws)) || ((await onBranch(ws, RELEASE)) && resolvedOk(await workingFile(ws, DUST_GRADE_PATH))),
      stuck: async (ws) => {
        if (!(await onBranch(ws, RELEASE))) return null
        const src = await workingFile(ws, DUST_GRADE_PATH)
        if (!src || hasConflictMarkers(src)) return null
        const again = (await isMerging(ws))
          ? '고쳐서 저장하면 돼요.'
          : '벌써 커밋했어도 괜찮아요. 고쳐서 저장하고 `git commit -am "fix: 등급 기준 30"` 으로 한 번 더 커밋해요.'
        if (/<=\s*80\s*\)\s*return\s*"좋음/.test(src))
          return `표시 줄은 잘 지웠어요. 그런데 "좋음" 기준이 80 으로 돌아갔어요. 첫날 고친 그 버그예요! 30 이어야 해요. ${again}`
        if (!src.includes('😀'))
          return `표시 줄은 잘 지웠어요. 그런데 박 대리의 이모지가 사라졌어요. 둘 다 살려야 해요. ${again}`
        return `등급 네 줄이 기준 30 · 80 · 150 과 이모지를 다 갖고 있는지 다시 봐요. ${again}`
      },
    },
    {
      id: 'commit',
      label: 'merge 커밋 만들기',
      hint: '`git add src/DustGrade.java` 다음 `git commit -m "merge: feat/dust-emoji into release/1.4"`',
      check: async (ws) => {
        // The merge commit itself, or a fix committed after it.
        const merge = (await commitsOn(ws, RELEASE)).some((c) => c.commit.parent.length === 2)
        return merge && (await releaseOk(ws))
      },
    },
    {
      id: 'push',
      label: 'release/1.4 push 하기',
      hint: '`git push origin release/1.4`',
      check: async (ws) => pushedFile(ws, DUST_GRADE_PATH, resolvedOk, RELEASE),
    },
  ],

  solution: [
    {
      title: '브랜치 살펴보기',
      commands: ['cd commute-app', 'git branch', 'git log --oneline feat/dust-emoji'],
      text: 'release/1.4 는 이번 주 배포할 코드, feat/dust-emoji 는 박 대리가 만든 기능 브랜치예요.',
    },
    {
      title: 'release 로 이동',
      commands: ['git switch release/1.4', 'cat src/DustGrade.java'],
      text: '여기엔 1일 차에 고친 "좋음 = 30 이하" 기준이 이미 들어가 있어요.',
    },
    {
      title: '합치기',
      commands: ['git merge feat/dust-emoji', 'git status'],
      text: '두 브랜치가 같은 줄을 서로 다르게 고쳐서 git이 자동으로 못 합쳐요. 이게 merge conflict.',
    },
    {
      title: '충돌 정리',
      commands: ['code src/DustGrade.java'],
      edit: {
        file: '/home/intern/commute-app/src/DustGrade.java',
        find: `<<<<<<< ${RELEASE}
${RELEASE_BODY}=======
${EMOJI_BODY}>>>>>>> ${EMOJI}
`,
        replace: RELEASE_BODY.replace('"좋음"', '"좋음 😀"')
          .replace('"보통"', '"보통 🙂"')
          .replace('"나쁨"', '"나쁨 😷"')
          .replace('"매우 나쁨"', '"매우 나쁨 😱"'),
      },
      text: '`<<<<<<<`, `=======`, `>>>>>>>` 사이를 읽고 둘의 의도를 모두 살려요: 기준은 release(30), 글자는 박 대리(이모지). 표시 줄은 전부 지우고 Ctrl+S.',
    },
    {
      title: 'merge 커밋',
      commands: ['git add src/DustGrade.java', 'git status', 'git commit -m "merge: feat/dust-emoji into release/1.4"'],
      text: '충돌이 남아 있으면 커밋이 거절돼요. 이 커밋은 부모가 둘인 merge 커밋이 돼요.',
    },
    {
      title: 'push',
      commands: ['git push origin release/1.4'],
      text: '배포 담당(실장님)이 이 브랜치를 그대로 배포해요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        at: '09:03',
        text: '오늘 배포 날이야. 박 대리가 만든 `feat/dust-emoji` 를 `release/1.4` 에 합쳐서 올려. 박 대리는 오늘 휴가다.',
        prompt: 'd-release',
      },
      {
        from: 'angel',
        at: '09:07',
        text: '합치는 건 `git merge` 예요. 둘이 같은 줄을 고쳤으면 충돌이 날 텐데, 당황하지 말고 위키 「Git 협업」의 충돌 해결 부분을 봐요!',
      },
    ],
    steps: {
      merge: [
        {
          from: 'angel',
          text: '충돌 났죠? 정상이에요 `code src/DustGrade.java` 로 열면 `<<<<<<<` 표시가 보일 거예요. 두 쪽 다 살려야 해요.',
        },
      ],
      resolve: [{ from: 'angel', text: '깔끔하게 정리했네요! 이제 `git add` 하고 커밋하면 merge 끝.' }],
      commit: [{ from: 'devil', text: '부모 둘 달린 커밋 확인. push.' }],
    },
    complete: [
      {
        from: 'devil',
        text: '배포 나갔다. 기준도 맞고 이모지도 나오고. …충돌 처리 깔끔했어.',
        prompt: 'd-release-done',
      },
      { from: 'angel', text: 'Merge Conflict 첫 해결 축하해요!! 이 게임 제목이 왜 그런지 알겠죠? ㅎㅎ' },
    ],
    prompts: {
      'd-release': [
        {
          text: '네, 배포 전에 끝내겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '점심 전에.' }],
        },
        {
          text: '박 대리님 휴가인데 제가 해도 되나요?',
          effects: { devil: -2, angel: 2 },
          reactions: [
            { from: 'devil', text: '되니까 시키는 거야.' },
            { from: 'angel', text: '괜찮아요, 막히면 저 불러요!' },
          ],
        },
      ],
      'd-release-done': [
        {
          text: '감사합니다! 충돌 처음 봐서 떨렸어요.',
          effects: { devil: 3 },
          reactions: [{ from: 'devil', text: '앞으로 매주 볼 거야.' }],
        },
        {
          text: '박 대리님께도 공유해 둘게요.',
          effects: { devil: 5, angel: 3 },
          reactions: [{ from: 'devil', text: '그래. 그게 협업이야.' }],
        },
      ],
    },
  },
}
