import type { Disk } from '../../terminal/fs'
import type { StaffId } from '../staff'
import type { TeamCard, TeamCheck, TeamRole, TeamStep } from './types'

/**
 * The morning standup (데일리 스크럼): every team project has one right after the card is taken.
 * Each person says what they did yesterday, what they do today and what blocks them, in a minute.
 */
export function standupStep(card: string): TeamStep {
  return {
    label: `아침 스탠드업: 팀원들 이야기를 듣고, 내 차례에 오늘 할 일 (${card}) 말하기`,
    hint: `board standup → board standup "어제 SPEC 읽음 · 오늘 ${card} 시작 · 막힌 것 없음"`,
    gui: '팀 보드 앱 → "스탠드업" → 아래 칸에 내 말 쓰고 "말하기"',
    teach:
      '회사는 매일 아침 15분 스탠드업 (데일리 스크럼) 으로 시작해요. 한 사람씩 어제 한 일 · 오늘 할 일 · 막힌 것만 짧게 말해요. 긴 이야기는 끝나고 따로 해요. 내 말에는 카드 번호를 넣어야 팀이 보드에서 바로 찾아요.',
    check: [{ standup: { mentions: [card] } }],
    solve: [{ sh: 'board standup' }, { sh: `board standup "어제 SPEC 읽음 · 오늘 ${card} 시작 · 막힌 것 없음"` }],
  }
}

/** One card's work in a project where each coworker's card is a different file (no conflict). */
export interface RoleWork {
  card: TeamCard
  /** The coworker who does it when the player does not. */
  by: StaffId
  /** The finished files (their branch). */
  done: Record<string, string>
  /** The player's steps for the card, between the branch and the commit. */
  work: TeamStep[]
  /** Files the commit adds. */
  add: string[]
  /** What the commit must hold. */
  committed: (branch: string) => TeamCheck[]
}

/**
 * Roles for a three-card project: the player takes one card, the coworkers do the other two (one
 * merged while the player works, one after the player's merge), and `finale` (the integration and
 * the demo) closes it. The player's PR is behind main, so they bring main in before the merge.
 */
export function relayRoles(o: {
  dir: string
  all: RoleWork[]
  /** Said when the card is taken (what this project is, where the card sits). */
  intro: (mine: RoleWork) => string
  /** Said when the last coworker card is in. */
  together: string
  finale: TeamStep[]
}): TeamRole[] {
  const steps = (mine: RoleWork): TeamStep[] => {
    const [first, second] = o.all.filter((w) => w !== mine) as [RoleWork, RoleWork]
    const b = mine.card.branch
    const id = mine.card.id
    return [
      {
        label: `요구사항을 읽고, 팀 보드에서 내 카드 ${id} 가져오기`,
        hint: `cd ${o.dir} → cat SPEC.md → board → board take ${id}`,
        gui: `팀 보드 앱 → ${id} 카드의 "내가 할게요"`,
        teach: o.intro(mine),
        check: [{ card: { id, owner: 'me', state: 'doing' } }],
        solve: [{ sh: 'cat SPEC.md' }, { sh: `board take ${id}` }],
      },
      standupStep(id),
      {
        label: `카드 브랜치 ${b} 만들기`,
        hint: `git switch -c ${b}`,
        gui: `소스 제어 앱 → 저장소 탭에서 ${o.dir} 열기 → 브랜치 탭 → ${b} 만들고 이동`,
        teach: '늘 그렇듯 main 이 아니라 카드 브랜치에서 일해요. 브랜치 이름은 팀 규칙 그대로예요.',
        check: [{ gitRef: { ref: b } }],
        solve: [{ sh: `git switch -c ${b}` }],
      },
      ...mine.work,
      {
        label: '내 카드 파일을 feat: 로 커밋',
        hint: `git status → git add ${mine.add.join(' ')} → git commit -m "feat: ${id} …"`,
        gui: '소스 제어 앱 변경 사항 탭 → 내 파일만 스테이징 → feat: 메시지로 커밋',
        teach:
          '내 카드에 필요한 파일만 골라 커밋해요. 시험하다 생긴 파일까지 올리면 리뷰어가 무엇이 바뀐 건지 헷갈려요.',
        check: [...mine.committed(b), { gitRef: { ref: b, contains: 'feat' } }],
        solve: [
          { sh: 'git status' },
          { sh: `git add ${mine.add.join(' ')}` },
          { sh: `git commit -m "feat: ${id} ${mine.card.title}"` },
        ],
        then: [
          { merge: { card: first.card.id } },
          {
            say: {
              from: first.by,
              text: `${first.card.id} (${first.card.role}) 머지했어요. main 이 앞서 있을 거예요.`,
            },
          },
        ],
      },
      {
        label: 'push 하고 PR 열기',
        hint: `git push origin ${b} → board pr ${id}`,
        gui: '소스 제어 앱 브랜치 탭 "push" → 팀 보드 앱 "PR 열기"',
        teach: 'push 하고 PR 을 열어요. 보드가 "main 보다 뒤처져 있어요" 라고 하면 다음 단계에서 최신 main 을 받아요.',
        check: [{ pushed: { branch: b } }, { card: { id, state: 'review' } }],
        solve: [{ sh: `git push origin ${b}` }, { sh: `board pr ${id}` }],
      },
      {
        label: '최신 main 을 받아 (git merge main) 다시 push',
        hint: `git merge main (다른 파일이라 충돌 없이 합쳐져요) → git log --oneline → git push origin ${b}`,
        gui: '소스 제어 앱 브랜치 탭 → main "합치기" → "push"',
        teach: `${first.card.id} 가 먼저 들어가서 main 이 바뀌었어요. 다른 파일이라 충돌은 없지만, 머지 전에 최신 main 을 받아 같이 돌아가는지 보는 게 팀 규칙이에요.`,
        check: [{ upToDate: { branch: b } }, { pushed: { branch: b } }],
        solve: [{ sh: 'git merge main' }, { sh: `git push origin ${b}` }],
      },
      {
        label: '리뷰 승인을 받고 PR 머지',
        hint: `board merge ${id}`,
        gui: `팀 보드 앱 ${id} 카드 → "머지"`,
        teach: '승인과 최신 push 가 있으면 머지돼요.',
        check: [{ card: { id, state: 'done' } }],
        solve: [{ sh: `board merge ${id}` }],
        then: [
          { merge: { card: second.card.id } },
          { say: { from: 'angel', text: `${second.card.id} 도 머지됐어요. ${o.together}` } },
        ],
      },
      ...o.finale,
    ]
  }
  return o.all.map((mine) => ({
    card: mine.card.id,
    name: mine.card.role,
    helper: mine.by,
    steps: steps(mine),
    branches: o.all
      .filter((w) => w !== mine)
      .map((w) => ({
        card: w.card.id,
        by: w.by,
        commits: [{ message: `feat: ${w.card.id} ${w.card.title}`, files: w.done }],
      })),
    cards: o.all.map((w) => ({ ...w.card, owner: w === mine ? null : w.by, state: w === mine ? 'todo' : 'doing' })),
  }))
}

/** Remove a file or a folder and everything in it (nothing if it is not there). */
export async function removeTree(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}
