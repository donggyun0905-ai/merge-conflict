# Merge Conflict: 작업 규칙

개발 회사 사무실 시뮬레이션 게임 (Vue 3 + TypeScript + Vite, Cloudflare Pages).
여러 계정과 세션이 이어서 작업해요. **지금 상황과 다음 할 일은 [docs/STATUS.md](docs/STATUS.md) 에 있어요. 작업을 시작하기 전에 먼저 읽으세요.**
코드 구조는 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), 단계별 계획은 [docs/ROADMAP.md](docs/ROADMAP.md) 를 보세요. 7 · 8단계 실행 계획은 [docs/STAGE8_PLAN.md](docs/STAGE8_PLAN.md) 예요. 기초 교육 2차 계획은 [docs/TRAINING2_PLAN.md](docs/TRAINING2_PLAN.md), 빠진 것 채우기 계획은 [docs/GAPS_PLAN.md](docs/GAPS_PLAN.md) 예요. 하드모드 (지옥회사) 계획은 [docs/HELL_PLAN.md](docs/HELL_PLAN.md) 예요.

## 지켜야 할 것

- 사용자와는 **한국어**로 이야기해요. 게임 안 글도 한국어예요.
- 스타일: **밝은 하늘색 + 검정** (회색은 괜찮아요). 이모지와 다른 강조색은 쓰지 않아요. 예외: 하드모드 (지옥회사) 안에서만 **붉은 지옥색** (2026-12-24 사용자 결정). 글 강조는 `RichText` · `CodeText` 가 해요: 코드 안 바꿔 쓸 곳 (`<이름>` · `…` · 명령 속 한글) 은 파란 굵은 글씨, 코드 블록 주석은 회색, `**굵게**` 는 하늘색 형광, 주의 (`warn`) 안의 굵은 글은 주황 (`--warn`, 2026-12-20 사용자 요청).
- 저장소에 개인 정보 (이메일, 실명, 이력서 내용) 를 넣지 않아요.
- API 키 · 토큰을 채팅에 붙여 달라고 하지 않아요. 사용자 AI 키는 브라우저 안에만 있어요. GitHub Actions 비밀값은 사용자가 직접 넣어요.
- 운영 D1 (라이브 `/api/*`) 에 테스트 데이터를 쓰려면 먼저 사용자에게 물어요.
- 사용자는 GUI 와 CLI 를 둘 다 원해요. 도구를 만들면 둘 다 같은 엔진을 쓰게 해요.
- 커밋 메시지 끝: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (쓰는 모델 이름에 맞게).
- PR 본문 끝: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## PR 하나를 만드는 순서

1. `git checkout main && git pull`, 그리고 `gh pr list` 로 다른 계정이 하는 일을 확인해요 (아래 "여러 계정").
2. `main` 에서 브랜치를 만들어요 (`feat/…`, `fix/…`, `docs/…`).
3. 구현하고, 바꾼 파일에 `npx prettier --write`, 그다음 `npm run check` (lint · 형식 · 테스트 · 빌드) 가 통과해야 해요.
4. 화면이 바뀌면 플레이 영상을 만들어 사용자에게 보여 줘요: [tools/video/README.md](tools/video/README.md).
5. 커밋 (`git commit -F 메시지파일`), `git push -u`, `gh pr create --body-file 본문파일`.
6. CI 를 기다려요: `gh pr checks <번호> --watch`.
7. **같은 PR 안에서 docs/STATUS.md 를 고쳐요** (완료 목록, 다음 할 일, 확인 못 한 것).
8. 사용자에게 무엇을 했는지 쓰고 마지막 줄에 묻기: `PR #N를 머지할까요? (머지해줘 / 고칠 것 있어)`.
9. "머지해줘" 를 들으면: `gh pr merge N --squash --delete-branch`, `git checkout main`, `git pull`.

머지는 사용자가 말할 때만 해요.

## 여러 계정

Claude 의 기억 (memory) 은 계정마다 따로라서 다른 계정은 모르는 게 많아요. **함께 아는 것은 저장소뿐이에요.**

- 알게 된 사실, 결정, 확인 못 한 것은 docs/STATUS.md 에 적어요. 대화에만 남기면 다음 계정이 몰라요.
- 일을 맡을 때: 브랜치를 만들자마자 빈 커밋이라도 올리고 **초안 PR** (`gh pr create --draft`) 을 열어요. 열린 PR 목록이 "누가 무엇을 하는지" 예요.
- 다른 열린 PR 이 고치는 파일은 건드리지 않아요. 겹치면 사용자에게 먼저 물어요.
- 세션을 끝낼 때 일이 남았으면, 그 PR 본문이나 STATUS.md 의 "인수인계" 에 남은 일을 적어요.

## 자주 걸리는 것

- 게임 셸에서 `>` 는 리다이렉트예요. 레퍼런스 예시 명령에 `>` 를 쓰려면 `'>'` 처럼 따옴표로 감싸요. 게임 셸에는 `printf` 가 없어요.
- 레퍼런스 책 (src/data/reference) 의 예시는 테스트가 엔진으로 실제 실행해서 결과를 비교해요. 항목 수를 바꾸면 `src/tests/reference.test.ts` 의 개수도 바꿔요. 문자열의 줄바꿈은 `\n` 으로 써요 (스크립트로 넣으면 진짜 줄바꿈이 들어가기 쉬워요).
- Pages Functions (`functions/`, `src/cloud/`) 는 브라우저 모듈을 import 하면 Cloudflare 빌드가 깨져요.
- `founderPath` 의 "주제를 고르면 키트가 깔리고" 테스트는 CI 에서 5초를 넘기곤 해서 20초 제한을 줬어요 (2026-12-12).
- `.gitignore` 에 `logs/` 가 있어서 `src/logs` 같은 폴더는 커밋에서 조용히 빠져요 (로그 엔진은 `src/loki`). 새 폴더를 만들면 `git check-ignore -v 경로` 로 확인해요.
- 개발 서버: `npx vite --port 5174 --strictPort`, 주소 `http://app.localhost:5174/`.
