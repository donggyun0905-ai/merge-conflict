# 교육 영상 도구

위키 장에 넣는 짧은 내레이션 영상을 만들어요. 그림은 캔버스에 코드로 그리고, 목소리는 게임 성우 (`src/audio/voiceCast.ts`) 를 Gemini TTS 로 녹음해요. 배경 음악 · 효과음은 `audio.mjs` 가 만들어서 저작권이 걸리지 않아요.

- CLI: `node tools/lessons/lesson.mjs` (명령 목록이 나와요. `npm run lesson -- list` 도 같아요)
- GUI (미리보기): `npx vite --port 5174` 를 켜고 `http://app.localhost:5174/tools/lessons/stage.html?id=collab-merge`. 재생 · 끌어서 보기. 같은 영상 파일을 그대로 그려요.

## 영상 하나를 만드는 순서

1. `films/<장 id>.script.js`: 줄마다 `text` (자막) · `say` (숫자와 영어를 읽는 대로) · `gap` (줄 뒤의 쉼). 1분 안팎.
2. `lesson.mjs voice <id>`: 대본 전체를 한 번에 읽어 줄마다 잘라요. 다시 듣고 받아 적은 글이 대본과 얼마나 같은지 줄마다 점수를 보여 줘요. 결과는 `voice/<id>/` 에 있고 커밋해요 (그림만 고칠 때 다시 녹음하지 않게). 녹음은 좋은데 줄이 잘못 잘렸으면 `lesson.mjs recut <id>`: 새로 녹음하지 않고 같은 녹음을 다시 잘라요 (한도를 쓰지 않아요). 소리만 바꿨으면 `lesson.mjs resound <id>`: 그림은 그대로 두고 소리만 다시 넣어요 (몇 초).
3. `films/<id>.js`: `cues` (어느 낱말에 그림이 바뀌는지), `draw(ctx, t, q, img)` (그 시각의 그림 한 장), `sounds`, `music`, `poster`. 화면 아래 150px 은 자막 자리라 비워 둬요.
4. `lesson.mjs still <id> 12 28.5` 로 몇 장 보고, `lesson.mjs build <id>` 로 만들어요 (2분쯤). `public/lessons/<id>.mp4 · .vtt · .webp` 와 `src/data/lessons.json` 이 바뀌어요.
5. `src/data/textbook.ts` 의 장에 `{ video: '<id>' }`. 파일이 빠지거나 안 쓰는 영상이 남으면 `src/tests/lessons.test.ts` 가 실패해요.
   면접 공부 영상 (`iv-*`) 은 장 대신 `src/data/lessonShelf.ts` 의 `interviewShelf` 에 적어요. 모든 영상은 영상 모음 (타이틀 → 갤러리 → 교육 영상, 사내 위키 → 교육 영상 모아 보기) 에 저절로 나와요.

면접 공부 영상은 `interview.js` 의 틀을 써요: 질문 카드 (`question` · 약한 답 `weak`) → 위에 켜지는 답의 뼈대 (`rail`) → 영상마다 다른 그림 (`body`) → 끝의 정리 (`bones`). 방법 견주기는 `ways`, 막대는 `bar`, 코드는 `code`.

위키 심화 영상 (`sql-window` · `algo-*` · `cs-*` · `design-*`) 은 `lecture.js` 의 틀을 써요: 선생님과 제목 (`title`) → 가운데 그림 (`body`) → 끝의 정리 (`rules`). 새 위키 영상도 이 틀로 시작하세요. 표는 `table`, 숫자 칸은 `cells`, 카드는 `card`.

## 알아 둘 것

- 연기 지시를 같이 보내면 모델이 지시문까지 읽어요. 그래서 대사만 보내요.
- Gemini 음성은 하루 한도가 있어요 (pro 50회 · flash 100회, 한 번 녹음에 2회). 넘으면 `voice <id> --model flash` 나 `lite`.
- 필요한 것: `ffmpeg`, Playwright (전역 설치본), JetBrains Mono 글꼴. jsDelivr 가 막힌 곳에서는 `LESSON_FONT=<PretendardVariable.ttf 경로>`.
- 크기: 1080p 30fps, 1분에 몇 MB. Cloudflare Pages 는 파일 하나에 25MB 까지예요.
