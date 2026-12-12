# 성우 음성 도구

대사를 Gemini TTS 로 미리 녹음해서 게임에 mp3 로 넣어요. 게임은 파일만 틀어서 게임 코드 · Cloudflare 에는 키가 없어요.

- CLI: `node tools/voice/voice.mjs` (명령 목록이 나와요)
- GUI: `node tools/voice/server.mjs` → http://localhost:5181/ (장면 고르기 · 테이크 듣기 · 넣기. 누를 때마다 같은 일을 하는 CLI 명령을 보여 줘요)
- 필요한 것: `GEMINI_API_KEY` 환경 변수 (클라우드 세션은 연결된 키), `ffmpeg` · `ffprobe`

## 어떻게 녹음하나

1. **캐스팅 시트** `src/audio/voiceCast.ts`: 사람마다 Gemini 목소리 하나와 말투 설명. 주인공은 목소리가 없어요 (플레이어가 주인공이라서, 주인공 대사는 지금처럼 타자 소리).
2. **줄마다 연기 지시**: 장면 설명 + 바로 앞 대사 두 줄 + 그 줄의 표정 (`mood`: 화남 · 웃음 · 한숨 · 놀람) 을 지시문으로 바꿔 보내요. 특별한 줄은 대사 단계에 `direction: '울먹이며 작게'` 를 적어요.
3. **발음 사전** `sayAs` (같은 파일): `WHERE` → 웨어, `DB` → 디비 처럼 회사에서 읽는 대로. 화면 글은 그대로예요.
4. **받아 적기 검수**: 테이크마다 Gemini 가 다시 듣고 받아 적어서 대사와 얼마나 같은지 점수 (0~1) 를 매겨요. 지시문을 읽어 버리거나 말을 빼먹은 테이크를 걸러요. `auto` 는 점수가 가장 높은 테이크를 넣고, 0.8 아래면 넣지 않고 알려 줘요.
5. **넣기** (`pick`): 앞뒤 무음을 자르고 음량을 맞춰 (loudnorm -17 LUFS) `public/voice/<key>.mp3` 로, 길이는 `src/data/voiceClips.json` 에 적어요.

## 대사와 음성 파일이 맞는 법

key 는 `<사람>-<말의 해시>` 예요 (`src/audio/voiceKey.ts`). 대사를 고치면 key 가 바뀌어서 옛 음성은 틀지 않고, `list` 가 "안 쓰는 음성" 으로 알려 줘요 (`drop` 으로 빼요). 테스트 (`voiceClips.test.ts`) 도 안 쓰는 음성이 남으면 실패해요.

이름 · 숫자처럼 바뀌는 부분이 있는 대사는 대사 단계에 `voice` 로 그 부분을 뺀 말을 적어요 (예: 실장 호통 `voice: t.spoken`). 블랙기업 루트에서 말투가 바뀐 대사는 음성 없이 타자 소리로 나와요.

## 다른 곳에서 녹음하기 (fish.audio, 사람 녹음)

1. `node tools/voice/voice.mjs script` → `tools/voice/out/script.csv` (모든 대사, 넣었는지 표시) 와 사람마다 아직 없는 줄 `script-<이름>.txt`. 읽을 글 앞에는 fish.audio S1 감정 태그 (`(angry)`, `(sighing)`, `(joyful)`) 가 붙어 있어요. 번호는 `tools/voice/numbers.json` 에 있어서 늘 같아요.
2. 한 줄씩 만들어요. 파일 이름은 대본 번호 (`007.mp3`), key, 또는 **fish.audio 가 붙여 준 이름 그대로** (대사 글이 들어 있어서 그 글로 줄을 찾아요) 모두 돼요. mp3 · wav · m4a 모두 돼요.
3. `node tools/voice/voice.mjs import <폴더 또는 zip>`: 줄을 찾아 앞뒤 무음을 자르고 음량을 맞춰 넣어요. 못 찾은 파일은 이름을 알려 줘요.

대본에 없는 줄: 주인공 대사, 주인공 이름 · 사고 대상처럼 그때그때 바뀌는 말이 든 줄, 블랙기업 루트 (말투가 바뀌어요). 이런 줄은 예전처럼 타자 소리로 나와요.

## 새 장면에 넣기

1. `src/audio/voiceLines.ts` 의 `voiceScenes()` 에 장면을 더해요 (같은 장면의 여러 버전은 `defs` 에 모두).
2. `node tools/voice/voice.mjs auto <장면 id> --n 2`
3. 어색한 줄은 GUI 에서 다시 뽑아 들어 보고 골라요.

## 비용 (2026-12 기준)

`gemini-3.8-flash-tts` 오디오 출력 100만 토큰당 9달러 (2027-01-01 부터 18달러), 1초에 25토큰. 실장실 호출 + 팀장 칭찬 21줄 (테이크 2개씩) 이 약 0.05달러였어요. 대사 전체 (~750줄) 는 테이크 2개씩 약 5달러.
