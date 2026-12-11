# 플레이 영상 만들기

PR마다 바뀐 화면을 영상으로 남겨요. Playwright 로 게임을 새로 시작해 책상까지 들어간 다음, 시나리오를 돌리고 mp4 로 바꿔요.

1. 개발 서버를 켜 둬요 (포트 고정): `npx vite --port 5174 --strictPort`
   - 주소는 `http://app.localhost:5174/` (`--host app.localhost` 는 쓰지 않아요).
2. 시나리오를 실행해요: `node tools/video/mongo.mjs`
3. 결과는 `tools/video/out/<이름>.mp4` 와 스크린샷 (`out/` 은 커밋하지 않아요).

새 시나리오는 `mongo.mjs` 를 복사해서 `record('이름', async ({ page, sleep, shot }) => { … })` 안을 바꾸면 돼요.
페이지 안에서는 `window.__mod('/src/…')` 로 store · 엔진 · `openApp` 을 불러 상태를 만들어요.

준비물

- Playwright: 이 프로젝트에 없으면 전역 설치본 (`npm i -g playwright`, `npx playwright install chromium`) 을 찾아 써요.
- ffmpeg: `FFMPEG` 환경 변수 → 사용자 Python 의 `imageio_ffmpeg` 내장 exe (`pip install imageio-ffmpeg`) → PATH 순서로 찾아요.

알아 둘 것

- `training.mjs` 는 기초 교육을 앱 화면으로 풀고 교육마다 단계 결과를 내요 (`node tools/video/training.mjs edu-redis-basics` 처럼 몇 개만도 돼요). 교육을 고치면 이걸로 GUI 길을 다시 봐요.
- `voice.mjs` 는 성우 음성 장면이에요. Playwright 영상엔 소리가 없어서, 게임이 받아 간 음성 파일을 그 시각에 맞춰 영상에 얹어요 (음악 · 타자 소리는 빠져요).
- jsDelivr 가 막힌 곳에서는 DuckDB-Wasm · Pyodide 를 `node_modules` 에서 대신 줘요 (`useLocalCdn`).

- 3일째 환영회 장면이 PC를 가리면 `store.calendar.events.welcome` 을 미리 넣어 두세요.
- 가짜 diskId 로 저장된 슬롯을 이어 하면 1일차가 새로 시작돼요. 상태는 들어간 뒤에 바꾸세요.
