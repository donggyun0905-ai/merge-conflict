import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import type { MissionDef } from './types'

/** A junior's pull request waiting for the player's review. */
export const REVIEW_DIR = `${HOME}/reviews/pr-142`
export const CODE = `${REVIEW_DIR}/refund_api.py`
export const DESCRIPTION = `${REVIEW_DIR}/PR.md`
export const TEMPLATE = `${HOME}/templates/review.md`
export const REVIEW = `${REVIEW_DIR}/REVIEW.md`

export const CODE_PY = `"""환불 API: 상담 에이전트가 부른다. (PR #142)"""
import requests

from db import query

PAYMENT_KEY = 'pk_live_8f3a9c2e7d1b4a6f'
REFUND_LIMIT = 30000


def find_order(order_id):
    return query(f"SELECT * FROM orders WHERE id = '{order_id}'")


def refund(order_id, amount):
    order = find_order(order_id)
    if amount > order['paid']:
        raise ValueError('결제 금액보다 많이 환불할 수 없어요')
    res = requests.post(
        'https://pay.example.com/refunds',
        headers={'Authorization': f'Bearer {PAYMENT_KEY}'},
        json={'order': order_id, 'amount': amount},
        timeout=5,
    )
    return res.json()


def refund_from_agent(order_id, amount):
    """상담 에이전트용: 한도 이상은 상담사 승인으로."""
    if amount > REFUND_LIMIT:
        return {'status': 'needs_human'}
    return refund(order_id, amount)
`

const PR_TEXT = `# PR #142 환불 API 추가

작성: 박지훈 대리 (서비스개발팀)

상담 에이전트가 부를 환불 API 예요. 결제사 연동은 문서대로 했고, 로컬에서 환불 잘 되는 것 확인했습니다.
타임아웃도 5초로 넣었어요. 리뷰 부탁드립니다!

- 회사 정책: 3만 원 이상 환불은 상담사 승인
- 결제사는 네트워크 오류 시 클라이언트가 재시도하라고 안내함 (같은 요청 재시도 시 Idempotency-Key 헤더 권장)
`

export const TEMPLATE_TEXT = `# 코드 리뷰: PR #142

## 결론
(승인 / 변경 요청)

## 코멘트
(L줄번호: 무엇이 문제이고 어떻게 고치면 되는지)

## 좋은 점
(작성자가 잘한 것)
`

/** The problems a lead must catch, by line range in refund_api.py. */
export const ISSUES = [
  { id: 'secret', lines: [6, 6], what: '결제 키를 코드에 직접 씀' },
  { id: 'sql', lines: [11, 11], what: 'f-string 으로 SQL 조립 (인젝션)' },
  { id: 'idempotency', lines: [18, 23], what: '재시도하면 두 번 환불 (Idempotency-Key 없음)' },
  { id: 'limit', lines: [29, 29], what: '> 라서 정확히 3만 원은 자동 환불됨 (>= 여야 함)' },
] as const

const FILLED = `# 코드 리뷰: PR #142

## 결론
변경 요청

## 코멘트
- L6: 결제 키가 코드에 그대로 있어요. 저장소에 올라가면 유출이에요. 환경변수(os.environ)로 읽고, 이 키는 결제사에서 바로 폐기 · 재발급해 주세요.
- L11: f-string 으로 SQL 을 만들면 인젝션이 돼요. query("... WHERE id = ?", order_id) 처럼 자리표시자로 넘겨 주세요.
- L18: 결제사가 재시도를 권장하는데 Idempotency-Key 가 없어서, 타임아웃 뒤 재시도하면 두 번 환불돼요. order_id 로 키를 만들어 헤더에 넣어 주세요.
- L29: 정책은 "3만 원 이상" 상담사 승인인데 > 라서 정확히 30,000원은 자동 환불돼요. >= 로 바꾸고 경계값 테스트도 하나 넣어 주세요.

## 좋은 점
결제 금액보다 큰 환불을 막은 것, 타임아웃을 넣은 것 좋아요. 함수가 작게 잘 나뉘어 있어서 리뷰하기 편했어요.
`

async function prepare(disk: Disk) {
  await disk.mkdirp(REVIEW_DIR)
  await disk.mkdirp(`${HOME}/templates`)
  const files: Record<string, string> = { [CODE]: CODE_PY, [DESCRIPTION]: PR_TEXT, [TEMPLATE]: TEMPLATE_TEXT }
  for (const [path, text] of Object.entries(files)) if (!(await disk.exists(path))) await disk.writeText(path, text)
}

/** Line numbers a review comment points at (`L18`, `L18-23`, `18번째 줄`, `18행`). */
function referencedLines(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(/L(\d+)(?:\s*[-~]\s*L?(\d+))?/g)) {
    const a = Number(m[1])
    const b = m[2] ? Number(m[2]) : a
    for (let n = Math.min(a, b); n <= Math.max(a, b) && n - a < 20; n++) out.push(n)
  }
  for (const m of text.matchAll(/(\d+)\s*(?:번째\s*줄|번\s*줄|행)/g)) out.push(Number(m[1]))
  return out
}

/** Which of ISSUES a review catches. */
export function caught(doc: string): string[] {
  const comments = sectionBody(doc, '코멘트') ?? ''
  const lines = referencedLines(comments)
  return ISSUES.filter((i) => lines.some((n) => n >= i.lines[0] && n <= i.lines[1])).map((i) => i.id)
}

/** Requests changes, points at every problem, and says what was done well. */
export function reviewOk(doc: string | null): boolean {
  if (!doc) return false
  const verdict = sectionBody(doc, '결론') ?? ''
  if (!/변경\s*요청|request\s*changes/i.test(verdict)) return false
  if (!sectionBody(doc, '좋은 점')) return false
  return caught(doc).length === ISSUES.length
}

async function reviewed(ws: Workspace): Promise<boolean> {
  return reviewOk(await ws.disk.readText(REVIEW).catch(() => null))
}

async function codeUntouched(ws: Workspace): Promise<boolean> {
  return (await ws.disk.readText(CODE).catch(() => '')) === CODE_PY
}

export const leadReview: MissionDef = {
  id: 'lead-code-review',
  title: '[진급 과제] 환불 API 코드 리뷰',
  summary:
    '리드는 직접 고치는 사람이 아니라 팀이 실수하지 않게 하는 사람이다. 박지훈 대리의 환불 API PR 을 리뷰해서, 운영에 나가면 사고가 될 곳을 모두 짚는다.',
  rank: '시니어',
  skill: '코드 리뷰 · 보안',
  service: 'Dativus',
  from: 'devil',
  chapter: 'code-review',
  names: ['~/reviews/pr-142/REVIEW.md'],
  parSeconds: 600,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'review',
      label: '문제를 모두 짚은 리뷰 REVIEW.md 쓰기 (결론 · 줄 번호 코멘트 · 좋은 점)',
      hint: '`cd ~/reviews/pr-142` → `cat PR.md` → `grep -n "" refund_api.py` 로 줄 번호와 함께 읽어요. `cp ~/templates/review.md REVIEW.md` → `code REVIEW.md`. 코멘트는 `L6: ...` 처럼 줄 번호로. 보안 두 곳, PR.md 의 결제사 안내, 정책 경계값을 봐요.',
      check: reviewed,
    },
    {
      id: 'hands-off',
      label: '코드는 작성자가 고치게 두기 (refund_api.py 그대로)',
      hint: '리뷰어가 직접 고쳐 버리면 작성자는 배우지 못해요. refund_api.py 는 건드리지 말고 코멘트로 남겨요.',
      check: codeUntouched,
    },
  ],

  solution: [
    {
      title: 'PR 읽기',
      commands: ['cd ~/reviews/pr-142', 'cat PR.md', 'grep -n "" refund_api.py'],
      text: 'PR 설명부터: 정책(3만 원 이상은 사람)과 결제사 안내(재시도 시 Idempotency-Key). 코드를 그 약속에 비춰 읽는다.',
    },
    {
      title: '리뷰 쓰기',
      commands: ['cp ~/templates/review.md REVIEW.md'],
      edit: { file: REVIEW, find: TEMPLATE_TEXT, replace: FILLED },
      text: 'L6 키 하드코딩 · L11 SQL 인젝션 · L18 재시도 시 중복 환불 · L29 경계값. 무엇이 왜 문제인지와 고치는 방법을 같이 쓰고, 잘한 점도 남긴다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '리드 심사 과제다. 박 대리 환불 API PR, 네가 리뷰해. 운영 나가서 돈 새면 리뷰어 책임이야. 고치지 말고 리뷰로 짚어. ~/reviews/pr-142',
      },
      {
        from: 'angel',
        text: '리뷰 양식은 ~/templates/review.md 에 있어요. 줄 번호로 짚고, 박 대리님이 잘한 것도 꼭 적어 줘요. 리뷰는 사람을 키우는 일이에요',
      },
    ],
    complete: [
      {
        from: 'devil',
        text: '…넷 다 잡았네. 박 대리가 리뷰 보고 키부터 폐기했대. 면접 준비해.',
      },
      { from: 'angel', text: '박 대리님이 리뷰 덕분에 많이 배웠대요! 이제 면접만 남았어요' },
    ],
  },
}
