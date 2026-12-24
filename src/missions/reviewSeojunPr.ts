import { myReview, readPrs, seedPr } from '../pr/engine'
import { HOME, REPO_DIR } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { commitToBranch, seedCommuteApp } from '../terminal/seed'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 시니어 · 리뷰 하기 (docs/GAPS_PLAN.md G-8c): 이서준 asks for a review of his PR (a dust alert line
 * in the morning notice). It has two bugs a reviewer should catch: the bad-air threshold is off by
 * one (80 already alerts, though 나쁨 starts at 81) and an empty list of readings divides by zero
 * (the PR says "no readings, no alert"). Read the diff, then leave one review with both bugs by line
 * number, a line of praise for what is good (the constant, the tests), and the right verdict:
 * request changes. Practice for the lead promotion task (`lead-review`), which is done in a file.
 */

export const BRANCH = 'feat/dust-alert'
export const SRC = 'src/DustAlertService.java'
export const TEST = 'test/DustAlertServiceTest.java'
export const SEOJUN = { name: '이서준', email: 'seojun@dativus.example' }

export const SOURCE = `package app.commute;

import java.util.List;

/** 미세먼지가 나쁨이면 출근 알림에 한 줄 더한다. */
public class DustAlertService {
    /** 나쁨: PM10 81 이상 (환경부 기준). */
    private static final int BAD_FROM = 81;

    /** 최근 측정값 평균이 나쁨이면 알림 문구, 아니면 null. 측정값이 없으면 알림 없음. */
    public String alert(List<Integer> readings) {
        int sum = 0;
        for (int r : readings) {
            sum += r;
        }
        int avg = sum / readings.size();
        if (avg >= BAD_FROM - 1) {
            return "미세먼지 나쁨 (" + avg + "). 마스크 챙기세요.";
        }
        return null;
    }
}
`

const TESTS = `package app.commute;

class DustAlertServiceTest {
    private final DustAlertService service = new DustAlertService();

    @Test void 나쁨이면_알림() {
        assertEquals("미세먼지 나쁨 (120). 마스크 챙기세요.", service.alert(List.of(110, 130)));
    }

    @Test void 좋음이면_없음() {
        assertNull(service.alert(List.of(20, 40)));
    }
}
`

const lineOf = (text: string) => SOURCE.split('\n').findIndex((l) => l.includes(text)) + 1
/** The two bugs' lines in the new file (what `gh pr diff` and `cat -n` show). */
export const DIVIDE_LINE = lineOf('sum / readings.size()')
export const BOUNDARY_LINE = lineOf('BAD_FROM - 1')

const BODY = `출근 알림에 미세먼지 나쁨 한 줄 (DTV-131).

- 최근 측정값 평균이 나쁨 (PM10 81 이상) 이면 알림
- 측정값이 없으면 알림 없음
- 테스트 2개`

async function prepare(disk: Disk) {
  await disk.mkdirp(HOME)
  if (!(await disk.exists(`${REPO_DIR}/.git`))) await seedCommuteApp(disk)
  const prs = await readPrs(disk)
  if (prs.some((p) => p.dir === REPO_DIR && p.branch === BRANCH)) return
  const sha = await commitToBranch(disk, {
    branch: BRANCH,
    files: { [SRC]: SOURCE, [TEST]: TESTS },
    message: 'feat: DTV-131 출근 알림에 미세먼지 나쁨 한 줄',
    author: SEOJUN,
    isoDate: '2026-06-15T17:20:00+09:00',
  })
  await seedPr(disk, {
    dir: REPO_DIR,
    branch: BRANCH,
    title: 'feat: 출근 알림에 미세먼지 나쁨 한 줄',
    body: BODY,
    state: 'open',
    sha,
    reviews: [],
    author: '이서준',
  })
}

async function review(ws: Workspace) {
  const pr = (await readPrs(ws.disk)).find((p) => p.dir === REPO_DIR && p.branch === BRANCH)
  return myReview(pr)
}

/** The review names line `n` (L19 · 19번 · :19 · 19줄 …). */
const cites = (body: string, n: number) => new RegExp(`(^|[^0-9])${n}([^0-9]|$)`).test(body)
export const boundaryFound = (body: string) =>
  cites(body, BOUNDARY_LINE) && /80|81|BAD_FROM|경계|>=|이상|초과|- ?1/.test(body)
export const divideFound = (body: string) =>
  cites(body, DIVIDE_LINE) &&
  /0\s*으로|0 나누|비어|빈 |빈목록|empty|isEmpty|size\(\)|나누|ArithmeticException/i.test(body)
export const praised = (body: string) => /좋아|좋네|좋습|좋은|잘 |잘했|깔끔|고마|훌륭|덕분|읽기 쉽|명확/.test(body)

export const reviewSeojunPr: MissionDef = {
  id: 'review-seojun-pr',
  title: '이서준의 PR 리뷰하기',
  summary:
    '이서준이 출근 알림에 미세먼지 한 줄을 더하는 PR 리뷰를 부탁했다. gh pr diff 로 바뀐 곳을 읽고, 버그 두 개를 줄 번호와 함께, 잘한 점 한 줄, 결론 (변경 요청) 을 gh pr review 하나에 남긴다.',
  rank: '시니어',
  skill: 'Git · 코드 리뷰',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'code-review',
  names: [BRANCH, SRC, 'gh pr review'],
  parSeconds: 600,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'read',
      label: 'PR 설명과 바뀐 곳 읽기 (gh pr view · gh pr diff)',
      hint: '`cd ~/commute-app` → `gh pr list` 로 번호 → `gh pr view 번호` (약속: 81 이상 · 측정값 없으면 알림 없음) → `gh pr diff 번호`. 줄 번호는 `gh pr checkout 번호` (브랜치 feat/dust-alert) 다음 `cat -n src/DustAlertService.java`.',
      gui: '**소스 제어** 앱 `PR` 탭에서 이서준의 PR 을 열어 설명과 바뀐 파일 보기.',
      check: async (ws) => ranCommand(ws, ['shell'], /\bgh\s+pr\s+(diff|checkout)\b/) || !!(await review(ws)),
    },
    {
      id: 'submitted',
      label: 'gh pr review 로 리뷰 남기기',
      hint: '`gh pr review 번호 --request-changes -b "…"` (승인이면 `--approve`, 의견만이면 `--comment`). 길면 파일에 써서 `-F review.md`.',
      gui: '터미널 앱에서 `gh pr review 번호 --request-changes -F ~/review.md`.',
      check: async (ws) => !!(await review(ws)),
    },
    {
      id: 'boundary',
      label: `⟦버그 1: 경계값 (L${BOUNDARY_LINE}), 줄 번호와 함께¦버그 하나: 어느 줄이 왜 (L숫자 로 줄 번호와 함께)⟧`,
      hint: `PR 설명은 "81 이상" 인데 \`avg >= BAD_FROM - 1\` 은 80 도 알림이 가요. 리뷰에 \`L${BOUNDARY_LINE}: …\` 처럼 줄 번호를 써요.`,
      gui: '리뷰 본문에 줄 번호와 무엇이 왜 틀렸는지.',
      check: async (ws) => boundaryFound((await review(ws))?.summary ?? ''),
    },
    {
      id: 'divide',
      label: `⟦버그 2: 측정값이 없을 때 (L${DIVIDE_LINE}), 줄 번호와 함께¦버그 또 하나: 어느 줄이 왜 (줄 번호와 함께)⟧`,
      hint: `빈 목록이면 \`readings.size()\` 가 0 이라 나누기에서 ArithmeticException. 설명의 "측정값이 없으면 알림 없음" 과 달라요. \`L${DIVIDE_LINE}: …\`.`,
      gui: '리뷰 본문에 두 번째 줄 번호와 이유.',
      check: async (ws) => divideFound((await review(ws))?.summary ?? ''),
    },
    {
      id: 'praise',
      label: '⟦잘한 점 한 줄 (상수 이름 · 테스트)¦잘한 점도 한 줄⟧',
      hint: '`BAD_FROM` 상수와 테스트 두 개는 좋아요. "상수로 기준을 둔 거 좋아요" 처럼 한 줄.',
      gui: '리뷰 본문에 잘한 점 한 줄.',
      check: async (ws) => praised((await review(ws))?.summary ?? ''),
    },
    {
      id: 'verdict',
      label: '⟦결론: 변경 요청 (--request-changes)¦결론: 이대로 합쳐도 되는지⟧',
      hint: '버그가 있으니 승인이 아니라 변경 요청이에요. 다시 남기면 마지막 리뷰가 결론이 돼요.',
      gui: '`gh pr review 번호 --request-changes -F ~/review.md`.',
      check: async (ws) => {
        const r = await review(ws)
        return !!r && r.state === 'changes' && !r.comment
      },
      async stuck(ws) {
        const r = await review(ws)
        if (r?.state === 'approved')
          return '버그 둘이 남은 채로 승인하면 그대로 운영에 나가요. 다시 `gh pr review 번호 --request-changes -F …` 로 남겨요.'
        if (r?.comment) return '`--comment` 는 결론이 없는 의견이에요. 고쳐야 머지할 수 있으면 `--request-changes`.'
        return null
      },
    },
  ],

  solution: [
    {
      title: 'PR 읽기',
      commands: ['cd ~/commute-app', 'gh pr list', `gh pr view ${BRANCH}`, `gh pr diff ${BRANCH}`],
      text: '번호 (gh pr list) 대신 브랜치 이름을 써도 돼요. 설명이 약속이에요: 81 이상이면 알림, 측정값이 없으면 알림 없음. 코드를 그 약속에 비춰 봐요.',
    },
    {
      title: '줄 번호 보기',
      commands: [`gh pr checkout ${BRANCH}`, 'cat -n src/DustAlertService.java'],
      text: `L${DIVIDE_LINE} 은 빈 목록이면 0 으로 나눠요. L${BOUNDARY_LINE} 은 81 - 1 = 80 부터 알림이 가요.`,
    },
    {
      title: '리뷰 쓰기',
      commands: [
        `echo 'L${BOUNDARY_LINE}: 설명은 81 이상인데 BAD_FROM - 1 이라 80 도 알림이 가요. avg >= BAD_FROM 으로.' > ~/review.md`,
        `echo 'L${DIVIDE_LINE}: 측정값이 비어 있으면 size() 가 0 이라 나누기에서 ArithmeticException 이 나요. 먼저 if (readings.isEmpty()) return null; 과 테스트 하나.' >> ~/review.md`,
        "echo '기준을 BAD_FROM 상수로 둔 거랑 테스트 두 개 좋아요. 위 두 곳만 고치면 승인할게요.' >> ~/review.md",
        'cat ~/review.md',
      ],
      text: '어디가 (줄) · 왜 (약속과 다름) · 어떻게 (고칠 모양). 그리고 잘한 점 한 줄.',
    },
    {
      title: '결론과 함께 남기기',
      commands: ['gh pr review --request-changes -F ~/review.md', 'gh pr view'],
      text: '번호를 빼면 지금 브랜치의 PR 이에요. 버그가 있으면 변경 요청이에요. "괜찮은 것 같아요" 는 결론이 아니에요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '이서준 님이 PR 리뷰를 부탁했어요. 이제 리뷰를 받는 쪽이 아니라 하는 쪽이에요!',
      },
    ],
    steps: {
      read: [{ from: 'angel', text: '설명부터 읽고 코드를 그 약속에 비춰 보면 버그가 잘 보여요.' }],
    },
    complete: [
      {
        from: 'angel',
        text: '이서준 님이 "줄 번호랑 고칠 모양까지 있어서 바로 고쳤어요, 칭찬도 고마워요" 래요. 좋은 리뷰였어요!',
      },
      { from: 'devil', text: '리뷰는 마지막 그물이야. 결론 분명하게, 좋아.' },
    ],
  },
}
