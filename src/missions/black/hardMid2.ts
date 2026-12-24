import type { BlackSpec } from './kit'
import { dealt } from './deal'
import type { Dealt } from './deal'

/** 지옥회사 미들의 새 하드 업무 (H-5): 덮어쓴 기록 · 비밀이 든 이미지 · 느린 API · 섞인 시각. */
const ANSWERS = { 'answers/README.md': '여기에 답 파일을 둬요.\n' }
const sh = (s: string) => ({ sh: s })
const sql = (s: string) => ({ sql: s })
const csv = (head: string, rows: (string | number)[][]) => [head, ...rows.map((r) => r.join(','))].join('\n') + '\n'
const edit = (file: string, find: string, replace: string) => ({ edit: { file, find, replace } })

// ── 1. 강제로 덮어쓴 기록 ──

export const forcePush = dealt((pick): BlackSpec => {
  /** The commit that must not come back is not always the middle one. */
  const BAD = pick(1, 0, 2, 1)
  const CARD_FILE = pick('card.py', 'wallet.py', 'payer.py', 'checkout.py')
  const CARD_NAME = CARD_FILE.slice(0, -3)
  const FEE_OLD = 'def fee(amount):\n    """수수료 3.3%. 원 아래는 버려요."""\n    return amount * 0.033\n'
  const FEE_NEW = 'def fee(amount):\n    """수수료 3.3%. 원 아래는 버려요."""\n    return amount * 33 // 1000\n'
  const CARD = 'def pay(card, amount):\n    return {"card": card[-4:], "amount": amount}\n'
  const CARD_DEBUG =
    'def pay(card, amount):\n    print("DEBUG", card, amount)\n    return {"card": card[-4:], "amount": amount}\n'
  const CLOSE =
    'def can_close(rows):\n    """모두 확인된 정산만 마감해요."""\n    return bool(rows) and all(r["checked"] for r in rows)\n'
  /** Oldest first: two worth saving, and the one that prints card numbers. */
  const LOST = [
    { message: 'fix: 수수료 반올림', files: { 'fee.py': FEE_NEW } },
    { message: 'feat: 마감 확인', files: { 'close.py': CLOSE } },
  ] as { message: string; files: Record<string, string> }[]
  LOST.splice(BAD, 0, { message: 'debug: 카드번호 출력', files: { [CARD_FILE]: CARD_DEBUG } })
  const LOST_FILES = LOST.map((c) => Object.keys(c.files)[0]!)
  const GOOD = LOST.filter((_, i) => i !== BAD)
  /** How each is called from the rescue branch. */
  const REF = ['rescue~2', 'rescue~1', 'rescue']
  const GOOD_REFS = REF.filter((_, i) => i !== BAD)
  const TEST_SETTLE = `"""되살린 코드 테스트. 실행: python3 test_settle.py (테스트는 고치지 마세요)"""
import contextlib
import io

from ${CARD_NAME} import pay
from close import can_close
from fee import fee

assert fee(10_000) == 330 and fee(9_999) == 329, '수수료는 원 아래를 버려요'
assert can_close([{'checked': True}]) and not can_close([]) and not can_close([{'checked': False}])
out = io.StringIO()
with contextlib.redirect_stdout(out):
    assert pay('4000123412341234', 500) == {'card': '1234', 'amount': 500}
assert out.getvalue() == '', '카드번호를 로그에 찍으면 안 돼요'
print('OK — settle')
`
  const GUARD_BUG = `    return True
`
  const GUARD_FIX = `    if not force:
        return True
    if branch in PROTECTED:
        return False
    return remote_seen == remote_now
`
  const PUSH_GUARD = `"""이 push 를 받아도 되나."""

PROTECTED = {'main', 'release'}


def allow(branch, force, remote_seen, remote_now):
    """remote_seen: 올리는 사람이 마지막으로 본 원격 커밋, remote_now: 지금 원격 커밋.

    - 보통 push 는 받아요 (덮어쓰지 않으니까요).
    - main 과 release 는 강제로 올릴 수 없어요.
    - 다른 브랜치의 강제 push 는, 그사이 남이 올린 것이 없을 때만 (--force-with-lease 처럼).
    """
${GUARD_BUG}`
  const TEST_PUSH = `"""push_guard.py 테스트. 실행: python3 test_push_guard.py (테스트는 고치지 마세요)"""
from push_guard import allow

assert allow('main', False, 'a', 'b') is True
assert allow('main', True, 'a', 'a') is False, 'main 은 강제로 올릴 수 없어요'
assert allow('release', True, 'a', 'a') is False
assert allow('feat/x', True, 'a', 'a') is True
assert allow('feat/x', True, 'a', 'b') is False, '그사이 남이 올린 커밋이 사라져요'
print('OK — push_guard')
`

  return {
    id: 'black-force-push',
    title: '사라진 하루',
    summary:
      '실장이 강제로 올려 동료의 커밋 셋이 main 에서 사라졌다. reflog 로 찾아 되살리되, 그 뒤에 올라온 일은 지키고, 돌아오면 안 되는 커밋은 두고 온다.',
    rank: 'mid',
    skill: 'Git',
    chapter: 'collab-restore',
    culture: 'main 에는 누구도 강제로 올릴 수 없다',
    names: ['rescue', 'push_guard.py', 'RULES.md'],
    order:
      'push 가 안 된다고 빨간 글씨가 뜨길래 `--force` 붙였더니 되더라? 근데 서리안이 어제 한 게 없어졌대. 네가 다시 짜. 오늘 안에.',
    advice:
      '다시 짜지 않아도 돼요. Git 은 커밋을 바로 버리지 않아요. 이 PC 의 `git reflog` 에 HEAD 가 있던 자리가 다 남아 있어요. 그 뒤에 올라온 커밋도 잃지 않게 조심해요.',
    done: [
      '하루치가 돌아왔다고? 10분 만에? …그럼 다음에도 `--force` 써도… 아, 이제 안 된다고.',
      '되살릴 것과 두고 올 것을 가려냈어요. 카드번호를 찍는 커밋까지 돌아왔으면 더 큰 일이었을 거예요.',
    ],
    files: { ...ANSWERS, 'test_settle.py': TEST_SETTLE, 'push_guard.py': PUSH_GUARD, 'test_push_guard.py': TEST_PUSH },
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 정산', files: { 'fee.py': FEE_OLD, [CARD_FILE]: CARD } },
            { message: 'docs: 규칙', files: { 'RULES.md': '# 저장소 규칙\n' } },
            ...LOST.map((c) => ({ ...c, branch: 'lost' })),
            { message: 'feat: 실장 배너', files: { 'banner.txt': '오늘도 야근 화이팅\n' }, branch: 'main' },
            { message: 'fix: 환불 문구', files: { 'refund.txt': '3일 안에 돌려드려요.\n' }, branch: 'main' },
          ],
          overwritten: 'lost',
        },
      },
    ],
    steps: [
      {
        label: '덮어쓰기 바로 앞의 커밋을 찾아 rescue 브랜치 만들기 (main 은 그대로)',
        hint: '`git reflog` 에서 "reset: moving to …" 바로 앞 (아랫줄) 의 해시가 잃은 마지막 커밋이에요. `git branch rescue <해시>`',
        check: [
          { gitRef: { ref: 'rescue', contains: LOST[2]!.message, commits: 5 } },
          { gitRef: { ref: 'main', contains: 'fix: 환불 문구' } },
        ],
        solve: [sh('git reflog'), sh('git branch rescue HEAD@{3}')],
        note: '브랜치는 커밋에 붙인 이름표예요. 이름표를 붙여 두면 청소 (gc) 에도 사라지지 않아요.',
      },
      {
        label: '그 커밋들이 바꾼 파일 이름 셋 → answers/files.txt (한 줄에 하나)',
        hint: '`git log --oneline rescue` 로 커밋을 보고, `git show rescue` · `git show rescue~1` · `git show rescue~2` 로 저마다 바꾼 파일을 봐요. 줄은 `echo 파일 >> answers/files.txt` 로 더해요.',
        check: [{ lines: { file: 'answers/files.txt', equals: LOST_FILES } }],
        solve: [
          sh('git log --oneline rescue'),
          sh('git show rescue'),
          sh('git show rescue~1'),
          sh('git show rescue~2'),
          ...LOST_FILES.map((f, i) => sh(`echo ${f} ${i ? '>>' : '>'} answers/files.txt`)),
        ],
        note: '되살리기 전에 무엇이 들어 있는지 봐요. 셋 중 하나는 이상했을 거예요.',
      },
      {
        label: '되살리면 안 되는 커밋이 바꾼 파일 → answers/skip.txt',
        hint: '셋 중에 손님의 정보를 로그에 찍는 커밋이 있어요. `git show` 로 셋을 다시 봐요.',
        check: [{ answer: CARD_FILE, file: 'answers/skip.txt' }],
        solve: [sh(`git show ${REF[BAD]}`), sh(`echo ${CARD_FILE} > answers/skip.txt`)],
        note: '잠깐 보려고 넣은 카드번호 출력이에요. 통째로 되돌렸다면 이것까지 운영에 나갔어요.',
      },
      {
        label: '필요한 두 커밋만 main 에 옮기기 (그 뒤에 올라온 두 커밋은 그대로)',
        hint: `main 에서 오래된 것부터 \`git cherry-pick ${GOOD_REFS[0]}\`, 다음 \`git cherry-pick ${GOOD_REFS[1]}\``,
        check: [
          ...[...GOOD.map((c) => c.message), 'feat: 실장 배너', 'fix: 환불 문구'].map((contains) => ({
            gitRef: { ref: 'main', contains },
          })),
          { gitRef: { ref: 'main', lacks: LOST[BAD]!.message } },
          { git: { ref: 'main', file: CARD_FILE, equals: CARD } },
        ],
        solve: GOOD_REFS.map((r) => sh(`git cherry-pick ${r}`)),
        note: '`reset --hard rescue` 로 되돌리면 이번에는 뒤에 올라온 환불 문구가 사라져요. 똑같은 사고를 반대로 내는 셈이에요.',
      },
      {
        label: '되살린 코드 확인하기 (test_settle.py)',
        hint: '`python3 test_settle.py`. 실패하면 앞 단계에서 빠진 커밋이나 더 들어온 커밋이 있는 거예요.',
        check: [{ pythonPass: 'test_settle.py' }],
        solve: [sh('python3 test_settle.py')],
        note: '커밋이 돌아온 것과 코드가 도는 것은 달라요. 돌려 보고 나서 "되살렸다" 고 말해요.',
      },
      {
        label: 'push_guard.py 고치기: 다시는 덮어쓰지 못하게 (test_push_guard.py)',
        hint: '설명의 세 줄을 차례로 옮겨요: `force` 가 아니면 True, `branch in PROTECTED` 면 False, 나머지는 `remote_seen == remote_now`. 고친 뒤 `python3 test_push_guard.py`',
        check: [{ pythonPass: 'test_push_guard.py' }],
        solve: [
          edit('push_guard.py', `    """\n${GUARD_BUG}`, `    """\n${GUARD_FIX}`),
          sh('python3 test_push_guard.py'),
        ],
        note: '내 브랜치라도 `--force` 대신 `--force-with-lease` 를 써요. 내가 못 본 커밋이 있으면 멈춰 줘요.',
      },
      {
        label:
          'RULES.md 에 "강제 push:" 로 시작하는 줄과 "되살리기:" 로 시작하는 줄을 더하고, 파일 넷 (push_guard.py · test_push_guard.py · test_settle.py · RULES.md) 을 main 에 커밋',
        hint: '`echo "강제 push: …" >> RULES.md`, `echo "되살리기: …" >> RULES.md`, `git add push_guard.py test_push_guard.py test_settle.py RULES.md`, `git commit -m "docs: 강제 push 막기"`',
        check: [
          { gitFile: { ref: 'main', file: 'RULES.md', contains: ['강제 push: ', '되살리기: '] } },
          { gitFile: { ref: 'main', file: 'push_guard.py', contains: ['PROTECTED:', 'remote_seen == remote_now'] } },
          { gitFile: { ref: 'main', file: 'test_push_guard.py', contains: ['from push_guard'] } },
          { gitFile: { ref: 'main', file: 'test_settle.py', contains: ['from close'] } },
        ],
        solve: [
          sh('echo "강제 push: main 과 release 는 안 돼요" >> RULES.md'),
          sh('echo "되살리기: git reflog 로 찾아 branch 부터 붙여요" >> RULES.md'),
          sh('git add push_guard.py test_push_guard.py test_settle.py RULES.md'),
          sh('git commit -m "docs: 강제 push 막기"'),
        ],
        note: '다음에 누가 당황했을 때 읽을 두 줄이에요.',
      },
    ],
  }
})

// ── 2. 비밀번호가 든 6GB 이미지 ──

export const imageSecret = dealt((pick): BlackSpec => {
  /** The layer the secret came in with, and the first version that carried it. */
  const LAYER = pick('96e2', 'd41b', '3fa8', 'e05c')
  const V = pick(41, 57, 28, 73)
  const THIEF = pick('198.51.100.23', '198.51.100.61', '203.0.113.140', '198.51.100.9')
  const OTHER = pick('203.0.113.77', '203.0.113.18', '198.51.100.200', '203.0.113.91')
  const LAYERS: [string, number, string][] = [
    ['c91e', 0, 'CMD ["python", "app.py"]'],
    ['b80d', 0, 'RUN rm -f .env'],
    ['a7f3', 640, 'RUN pip install -r requirements.txt'],
    [LAYER, pick(3150, 2870, 3390, 3020), 'COPY . .'],
    ['85d1', 1240, 'RUN apt-get install -y build-essential vim'],
    ['74c0', 1010, 'FROM python:3.12'],
  ]
  const HISTORY = `LAYER  MB    CREATED BY (위가 가장 나중)\n${LAYERS.map(([id, mb, by]) => `${id}   ${String(mb).padEnd(5)} ${by}`).join('\n')}\n`
  /** at, tag, ip. `.env` was copied in from v41 on; 10.x is our own network. */
  const PULLS: [string, string, string][] = [
    ['2026-03-20 09:10', `v${V - 2}`, '203.0.113.50'],
    ['2026-03-21 11:02', `v${V - 1}`, '10.0.3.4'],
    ['2026-03-22 10:00', `v${V - 1}`, '198.51.100.8'],
    ['2026-03-23 18:20', `v${V}`, '10.0.3.4'],
    ['2026-03-24 02:14', `v${V}`, THIEF],
    ['2026-03-24 02:20', `v${V + 1}`, THIEF],
    ['2026-03-24 09:00', `v${V + 1}`, '10.0.3.9'],
    ['2026-03-25 03:41', `v${V + 1}`, OTHER],
    ['2026-03-25 08:30', `v${V - 2}`, '203.0.113.12'],
  ]
  const LEAKY = [`v${V}`, `v${V + 1}`]
  const OUTSIDE = [...new Set(PULLS.filter((p) => LEAKY.includes(p[1]) && !p[2].startsWith('10.')).map((p) => p[2]))]
  const ENV_NAMES = ['PAY_KEY', 'MAIL_KEY']
  const USES: [string, string, string][] = [
    ['PAY_KEY', '2026-03-24 09:12', '10.0.3.9'],
    ['PAY_KEY', '2026-03-24 03:05', THIEF],
    ['PAY_KEY', '2026-03-25 03:52', OTHER],
    ...Array.from({ length: pick(0, 2, 1, 4) }, (_, i): [string, string, string] => [
      'PAY_KEY',
      `2026-03-25 03:5${i + 3}`,
      OTHER,
    ]),
    ['MAIL_KEY', '2026-03-25 04:01', OTHER],
    ['MAIL_KEY', '2026-03-25 09:00', '10.0.3.4'],
    ['STAT_KEY', '2026-03-25 10:00', '203.0.113.12'],
  ]
  const STOLEN = USES.filter((u) => OUTSIDE.includes(u[2])).length
  const IMG_SQL = `DROP TABLE IF EXISTS black_img_keys, black_img_uses;
CREATE TABLE black_img_keys (id serial PRIMARY KEY, name text NOT NULL, version int NOT NULL, active boolean NOT NULL);
INSERT INTO black_img_keys (name, version, active) VALUES ('PAY_KEY', 1, true), ('MAIL_KEY', 1, true), ('STAT_KEY', 1, true);
CREATE TABLE black_img_uses (key_name text, at timestamp, ip text);
INSERT INTO black_img_uses VALUES ${USES.map((u) => `('${u[0]}', '${u[1]}', '${u[2]}')`).join(', ')};`
  const DOCKER_OLD = `FROM python:3.12
RUN apt-get install -y build-essential vim
COPY . .
RUN pip install -r requirements.txt
RUN rm -f .env
CMD ["python", "app.py"]
`
  const DOCKER_NEW = `FROM python:3.12 AS build
WORKDIR /app
COPY requirements.txt .
RUN pip install --prefix=/install -r requirements.txt

FROM python:3.12-slim
WORKDIR /app
COPY --from=build /install /usr/local
COPY app.py .
USER 1000
CMD ["python", "app.py"]
`
  const TEST_DOCKER = `"""Dockerfile 검사. 실행: python3 test_dockerfile.py (테스트는 고치지 마세요)"""
lines = [l.strip() for l in open('Dockerfile', encoding='utf-8') if l.strip() and not l.strip().startswith('#')]
froms = [i for i, l in enumerate(lines) if l.upper().startswith('FROM ')]
assert len(froms) >= 2, '설치하는 단계와 실행하는 단계를 나눠요 (FROM 이 두 번)'
assert 'slim' in lines[froms[-1]], '마지막 단계는 slim 이미지에서 시작해요'
last = lines[froms[-1]:]
assert any(l.startswith('COPY --from=') for l in last), '설치한 것을 COPY --from=<앞 단계 이름> 으로 가져와요'
copies = [l.split() for l in lines if l.startswith('COPY ')]
assert not any(c[1] in ('.', './') for c in copies), 'COPY . . 은 폴더의 모든 것 (.env 까지) 을 담아요'
assert not any('.env' in l for l in lines), '비밀은 이미지에 넣지 않고 실행할 때 줘요'
need = next(i for i, l in enumerate(lines) if l.startswith('COPY') and 'requirements.txt' in l)
pip = next(i for i, l in enumerate(lines) if 'pip install' in l)
app = next(i for i, l in enumerate(lines) if l.startswith('COPY') and 'app.py' in l)
assert need < pip < app, 'requirements.txt → 설치 → app.py 순서여야 코드만 바꿀 때 설치를 다시 안 해요'
assert any(l.startswith('USER ') and l.split()[1] not in ('root', '0') for l in last), 'root 가 아닌 사용자로 실행해요'
print('OK — Dockerfile')
`

  return {
    id: 'black-image-secret',
    title: '6GB 짜리 비밀',
    summary:
      '배포가 느리다며 던져 준 6GB 이미지 안에 비밀 키가 들어 있다. 지웠다는 파일이 왜 남았는지 찾고, 누가 가져갔고 썼는지 보고, 키를 바꾸고, 이미지를 다시 짠다.',
    rank: 'mid',
    skill: '컨테이너 · 보안 · SQL',
    chapter: 'docker-images',
    culture: '비밀은 이미지에 굽지 않고, 샌 키는 지우지 않고 바꾼다',
    names: ['Dockerfile', '.dockerignore', 'black_img_keys'],
    order:
      '배포가 20분 걸려. 이미지가 6기가래. 서버 디스크 늘려 놨으니까 그런 줄 알고. 아, `.env` 들어간 건 지웠어. 마지막 줄에 `rm` 있잖아.',
    advice:
      'Docker 이미지는 층을 쌓는 거라, 위층에서 지워도 아래층에는 그대로 있어요. 크기보다 그게 먼저예요. 누가 받아 갔는지부터 봐요.',
    done: [
      '지운 게 지워진 게 아니라고? …그럼 내가 지난달에 지운 것들은?',
      '샌 키는 숨기지 않고 바꿨어요. 이미지는 작아졌고, 이제 `.env` 는 들어갈 길이 없어요.',
    ],
    files: {
      ...ANSWERS,
      'history.txt': HISTORY,
      'services.csv': csv('service,key,version', [
        ['pay-api', 'PAY_KEY', 1],
        ['night-payout', 'PAY_KEY', 1],
        ['mail-worker', 'MAIL_KEY', 1],
        ['stat-page', 'STAT_KEY', 1],
      ]),
      'pulls.csv': ['at,tag,ip', ...PULLS.map((p) => p.join(','))].join('\n') + '\n',
      'tags.txt': `${`v${V - 2}`}  .env 없음\n${`v${V - 1}`}  .env 없음\n${`v${V}`}  COPY . . 으로 바꿈 (.env 가 들어감)\n${`v${V + 1}`}  RUN rm -f .env 더함\n`,
      '.env': ENV_NAMES.map((n) => `${n}=********`).join('\n') + '\n',
      'test_dockerfile.py': TEST_DOCKER,
    },
    setup: [
      {
        git: {
          commits: [
            { message: 'feat: 앱', files: { 'app.py': 'print("hello")\n', 'requirements.txt': 'flask==3.1.0\n' } },
            { message: 'fix: 빌드 안 됨', files: { Dockerfile: DOCKER_OLD } },
          ],
        },
      },
      { sql: IMG_SQL },
    ],
    fork: {
      ask: '키 바꿨으면 됐지, 그 키를 쓰는 서비스까지 다 찾아? 안 되면 연락 오겠지. 오늘 바로 올려. 어떻게 할지 답해.',
      followUp: 'hell-old-key',
      step: {
        label:
          '바꾼 키를 쓰는 서비스도 모두 새 버전으로: services.csv 의 PAY_KEY · MAIL_KEY 를 2 로 (STAT_KEY 는 1 그대로)',
        hint: '`cat services.csv` 다음 `sed -i "s/PAY_KEY,1/PAY_KEY,2/" services.csv`, `sed -i "s/MAIL_KEY,1/MAIL_KEY,2/" services.csv`',
        check: [
          {
            lines: {
              file: 'services.csv',
              equals: [
                'service,key,version',
                'pay-api,PAY_KEY,2',
                'night-payout,PAY_KEY,2',
                'mail-worker,MAIL_KEY,2',
                'stat-page,STAT_KEY,1',
              ],
            },
          },
        ],
        solve: [
          sh('cat services.csv'),
          sh('sed -i "s/PAY_KEY,1/PAY_KEY,2/" services.csv'),
          sh('sed -i "s/MAIL_KEY,1/MAIL_KEY,2/" services.csv'),
        ],
        note: '밤에만 도는 정산도 같은 키를 쓰고 있었어요. 낮에는 아무도 몰랐을 거예요.',
      },
    },
    steps: [
      {
        label: '.env 가 아직 들어 있는 층 (LAYER) → answers/layer.txt',
        hint: '`cat history.txt` 는 위가 나중이에요. `rm` 은 새 층에서 가리기만 해요. 파일을 처음 담은 층을 찾아요.',
        check: [{ answer: LAYER, file: 'answers/layer.txt' }],
        solve: [sh('cat history.txt'), sh(`echo ${LAYER} > answers/layer.txt`)],
        note: '`COPY . .` 층이에요. 가장 큰 층도 이것이고, 비밀도 여기 있어요. `rm` 층은 0MB 예요.',
      },
      {
        label: '.env 가 든 이미지를 받아 간 바깥 IP → answers/outside.txt (한 줄에 하나, 겹치지 않게)',
        hint: `\`cat tags.txt\` 로 .env 가 든 버전을 보고, \`grep -E "${`v${V}`}|${`v${V + 1}`}" pulls.csv | grep -v ",10\\." | cut -d, -f3 | sort -u > answers/outside.txt\``,
        check: [{ lines: { file: 'answers/outside.txt', equals: OUTSIDE } }],
        solve: [
          sh('cat tags.txt pulls.csv'),
          sh(
            `grep -E "${`v${V}`}|${`v${V + 1}`}" pulls.csv | grep -v ",10\\." | cut -d, -f3 | sort -u > answers/outside.txt`,
          ),
        ],
        note: `\`rm\` 을 넣은 ${`v${V + 1}`} 도 새는 버전이에요. 10. 으로 시작하는 주소는 우리 서버예요.`,
      },
      {
        label: '그 IP 들이 우리 키를 쓴 횟수 → answers/used.txt (black_img_uses)',
        hint: `\`SELECT key_name, at, ip FROM black_img_uses WHERE ip IN (${OUTSIDE.map((ip) => `'${ip}'`).join(', ')})\` 의 줄 수예요.`,
        check: [{ answer: String(STOLEN), file: 'answers/used.txt' }],
        solve: [
          sql(`SELECT key_name, at, ip FROM black_img_uses WHERE ip IN (${OUTSIDE.map((ip) => `'${ip}'`).join(', ')})`),
          sh(`echo ${STOLEN} > answers/used.txt`),
        ],
        note: '이제 "샜을지도" 가 아니라 "썼다" 예요. 결제팀과 보안 담당에게 알릴 숫자예요.',
      },
      {
        label:
          '새어 나간 두 키 바꾸기: black_img_keys 에 version 2 (active = true) 를 넣고 version 1 은 active = false (지우지 않기, 다른 키는 그대로)',
        hint: "어떤 키인지는 `cat .env`. `INSERT INTO black_img_keys (name, version, active) VALUES ('PAY_KEY', 2, true), ('MAIL_KEY', 2, true); UPDATE black_img_keys SET active = false WHERE name IN ('PAY_KEY', 'MAIL_KEY') AND version = 1;`",
        check: [
          {
            sql: 'SELECT name, version, active FROM black_img_keys ORDER BY name, version',
            rows: [
              ['MAIL_KEY', '1', 'false'],
              ['MAIL_KEY', '2', 'true'],
              ['PAY_KEY', '1', 'false'],
              ['PAY_KEY', '2', 'true'],
              ['STAT_KEY', '1', 'true'],
            ],
          },
        ],
        solve: [
          sh('cat .env'),
          sql(
            "INSERT INTO black_img_keys (name, version, active) VALUES ('PAY_KEY', 2, true), ('MAIL_KEY', 2, true); UPDATE black_img_keys SET active = false WHERE name IN ('PAY_KEY', 'MAIL_KEY') AND version = 1;",
          ),
        ],
        note: '이미 받아 간 이미지는 되찾을 수 없어요. 할 수 있는 건 그 안의 키를 쓸모없게 만드는 것뿐이에요. 새 키를 먼저 넣어야 서비스가 멈추지 않아요.',
      },
      {
        label: 'Dockerfile 다시 쓰기: 두 단계 · slim · 필요한 파일만 · root 아님 (test_dockerfile.py)',
        hint: '첫 단계 `FROM python:3.12 AS build` 에서 `COPY requirements.txt .` 다음 `RUN pip install --prefix=/install -r requirements.txt`. 둘째 단계 `FROM python:3.12-slim` 에서 `COPY --from=build /install /usr/local`, `COPY app.py .`, `USER 1000`, `CMD ["python", "app.py"]`. `python3 test_dockerfile.py` 가 빠진 것을 알려 줘요.',
        check: [{ pythonPass: 'test_dockerfile.py' }],
        solve: [edit('Dockerfile', DOCKER_OLD, DOCKER_NEW), sh('python3 test_dockerfile.py')],
        note: '컴파일러와 vim 은 첫 단계에 남고, 나가는 이미지에는 실행할 것만 담겨요.',
      },
      {
        label: '.dockerignore 에 .env 와 .git 적기, .gitignore 에 .env 적기',
        hint: '`echo ".env" > .dockerignore`, `echo ".git" >> .dockerignore`, `echo ".env" > .gitignore`',
        check: [
          { lines: { file: '.dockerignore', equals: ['.env', '.git'] } },
          { lines: { file: '.gitignore', equals: ['.env'] } },
        ],
        solve: [sh('echo ".env" > .dockerignore'), sh('echo ".git" >> .dockerignore'), sh('echo ".env" > .gitignore')],
        note: '다음에 누가 `COPY . .` 을 다시 써도 비밀은 못 들어가요. 문을 두 겹으로 잠그는 거예요.',
      },
      {
        label: 'Dockerfile · 두 ignore 파일 · test_dockerfile.py 를 main 에 커밋 (.env 는 빼고)',
        hint: '`git add Dockerfile .dockerignore .gitignore test_dockerfile.py` 다음 `git commit -m "fix: 이미지에서 비밀 빼기"`',
        check: [
          { gitSame: { ref: 'main', file: 'Dockerfile' } },
          { gitFile: { ref: 'main', file: 'Dockerfile', contains: ['slim'] } },
          { gitFile: { ref: 'main', file: '.dockerignore', contains: ['.env'] } },
          { gitFile: { ref: 'main', file: 'test_dockerfile.py', contains: ['froms'] } },
          { gitFile: { ref: 'main', file: '.gitignore', contains: ['.env'] } },
          { git: { ref: 'main', file: '.env', equals: null } },
        ],
        solve: [
          sh('git add Dockerfile .dockerignore .gitignore test_dockerfile.py'),
          sh('git commit -m "fix: 이미지에서 비밀 빼기"'),
        ],
        note: '이미지에서 뺀 비밀을 Git 에 넣으면 처음부터 다시예요.',
      },
    ],
  }
})

// ── 3. 서버를 더 사는 대신 ──

export const slowApi = dealt((pick): BlackSpec => {
  const HEAVY = pick('my_orders', 'order_list', 'user_orders', 'recent_orders')
  const DAY = pick(26, 25, 27, 24)
  /** name, calls per minute, average ms. The slowest one is not the one that costs the most. */
  const QUERIES: [string, number, number][] = [
    ['month_report', 1, pick(9200, 8700, 9600, 9900)],
    [HEAVY, pick(900, 840, 960, 780), pick(310, 280, 340, 360)],
    ['login', 1200, 4],
    ['yesterday_sales', 6, 2600],
    ['search', pick(240, 310, 190, 270), 85],
  ]
  const QUOTE = { servers: 3, month: pick(1_150_000, 980_000, 1_340_000, 1_270_000) }
  const SLOW_SQL = `DROP TABLE IF EXISTS black_slow_orders CASCADE;
CREATE TABLE black_slow_orders (id int PRIMARY KEY, user_id int NOT NULL, status text NOT NULL, created_at timestamp NOT NULL, amount int NOT NULL);
INSERT INTO black_slow_orders SELECT g, 1 + (g * 37) % 211, CASE WHEN g % 9 = 0 THEN 'canceled' ELSE 'paid' END, timestamp '2026-03-20 00:00' + g * interval '3 minutes', 1000 * (1 + g % 47) FROM generate_series(1, 3900) g;
CREATE INDEX black_slow_status ON black_slow_orders (status);
CREATE INDEX black_slow_status_copy ON black_slow_orders (status);
CREATE VIEW black_slow_yesterday AS SELECT count(*) AS orders, sum(amount) AS amount FROM black_slow_orders WHERE to_char(created_at, 'YYYY-MM-DD') = '${`2026-03-${DAY}`}' AND status = 'paid';`
  const YESTERDAY = `CREATE OR REPLACE VIEW black_slow_yesterday AS SELECT count(*) AS orders, sum(amount) AS amount FROM black_slow_orders WHERE created_at >= '${`2026-03-${DAY}`}' AND created_at < '${`2026-03-${DAY + 1}`}' AND status = 'paid';`
  const INDEX_ON = (cols: string) =>
    `SELECT (count(*) > 0)::text FROM pg_indexes WHERE tablename = 'black_slow_orders' AND indexdef LIKE '%(${cols}%'`
  const API_BUG = `    out = []
    for order in db.orders_of(user_id):
        items = db.items_of([order['id']])
        out.append({**order, 'items': items.get(order['id'], [])})
    return out
`
  const API_FIX = `    orders = db.orders_of(user_id)
    if not orders:
        return []
    items = db.items_of([o['id'] for o in orders])
    return [{**o, 'items': items.get(o['id'], [])} for o in orders]
`
  const API_PY = `def my_orders(db, user_id):
    """내 주문과 그 안의 상품. db.items_of([주문 id, …]) 는 여러 주문을 한 번에 물을 수 있어요."""
${API_BUG}`
  const TEST_API = `"""api.py 테스트. 실행: python3 test_api.py (테스트는 고치지 마세요)"""
from api import my_orders


class DB:
    def __init__(self, n):
        self.n, self.asked = n, 0

    def orders_of(self, user_id):
        self.asked += 1
        return [{'id': i, 'user': user_id} for i in range(self.n)]

    def items_of(self, ids):
        self.asked += 1
        assert ids, '빈 목록으로는 묻지 않아요'
        return {i: [f'item-{i}'] for i in ids if i != 3}


db = DB(50)
rows = my_orders(db, 7)
assert [r['id'] for r in rows] == list(range(50)) and rows[4]['items'] == ['item-4'] and rows[3]['items'] == []
assert db.asked == 2, f'주문 50개에 DB 를 {db.asked}번 불렀어요. 두 번이면 돼요'
assert my_orders(DB(0), 7) == [], '주문이 없으면 빈 목록이에요'
print('OK — api')
`

  return {
    id: 'black-slow-api',
    title: '서버 세 대 값',
    summary:
      '주문 화면이 느리니 서버를 세 대 사라는 지시. 시간을 가장 많이 쓰는 쿼리를 찾아 인덱스를 주고, 인덱스를 못 쓰게 하는 조건과 쉰 번 묻는 코드를 고쳐, 사지 않은 서버 값을 보고한다.',
    rank: 'mid',
    skill: 'SQL',
    chapter: 'sql-index',
    culture: '느리면 사기 전에 재고, 가장 많이 쓰는 것부터 고친다',
    names: ['api.py', 'black_slow_yesterday', 'db/index.sql'],
    order: '주문 화면이 느려. 서버 세 대 견적 받아 놨어. 오늘 결재 올려. 분석? 느리면 서버가 모자란 거지 뭘 분석해.',
    advice:
      '한 번이 가장 느린 것과 하루 종일 가장 많이 쓰는 것은 달라요. `calls_per_min` 과 `avg_ms` 를 곱해 봐요. 인덱스는 있는데 못 쓰는 경우도 있어요.',
    done: [
      '한 줄로 끝났다고? 견적서는… 내가 조용히 찢을게.',
      '인덱스 두 개와 코드 네 줄이 서버 세 대를 이겼어요. 숫자를 같이 남겨서 다음에도 먼저 재 볼 거예요.',
    ],
    files: {
      ...ANSWERS,
      'queries.csv': ['name,calls_per_min,avg_ms', ...QUERIES.map((q) => q.join(','))].join('\n') + '\n',
      'quote.txt': `서버 견적\n대수: ${QUOTE.servers}\n한 대 한 달: ${QUOTE.month}원\n기간: 12개월\n`,
      'test_api.py': TEST_API,
    },
    setup: [{ git: { commits: [{ message: 'feat: 내 주문', files: { 'api.py': API_PY } }] } }, { sql: SLOW_SQL }],
    steps: [
      {
        label: '1분 동안 시간을 가장 많이 쓰는 쿼리 이름 → answers/query.txt',
        hint: "부른 횟수와 시간을 곱해요: `awk -F, 'NR > 1 {print $2 * $3, $1}' queries.csv | sort -rn | head -1`",
        check: [{ answer: HEAVY, file: 'answers/query.txt' }],
        solve: [
          sh("awk -F, 'NR > 1 {print $2 * $3, $1}' queries.csv | sort -rn"),
          sh(`echo ${HEAVY} > answers/query.txt`),
        ],
        note: '9초 가까운 보고서도 1분에 한 번이에요. 0.3초짜리가 몇백 번이면 서른 배쯤 돼요.',
      },
      {
        label: '그 쿼리 (한 사람의 주문을 최근 것부터) 에 맞는 인덱스를 black_slow_orders 에',
        hint: '사람으로 좁히고 시각으로 줄을 세우니 두 칸을 그 순서로: `CREATE INDEX black_slow_user ON black_slow_orders (user_id, created_at DESC);` 전후로 `EXPLAIN SELECT * FROM black_slow_orders WHERE user_id = 7 ORDER BY created_at DESC LIMIT 20` 을 견줘 봐요.',
        check: [{ sql: INDEX_ON('user_id, created_at'), rows: [['true']] }],
        solve: [
          sql('EXPLAIN SELECT * FROM black_slow_orders WHERE user_id = 7 ORDER BY created_at DESC LIMIT 20'),
          sql('CREATE INDEX black_slow_user ON black_slow_orders (user_id, created_at DESC)'),
          sql('EXPLAIN SELECT * FROM black_slow_orders WHERE user_id = 7 ORDER BY created_at DESC LIMIT 20'),
        ],
        note: '= 로 찾는 칸을 앞에, 줄 세우는 칸을 뒤에 둬요. 거꾸로 두면 전부 훑어요.',
      },
      {
        label: '똑같은 인덱스 두 개 (status) 중 하나 지우기',
        hint: "`SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'black_slow_orders'` 로 보고 `DROP INDEX black_slow_status_copy;`",
        check: [
          {
            sql: "SELECT count(*) FROM pg_indexes WHERE tablename = 'black_slow_orders' AND indexdef LIKE '%(status)'",
            rows: [['1']],
          },
        ],
        solve: [
          sql("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'black_slow_orders'"),
          sql('DROP INDEX black_slow_status_copy'),
        ],
        note: '인덱스는 공짜가 아니에요. 주문이 들어올 때마다 모든 인덱스에 한 줄씩 더 써요.',
      },
      {
        label: '뷰 black_slow_yesterday 를 인덱스를 쓸 수 있게 다시 쓰고 (결과는 그대로), created_at 인덱스 만들기',
        hint: `칸을 \`to_char\` 로 감싸면 인덱스를 못 써요. 칸은 그대로 두고 범위로 물어요: \`${YESTERDAY}\` 그리고 \`CREATE INDEX black_slow_time ON black_slow_orders (created_at);\``,
        check: [
          { sql: INDEX_ON('created_at'), rows: [['true']] },
          {
            sql: "SELECT (def LIKE '%created_at >=%' AND def LIKE '%created_at <%' AND def NOT LIKE '%char(%')::text FROM (SELECT pg_get_viewdef('black_slow_yesterday'::regclass) AS def) v",
            rows: [['true']],
          },
          {
            sqlSame: {
              sql: 'SELECT orders, amount FROM black_slow_yesterday',
              expected: `SELECT count(*), sum(amount) FROM black_slow_orders WHERE created_at::date = '${`2026-03-${DAY}`}' AND status = 'paid'`,
            },
          },
        ],
        solve: [sql(YESTERDAY), sql('CREATE INDEX black_slow_time ON black_slow_orders (created_at)')],
        note: '인덱스는 칸의 값으로 정렬돼 있어요. 값을 바꿔서 물으면 처음부터 다 읽어야 해요. 끝은 `<=` 가 아니라 다음 날 `<` 로요.',
      },
      {
        label: 'api.py 고치기: 주문이 쉰 개여도 DB 는 두 번만 (test_api.py)',
        hint: '반복문 안에서 묻지 말고, 주문 번호를 모아 `db.items_of([...])` 를 한 번만 불러요. 주문이 없으면 묻지 않고 `[]`. 고친 뒤 `python3 test_api.py`',
        check: [{ pythonPass: 'test_api.py' }],
        solve: [edit('api.py', API_BUG, API_FIX), sh('python3 test_api.py')],
        note: 'N+1 문제예요. 하나하나는 빨라서 느린 쿼리 목록에는 안 보여요.',
      },
      {
        label: '사지 않아도 되는 서버 값 1년치 (숫자만, 원) → answers/saved.txt',
        hint: `\`cat quote.txt\` 의 대수 × 한 달 값 × 12. \`python3 -c "print(${QUOTE.servers} * ${QUOTE.month} * 12)"\` 로 셈해요.`,
        check: [{ answer: String(QUOTE.servers * QUOTE.month * 12), file: 'answers/saved.txt' }],
        solve: [
          sh('cat quote.txt'),
          sh(`python3 -c "print(${QUOTE.servers} * ${QUOTE.month} * 12)" > answers/saved.txt`),
        ],
        note: '"빨라졌어요" 보다 이 숫자가 결재판에서는 더 크게 들려요.',
      },
      {
        label:
          '인덱스 두 줄을 db/index.sql 에 적고 (CREATE INDEX CONCURRENTLY …), api.py · test_api.py 와 함께 main 에 커밋',
        hint: '`mkdir -p db`, `echo "CREATE INDEX CONCURRENTLY black_slow_user ON black_slow_orders (user_id, created_at DESC);" > db/index.sql`, 둘째 줄은 `>>` 로 `(created_at)`. 그리고 `git add db/index.sql api.py test_api.py`, `git commit -m "perf: 내 주문"`',
        check: [
          {
            gitFile: {
              ref: 'main',
              file: 'db/index.sql',
              contains: ['CREATE INDEX CONCURRENTLY', '(user_id, created_at', '(created_at)'],
            },
          },
          { gitSame: { ref: 'main', file: 'api.py' } },
          { gitFile: { ref: 'main', file: 'test_api.py', contains: ['db.asked == 2'] } },
        ],
        solve: [
          sh('mkdir -p db'),
          sh(
            'echo "CREATE INDEX CONCURRENTLY black_slow_user ON black_slow_orders (user_id, created_at DESC);" > db/index.sql',
          ),
          sh('echo "CREATE INDEX CONCURRENTLY black_slow_time ON black_slow_orders (created_at);" >> db/index.sql'),
          sh('git add db/index.sql api.py test_api.py'),
          sh('git commit -m "perf: 내 주문"'),
        ],
        note: '손으로 만든 인덱스는 다음 서버에 없어요. 운영에서는 `CONCURRENTLY` 로 만들어야 그동안 주문이 멈추지 않아요.',
      },
    ],
  }
})

// ── 4. 한 시간이 사라진 정산 ──

export const dstSettle = dealt((pick): BlackSpec => {
  /** Three shops that keep New York time. */
  const [SHOP, TZ, PLACE] = pick(
    ['new-york', 'America/New_York', '뉴욕'],
    ['detroit', 'America/Detroit', '디트로이트'],
    ['toronto', 'America/Toronto', '토론토'],
    ['new-york', 'America/New_York', '뉴욕'],
  )
  const TZ_SED = TZ.replace('/', '\\/')
  /** The receipts start at another number, and the till that did not jump rang at another minute. */
  const FROM_ID = pick(0, 120, 340, 510)
  const JUMPED = pick('02:30', '02:12', '02:47', '02:05')
  const STORES: [string, string, number][] = [
    [SHOP, TZ, 14],
    ['phoenix', 'America/Phoenix', 16],
    ['london', 'Europe/London', 9],
  ]
  const GHOST = FROM_ID + 7
  /** id, store, the clock on the shop's wall, amount. New York's clocks jumped from 02:00 to 03:00 on March 8. */
  const DST_SALES = (
    [
      [1, SHOP, '2026-03-06 09:30', 120],
      [2, 'phoenix', '2026-03-06 07:15', 80],
      [3, 'london', '2026-03-06 14:20', 60],
      [4, SHOP, '2026-03-07 09:40', 210],
      [5, 'london', '2026-03-07 14:50', 75],
      [6, 'phoenix', '2026-03-07 07:30', 90],
      [7, SHOP, `2026-03-08 ${JUMPED}`, 55],
      [8, SHOP, '2026-03-08 10:20', 140],
      [9, 'phoenix', '2026-03-08 07:40', 65],
      [10, SHOP, '2026-03-09 10:45', 300],
      [11, 'london', '2026-03-09 14:10', 95],
      [12, SHOP, '2026-03-10 10:05', 180],
      [13, SHOP, '2026-03-10 13:30', 45],
      [14, 'phoenix', '2026-03-10 08:20', 110],
      [15, 'london', '2026-03-10 15:30', 130],
    ] as [number, string, string, number][]
  ).map(([n, store, at, amount]) => [FROM_ID + n, store, at, amount * pick(1, 2, 3, 4)] as const)
  const DST_SQL = `DROP TABLE IF EXISTS black_dst_sales, black_dst_stores, black_dst_adjust CASCADE;
CREATE TABLE black_dst_stores (store text PRIMARY KEY, tz text NOT NULL, plus_hours int NOT NULL);
INSERT INTO black_dst_stores VALUES ${STORES.map((s) => `('${s[0]}', '${s[1]}', ${s[2]})`).join(', ')};
CREATE TABLE black_dst_sales (id int PRIMARY KEY, store text NOT NULL, local_at timestamp NOT NULL, amount int NOT NULL);
INSERT INTO black_dst_sales VALUES ${DST_SALES.map((s) => `(${s[0]}, '${s[1]}', '${s[2]}', ${s[3]})`).join(', ')};
CREATE TABLE black_dst_adjust (day date PRIMARY KEY, amount int NOT NULL);`
  const RIGHT = "(s.local_at AT TIME ZONE t.tz) AT TIME ZONE 'Asia/Seoul'"
  const OLD_WAY = "s.local_at + t.plus_hours * interval '1 hour'"
  const FROM = 'FROM black_dst_sales s JOIN black_dst_stores t USING (store)'
  const DST_VIEW = `CREATE VIEW black_dst_seoul AS SELECT s.id, s.store, ${RIGHT} AS seoul_at, s.amount ${FROM} WHERE s.id <> ${GHOST};`
  const ADJUST = `SELECT day, sum(amount) AS amount FROM (SELECT (${RIGHT})::date AS day, s.amount ${FROM} WHERE s.id <> ${GHOST} UNION ALL SELECT (${OLD_WAY})::date, -s.amount ${FROM} WHERE s.id <> ${GHOST}) d GROUP BY day HAVING sum(amount) <> 0`
  const CLOCK_BUG = `    return local + timedelta(hours=9 - RULES[store][0][1])
`
  const CLOCK_FIX = `    offset = None
    for start, hours in RULES[store]:
        if start is None or local >= start:
            offset = hours
    return local + timedelta(hours=9 - offset)
`
  const CLOCK_PY = `"""가게 시계 → 서울 시각."""
from datetime import datetime, timedelta

# 가게마다 (그 가게 시계로 언제부터, UTC 와의 차이). None 은 처음부터.
RULES = {
    '${SHOP}': [(None, -5), (datetime(2026, 3, 8, 3), -4), (datetime(2026, 11, 1, 2), -5)],
    'phoenix': [(None, -7)],
    'london': [(None, 0), (datetime(2026, 3, 29, 2), 1), (datetime(2026, 10, 25, 2), 0)],
}


def to_seoul(store, local):
${CLOCK_BUG}`
  const TEST_CLOCK = `"""clock.py 테스트. 실행: python3 test_clock.py (테스트는 고치지 마세요)"""
from datetime import datetime as d

from clock import to_seoul

assert to_seoul('${SHOP}', d(2026, 3, 7, 12)) == d(2026, 3, 8, 2)
assert to_seoul('${SHOP}', d(2026, 3, 8, 3)) == d(2026, 3, 8, 16), '3월 8일 03:00 부터 한 시간 당겨져요'
assert to_seoul('${SHOP}', d(2026, 7, 1, 12)) == d(2026, 7, 2, 1)
assert to_seoul('${SHOP}', d(2026, 12, 1, 12)) == d(2026, 12, 2, 2), '겨울에는 돌아와요'
assert to_seoul('phoenix', d(2026, 7, 1, 12)) == d(2026, 7, 2, 4), '피닉스는 1년 내내 같아요'
assert to_seoul('london', d(2026, 3, 10, 12)) == d(2026, 3, 10, 21)
assert to_seoul('london', d(2026, 7, 1, 12)) == d(2026, 7, 1, 20)
print('OK — clock')
`
  const CRON_OLD = `# ${PLACE} 가게가 문을 닫는 18:00 에 마감 메일
CRON_TZ=UTC
0 23 * * * send-close-mail ${SHOP}
`

  return {
    id: 'black-dst-settle',
    title: '사라진 한 시간',
    summary:
      '3월 8일부터 해외 정산이 하루씩 어긋난다. 서머타임이 시작된 가게를 찾고, 있을 수 없는 시각을 골라내고, 서울 날짜를 다시 셈해 어긋난 날마다 차액을 적는다.',
    rank: 'mid',
    skill: 'SQL',
    chapter: 'sql-update-from',
    culture: '시각은 시간대와 함께 저장하고, 시차는 숫자로 외우지 않는다',
    names: ['black_dst_seoul', 'black_dst_adjust', 'clock.py', 'crontab.txt'],
    order: `${PLACE} 정산이 안 맞는대. 시차 14시간이라고 내가 분명히 외워 줬잖아. 13으로 바꾸면 맞는다니까 전부 13으로 바꿔. 피닉스도 그 동네니까 같이.`,
    advice:
      '13으로 바꾸면 이번엔 3월 7일까지가 틀려요. 서머타임은 나라마다, 주마다 달라요. 피닉스는 아예 안 써요. 데이터베이스가 그 규칙을 알고 있으니 숫자 대신 시간대 이름으로 물어봐요.',
    done: [
      '시차가 바뀌는 거였어? 1년에 두 번? …누가 허락했는데?',
      '14도 13도 아니고 이름으로 적었어요. 11월에 시계가 돌아와도 아무도 안 깨어나도 돼요.',
    ],
    files: { ...ANSWERS, 'test_clock.py': TEST_CLOCK },
    setup: [
      { git: { commits: [{ message: 'feat: 해외 정산', files: { 'clock.py': CLOCK_PY, 'crontab.txt': CRON_OLD } }] } },
      { sql: DST_SQL },
    ],
    steps: [
      {
        label: '더한 시간 (plus_hours) 과 진짜 시차가 달라진 가게 → answers/store.txt',
        hint: `두 셈을 나란히 놓아요: \`SELECT s.id, s.store, s.local_at, ${OLD_WAY} AS old, ${RIGHT} AS real ${FROM} ORDER BY s.id\``,
        check: [{ answer: SHOP, file: 'answers/store.txt' }],
        solve: [
          sql(`SELECT s.id, s.store, s.local_at, ${OLD_WAY} AS old, ${RIGHT} AS real ${FROM} ORDER BY s.id`),
          sh(`echo ${SHOP} > answers/store.txt`),
        ],
        note: `피닉스는 서머타임을 안 쓰고, 런던은 3월 29일에 바뀌어요. 이번 주에 틀린 곳은 ${PLACE}뿐이에요.`,
      },
      {
        label: '그 가게 시계에 있을 수 없는 시각이 찍힌 판매의 id → answers/ghost.txt',
        hint: `${PLACE}의 시계는 3월 8일 02:00 에서 바로 03:00 으로 뛰었어요. 그 사이 (02:00 ~ 02:59) 에 찍힌 줄을 찾아요: \`SELECT * FROM black_dst_sales WHERE store = '${SHOP}' AND local_at >= '2026-03-08 02:00' AND local_at < '2026-03-08 03:00'\``,
        check: [{ answer: String(GHOST), file: 'answers/ghost.txt' }],
        solve: [
          sql(
            `SELECT * FROM black_dst_sales WHERE store = '${SHOP}' AND local_at >= '2026-03-08 02:00' AND local_at < '2026-03-08 03:00'`,
          ),
          sh(`echo ${GHOST} > answers/ghost.txt`),
        ],
        note: '계산대 시계가 안 바뀐 거예요. 언제인지 짐작하지 말고 가게에 물어볼 줄로 따로 둬요. 11월에는 거꾸로 01:30 이 두 번 와요.',
      },
      {
        label: '뷰 black_dst_seoul (id, store, seoul_at, amount): 시간대 이름으로 바꾼 서울 시각, 물어볼 줄은 빼고',
        hint: `가게 시계를 그 시간대의 시각으로 읽고, 다시 서울 시계로 봐요: \`${DST_VIEW}\``,
        check: [
          {
            sqlSame: {
              sql: 'SELECT id, store, seoul_at, amount FROM black_dst_seoul ORDER BY id',
              expected: `SELECT s.id, s.store, ${RIGHT}, s.amount ${FROM} WHERE s.id <> ${GHOST} ORDER BY s.id`,
            },
          },
        ],
        solve: [sql(DST_VIEW)],
        note: '`AT TIME ZONE` 은 시간대가 없는 값에는 "이 시간대의 시각이다", 있는 값에는 "이 시간대로 보여 줘" 라는 뜻이에요.',
      },
      {
        label: '날마다 차액 (바로 셈한 합 − 예전 셈의 합, 0 은 빼고) 을 black_dst_adjust(day, amount) 에',
        hint: `판매마다 옳은 날에는 더하고 예전 날에서는 빼요: \`INSERT INTO black_dst_adjust ${ADJUST};\``,
        check: [
          {
            sqlSame: {
              sql: 'SELECT day, amount FROM black_dst_adjust ORDER BY day',
              expected: `${ADJUST} ORDER BY day`,
            },
          },
        ],
        solve: [sql(`INSERT INTO black_dst_adjust ${ADJUST};`), sql('SELECT * FROM black_dst_adjust ORDER BY day')],
        note: '돈이 사라진 것이 아니라 다음 날로 넘어가 있었어요. 다 더하면 0 이에요. 이미 보낸 정산은 고치지 않고 차액으로 맞춰요.',
      },
      {
        label: 'clock.py 고치기: 그 시각에 맞는 시차 고르기 (test_clock.py)',
        hint: '⟦`RULES[store]` 를 처음부터 보면서 `start is None or local >= start` 인 것 중 마지막 시차를 써요: `offset = hours`. 끝에 `return local + timedelta(hours=9 - offset)`.¦`RULES[store]` 를 처음부터 보면서 시작이 없거나 이미 시작한 규칙 가운데 마지막 것의 시차를 써요. 한국은 9 시간이니, 그 차이만큼 옮겨서 돌려줘요.⟧ 고친 뒤 `python3 test_clock.py`',
        check: [{ pythonPass: 'test_clock.py' }],
        solve: [edit('clock.py', CLOCK_BUG, CLOCK_FIX), sh('python3 test_clock.py')],
        note: `연습이라 규칙을 표로 적었지만, 진짜 코드에서는 \`zoneinfo.ZoneInfo("${TZ}")\` 이 이 표를 대신 갖고 있어요. 규칙은 나라가 바꾸니까 직접 적지 않아요.`,
      },
      {
        label: `crontab.txt 고치기: ${PLACE} 시계로 매일 18:00 (여름에도 겨울에도)`,
        hint: `\`CRON_TZ=UTC\` 를 \`CRON_TZ=${TZ}\` 으로, \`0 23\` 을 \`0 18\` 로 바꿔요. \`sed -i "s/UTC/${TZ_SED}/" crontab.txt\`, \`sed -i "s/^0 23/0 18/" crontab.txt\``,
        check: [{ file: 'crontab.txt', contains: `CRON_TZ=${TZ}\n0 18 * * * send-close-mail ${SHOP}` }],
        solve: [sh(`sed -i "s/UTC/${TZ_SED}/" crontab.txt`), sh('sed -i "s/^0 23/0 18/" crontab.txt')],
        note: `UTC 로 적은 23시는 겨울에만 ${PLACE}의 18시예요. 여름에는 19시, 문 닫고 한 시간 뒤예요.`,
      },
      {
        label: 'clock.py · test_clock.py · crontab.txt 를 main 에 커밋',
        hint: '`git add clock.py test_clock.py crontab.txt` 다음 `git commit -m "fix: 서머타임"`',
        check: [
          { gitSame: { ref: 'main', file: 'clock.py' } },
          { gitFile: { ref: 'main', file: 'crontab.txt', contains: [TZ] } },
          { gitFile: { ref: 'main', file: 'test_clock.py', contains: ['phoenix'] } },
        ],
        solve: [sh('git add clock.py test_clock.py crontab.txt'), sh('git commit -m "fix: 서머타임"')],
        note: '다음 시계가 바뀌는 날은 11월 1일이에요. 그날은 조용할 거예요.',
      },
    ],
  }
})

export const hardMid2: Dealt[] = [forcePush, imageSecret, slowApi, dstSettle]
