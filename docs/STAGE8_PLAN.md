# 8단계 실행 계획서: 보상 · 컷신 · 돈 쓸 곳

> 다른 계정의 AI 가 이 문서만 읽고 바로 PR 하나를 맡을 수 있게 쓴 문서예요.
> 아이디어와 이유는 [REWARDS.md](REWARDS.md), 그림 프롬프트는 [CUTSCENE_PROMPTS.md](CUTSCENE_PROMPTS.md) 에 있어요.
> 마지막 갱신: 2026-12-07. 사용자 결정은 모두 받았어요 (1장).

## 0. 시작하기 전에

1. [CLAUDE.md](../CLAUDE.md) 의 "PR 하나를 만드는 순서" 와 "여러 계정" 을 지켜요.
2. `gh pr list` 로 열린 PR 을 보고, **아래 9장 표에서 아직 아무도 안 맡은 PR** 을 골라요. 초안 PR 제목에 `[8-3]` 처럼 번호를 붙여요.
3. 앞 PR 이 머지돼야 하는 것 (9장 "먼저 필요") 은 기다려요. 같은 파일을 고치는 PR 두 개를 동시에 열지 않아요.
4. 이 문서와 실제 코드가 다르면 코드가 맞아요. 다른 점을 이 문서에 고쳐 적어요 (같은 PR 에서).
5. 끝나면 9장 표의 상태 칸과 [STATUS.md](STATUS.md) 를 고쳐요.

---

## 1. 사용자가 정한 것 (2026-12-07)

| 주제               | 결정                                                                                                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 인연 장면          | 50 · 80 · 100 단계 장면. **100 이 되면 더 이상 떨어지지 않아요 (100 고정)** 그리고 컷신.                                                                                                      |
| 인연 100 의 힘     | 작게: 주 1회 힌트 하나 + 책상 물건 + 칭호.                                                                                                                                                    |
| 카페 · 밥          | 누르면 숫자만 바뀌던 것을 짧은 컷신으로. 같은 장면만 반복되지 않게 (3장).                                                                                                                     |
| 학습 원칙          | 1-1 장 (2026-12-08). 큰 보상은 공부로만, 축하 컷신은 짧게, 배울 거리는 인연 80 장면과 기술 소식 문제에.                                                                                       |
| 위키 움직이는 그림 | 2026-12-08. 교과서 62개 챕터 모두에 구조도가 움직이며 설명하는 그림 (8-13). Git 그림은 진짜 엔진으로 만들어요.                                                                                |
| 이벤트 컷신        | 진급, 대회 입상, 캡스톤, 회식, 휴가, 이사 등. **도감에서 지금까지 본 모든 컷신을 다시 볼 수 있게.**                                                                                           |
| 업적 상            | 칭호 + 다티몰 할인 쿠폰 (10 · 20 · 30 · 42개에 5 · 10 · 15 · 20%).                                                                                                                            |
| 돈 쓸 곳           | 책상 꾸미기 (색 · 스티커 · 누르면 반응하는 장식), PC 꾸미기 (바탕화면 · 스티커), 캐릭터 꾸미기, 이사, 주식, 회사 인수, 2세.                                                                   |
| 2세 (환생)         | 엔딩 뒤 거액을 내고, 내 아이가 인턴으로 들어와 Git 부터 다시. 완전 초기화가 아니라 "물려받고 내려가서" 하는 느낌.                                                                             |
| 순서               | 7단계 (OFFICE_LIFE) PR 1~2 먼저, 탕비실은 8단계 점심 · 카페와 합쳐요. 나머지는 9장 순서.                                                                                                      |
| 그림               | 컷신 전체를 가챠풍 애니 그림으로 (평소 화면은 SVG 그대로). 그림 도구 `tools/art/` 가 Gemini API 로 뽑아요 (CUTSCENE_PROMPTS.md 0 · 1장). 그림이 없어도 지금 장면 엔진(SVG)으로 돌아가야 해요. |
| 회사 인수의 대상   | 사용자의 다른 GitHub 프로젝트. **주소를 사용자에게 받은 뒤** 만들어요. 추측해서 만들지 않아요.                                                                                                |

---

## 1-1. 학습 원칙 (2026-12-08, 사용자와 정함)

이건 학습게임이에요. 보상과 컷신은 공부를 대신하지 않고, **공부한 결과를 보여 주는 장면**이에요. 모든 PR 이 아래를 지켜요.

1. **큰 보상은 공부로만 열려요.** 인연 단계 (50 · 80 · 100), 이벤트 컷신 (진급 · 대회 · 캡스톤), 상금은 미션 · 데일리 · 하드 · 기술 소식 문제 · 대회처럼 공부한 결과로만 와요.
   - 카페 · 점심 · 탕비실 · 수다는 짧은 장면만 보여 줘요. 여기서 오르는 호감도는 하루 합쳐 +1 까지예요 (`balance.bond.casualPerDay`).
2. **축하는 짧게, 배움은 대화에서.** 인연 100 · 우승 · 진급 컷신에는 수업을 넣지 않아요 (그림 + 3~6줄). 배울 거리는 인연 80 장면 (8-1) 과 기술 소식 문제 (8-12) 에 넣어요.
3. **호감도도 공부해야 올라요.** 기술 소식은 "좋아요" 만 눌러서는 안 오르고, 짧은 문제를 풀어야 올라요 (8-12).
4. **시간을 재요.** 한 판에서 컷신을 본 시간이 공부한 시간 (PC 를 쓴 게임 시간) 의 10% 를 넘지 않게 맞춰요. 8-4 가 끝나면 `src/tests/economy.test.ts` 옆에 컷신 시간 합계 테스트를 더해요.
5. **포트폴리오로 보여도 괜찮게.** 노출은 없고 수위는 설렘까지예요 (모두 성인, 옷 입음). 인연 100 과 특별 CG 는 한 사람이 주인공인 매력적인 그림을 써도 돼요 (2026-12-07 사용자 결정, CUTSCENE_PROMPTS.md 0장 · `[SPECIAL]` 블록). 다만 게임 안 글과 문서에서 **"미연시" 라는 말은 쓰지 않아요.** 부를 때는 "회사 생활 · 동료 인연" 이에요.

---

## 2. 지금 코드 흐름 (먼저 읽을 파일)

### 2-1. 상태와 저장

- `src/game/store.ts`: `initialProgress()` 가 저장되는 모든 상태의 기본값이에요. 새 상태는 여기에 더해요.
  - 지금 있는 것 중 이 계획과 닿는 것: `wallet`, `shop`, `bond` (`level`, `hardHelped` …), `affinity` (상사 둘), `home` (`at`, `did`), `prefs.wallpaper`, `look`, `achievements`, `discipline.queue`, `ending`.
- `src/game/save.ts`: 불러올 때 `Object.assign(store, { ...initialProgress(), ...data.progress })` 예요. **맨 위 키만 합쳐요.** 그래서 `bond.scenes` 처럼 이미 있는 객체 안에 새 키를 넣으면 예전 세이브에는 그 키가 없어요.
  - 새 키는 되도록 **맨 위에 새 객체로** 만들어요 (`store.desk`, `store.album` 처럼). 그러면 마이그레이션이 필요 없어요.
  - 이미 있는 객체 안에 넣어야 하면 `src/game/saveMigrations.ts` 의 `SAVE_VERSION` (지금 5) 을 올리고 단계 함수를 더해요. 예전 세이브로 확인하는 테스트는 `src/tests/engine.test.ts` · `slots.test.ts` 의 `migrate(` 예시를 따라요.
- `src/game/gallery.ts`: 도감은 **세이브와 따로** localStorage 에 있어요 (`gallery`). 슬롯을 바꿔도, 새 게임을 해도 남아요. "지금까지 본 모든 컷신" 은 여기에 둬요.

### 2-2. 장면 (컷신) 엔진

- `src/game/scene.ts`: `SceneDef { id, title, music?, steps }`, `playScene(def, opts)` → `{ id, picked, skipped }`.
  - 단계: `place` · `art` (8-0) · `enter` · `walk` · `exit` · `turn` · `mood` · `gesture` · `say` · `choose` · `effect` · `sound` · `wait`.
  - 장소 `Place` 8곳 (`places`): `desk` · `hallway` · `bossRoom` + 8-0 의 `meetingRoom` · `pantry` · `rooftop` · `street` · `restaurant`. 그림은 `src/components/scene/ScenePlace.vue`: `place-<장소>.webp` 그림이 있으면 그 그림, 없으면 장소별 SVG (블랙기업 루트의 책상은 SVG). 사람은 `PersonFigure.vue`, 무대는 `SceneStage.vue`.
  - `playScene(def, { replay: true })`: 앨범에서 다시 보기. `effect` 를 건너뛰고 처음부터 건너뛸 수 있어요. 결과 처리는 부른 쪽이 안 해요.
  - 본 장면 id 는 localStorage `merge-conflict:scenes-seen` (`sceneSeen(id)`).
- `src/data/scenes.ts`: 미리보기 장면. `src/game/discipline.ts`: 꾸중 · 칭찬 · 행사 장면을 만드는 함수 예시.
- **장면 큐:** `store.discipline.queue` 에 `Call` 을 넣으면 `setupDiscipline()` 이 `quietMoment()` (PC 밖, 방문 · 시험 · 장애 · 집이 아닐 때) 에 `playNextCall()` 로 하나씩 틀어요.
  - `Call` 종류: `scold`, `praise`, `event` (회사 행사, `companyEventById[id].scene`), `transfer`, `cut` (8-0, `{ type: 'cut', id, arg? }` → `cutsceneById[id](arg)`, 끝나면 앨범에 기록).
  - **새 컷신은 모두 이 큐로 보내요.** 업무 중간에 화면을 끊지 않기 위해서예요.

### 2-3. 돈

- `src/game/wallet.ts`: `earn(amount, label)`, `spend(amount, label)` (모자라면 false), `weeklyPay()` = 연봉 ÷ 48, 5일마다 `payday()`.
- 연봉 (`src/data/ranks.ts`): 인턴 2,640만 → 주니어 3,800만 → 미들 5,000만 → 시니어 6,500만 → 리드 8,500만 → CTO 1억 2,000만.
- 진급 날 조건 (`src/data/promotions.ts`): 10일 · 40일 · 90일 · 150일 · 240일 이상. **CTO 까지 받는 주급은 모두 합쳐 약 6,400만 원**, CTO 이후 5일마다 약 250만 원이에요. 가격은 이 숫자에 맞춰요.
- `src/game/condition.ts` `buyCoffee()`: 4,500원, 컨디션 +12, 10분, 하루 3잔.
- `src/data/home.ts` `homeActivities`: 원격 근무 · 게임 · 운동 · 야식 · 공부 · 사이드 프로젝트 (밤마다 한 번).
- `src/data/shop.ts` + `src/game/shop.ts`: 다티몰. 분류 `gear | course | vacation | dinner | home | startup`. `buy(id)` 가 `cannotBuy` → `spend` → 효과 순서로 처리해요. 화면은 `src/components/apps/ShopApp.vue`.
  - 지금 한 번씩 사는 물건을 다 사면 약 1,800만 원 (휴가 · 회식 제외). 창업 3종 5,200만 원.

### 2-4. 호감도

- 동료: `src/game/bond.ts` `addBond(id, delta)` (0~100 으로 자름), `bondOf`, `addBondAll`. 기준값은 `balance.bond` (`deepHintAt` 60, `farewellAt` 70, `hardHelpAt` 80).
- 상사: `src/game/store.ts` `adjustAffinity(boss, delta)`. 70 이상에서는 오르는 양이 반. `emit('affinity.changed')`.
- 사람 정보: `src/data/staff.ts` (이름 · 직함 · 부서), 말투 `src/data/voices.ts` (`persona`), 모습 `src/data/looks.ts` (`staffLooks`), 블랙기업 루트 사람 `src/data/blackCast.ts`.

### 2-5. 화면

- PC 바탕화면 `src/components/os/DesktopScreen.vue`: `wallpapers` 배열 4개, `store.prefs.wallpaper` 로 골라요.
- 사무실 `src/components/OfficeScene.vue` (1000줄 넘음, 7단계에서 `OfficeFloor.vue` 로 나눌 예정이라 **더 키우지 말고 새 컴포넌트로** 넣어요).
- 집 `src/components/HomeScene.vue`, 캐릭터 편집 `src/components/LookEditor.vue`, 얼굴 `FaceAvatar.vue` · `HeadParts.vue`.
- 도감 `src/components/title/GalleryScreen.vue`: 탭 `missions · people · hard · endings · achievements`.
- 업적 `src/data/achievements.ts` (42개, `check(p)`), `src/game/achievements.ts`.
- 엔딩 `src/game/ending.ts`: `store.ending.seen` 이 켜져도 게임은 계속돼요 (CTO 해 에필로그). 창업 엔딩 `FounderEnding.vue`, 루트 `src/data/paths.ts` (`cto | black | founder`).

---

## 3. 같은 장면이 반복되지 않게 (모든 컷신 PR 이 따르는 규칙)

카페 · 점심 · 회식처럼 여러 번 하는 행동은 아래 순서로 장면을 고르는 공통 함수를 써요. 8-0 에서 만들어요.

1. **변형 묶음:** 장면 하나가 아니라 `CutsceneVariant[]` 묶음이에요. 행동마다 6개 이상.
2. **조건:** 변형마다 `when(ctx)` 를 달 수 있어요. `ctx` = 직급, 요일, 계절 (달력), 루트, 같이 간 사람, 그날 장애 여부, 시간대, 호감도.
   - 예: "월요일 아침 카페", "장애 끝난 날 점심", "비 오는 날" (달력 날씨가 없으면 계절만), "주니어 첫 주".
3. **최근 본 것 피하기:** 묶음마다 최근 본 변형 id 를 N개 (변형 수의 절반) 기억하고 그건 빼요. 다 빠지면 가장 오래된 것부터 다시.
4. **처음 · 다음:** 처음 보는 변형은 긴 판 (5~8줄), 이미 본 변형은 짧은 판 (1~2줄) 이 있으면 그걸 틀어요.
5. **하루 한 번:** 같은 행동의 장면은 하루 한 번만. 그날 두 번째부터는 지금처럼 숫자만 (한 줄 알림).
6. **드문 장면:** 묶음마다 5% 확률의 드문 변형 1개 (예: 카페에서 CTO 와 마주침). 도감에 "드문 장면" 표시.
7. **건너뛰기:** 모든 장면은 지금처럼 건너뛸 수 있어요. 설정에 "반복 장면 짧게" (`prefs.shortScenes`, 기본 켬) 를 더해요.
8. **결정적:** 고르기는 그날 씨앗으로 해요 (`Math.random` 대신). 테스트에서 같은 날 같은 결과여야 해요.

```ts
// src/game/cutscene.ts (8-0)
export interface CutsceneVariant {
  id: string // 'cafe-monday-1'
  when?: (c: CutCtx) => boolean
  rare?: boolean
  long: (c: CutCtx) => SceneDef
  short?: (c: CutCtx) => SceneDef
}
export function pickVariant(pool: string, list: CutsceneVariant[], c: CutCtx): CutsceneVariant | null
```

---

## 4. 그림 층 (그림 도구가 뽑은 그림을 넣는 곳)

- 그림은 **있으면 보여 주고, 없으면 지금 SVG 장면** 이에요. 코드 PR 은 그림을 기다리지 않아요.
- 위치: `src/assets/scenes/<컷신 id>.webp`. Vite 가 이름에 해시를 붙여 `/assets/` 로 내보내므로 서비스 워커 캐시 규칙 그대로 돼요.
- 불러오기: `import.meta.glob('../assets/scenes/*.webp', { eager: true, query: '?url', import: 'default' })` 로 id → 주소 표를 만들어요 (`src/game/sceneArt.ts`).
- 장면 단계 `{ art: '<그림 id>', caption?: '…' }` (8-0 에서 만듦. 다른 단계처럼 키 이름이 종류예요). 그림이 있으면 무대 위에 그림을 깔고 서 있던 사람을 가려요 (`SceneStage.vue`). 다음 `place` 단계에서 그림이 걷혀요. 그림이 없으면 이 단계를 건너뛰어요.
- 도감 · 앨범 썸네일도 같은 그림을 써요. 없으면 장소 SVG + 등장인물 얼굴로 대신해요.
- 크기 1600×900 (16:9), webp, 한 장 250KB 아래. `node tools/art/art.mjs pick <id> <번호>` (또는 GUI) 가 이 크기로 바꿔 이 자리에 넣어요. 파일 이름과 장면 목록은 CUTSCENE_PROMPTS.md 에 있어요.
- 장소 배경 (`place-*`) 은 사람 없는 그림이라, 일상 컷신은 배경 그림 위에 인물을 올려요. 인연 100 · 특별 CG · 단체 CG 는 한 장 그림이에요 (CUTSCENE_PROMPTS.md 0장 "세 층").
- 컷신 화면은 1인칭이에요. 플레이어 얼굴은 그림에 없어요.

---

## 5. 기반 PR (8-0)

**목표:** 다음 PR 들이 장면만 쓰면 되게 틀을 만들어요. 화면에 새로 보이는 것은 도감 "앨범" 탭 하나예요.

| 할 일       | 파일                                                        | 내용                                                                                                                                                                                                               |
| ----------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 장소 5곳    | `game/scene.ts`, `components/scene/ScenePlace.vue`          | `meetingRoom`, `pantry`, `rooftop`, `street` (퇴근길), `restaurant` (식당 · 고깃집). 7단계와 같이 써요. 하늘색 · 검정 · 회색만.                                                                                    |
| 그림 단계   | `game/scene.ts`, `game/sceneArt.ts`, `SceneStage.vue`       | 4장 그대로.                                                                                                                                                                                                        |
| 컷신 큐     | `game/discipline.ts`                                        | `Call` 에 `{ type: 'cut'; id: string; arg?: string }` 를 더해요. `playNextCall` 이 `cutsceneById[id](arg)` 를 틀어요.                                                                                              |
| 컷신 목록   | `src/data/cutscenes/index.ts` (새 폴더)                     | `cutsceneById: Record<string, (arg?: string) => SceneDef>` 와 도감용 정보 `cutsceneInfo: { id, group, title, art? }[]`. 다음 PR 들은 이 폴더에 파일을 더해요 (`bond.ts`, `lunch.ts`, `events.ts` …).               |
| 반복 피하기 | `game/cutscene.ts`                                          | 3장. 최근 본 목록은 `store.cutscenes = { recent: Record<pool, string[]>, today: Record<pool, number> }` (새 맨 위 키).                                                                                             |
| 앨범 기록   | `game/gallery.ts`                                           | `gallery.scenes: Record<id, { day: number; rank: RankId; at: number }>`. 장면이 끝까지 (건너뛰어도) 틀어지면 기록해요.                                                                                             |
| 앨범 탭     | `components/title/GalleryScreen.vue` (+ `GalleryAlbum.vue`) | 그룹별 (인연 · 일상 · 회사 · 큰일) 썸네일 격자. 본 것만 열리고 나머지는 자물쇠 칸. 누르면 `playScene` 으로 다시 봐요 (효과 없이: `opts.replay = true` 이면 `effect` 단계와 결과 처리를 안 해요). "드문 장면" 표시. |
| 테스트      | `src/tests/cutscene.test.ts`                                | 고르기가 결정적인지, 최근 본 것을 피하는지, 하루 한 번인지, replay 가 효과를 안 내는지, 큐가 quietMoment 에만 트는지.                                                                                              |

완료 기준: `npm run check` 통과, 데모 컷신 하나 (`demo-rooftop`) 를 개발 패널에서 틀 수 있고 앨범에 남음, 영상 `tools/video/album.mjs`.

**8-0 에서 만든 것 (2026-12-07, #116). 다음 PR 은 이걸 써요:**

- 컷신 하나 더하기: `src/data/cutscenes/<묶음>.ts` 에 `CutsceneEntry[]` (`id`, `group`: `bond` · `daily` · `company` · `big`, `title`, `art?`, `place?`, `people?`, `rare?`, `make(arg)`) 를 만들고 `index.ts` 의 `cutscenes` 에 펼쳐 넣어요. 틀 때는 `store.discipline.queue.push({ type: 'cut', id, arg })`.
- 반복 장면: `takeVariant(pool, variants, cutCtx({ with }))` (`game/cutscene.ts`) 가 SceneDef 나 null (그날 이미 봄 → 숫자만) 을 줘요. 변형의 `id` 와 만든 SceneDef 의 `id` 를 같게 해야 "본 적 있음 → 짧은 판" 이 돼요. 반복 장면을 앨범에 남기려면 변형마다 `CutsceneEntry` 도 하나씩 만들어 큐로 보내요.
- `store.cutscenes` (최근 본 변형, 묶음별 마지막 날) 는 새 맨 위 키라 마이그레이션이 없어요. `store.prefs.shortScenes` 는 예전 세이브에 없으면 켜짐으로 봐요 (일시정지 화면의 "반복 장면 짧게").
- 앨범 수집률은 `dev: true` (데모) 장면을 세지 않아요.
- 그림 배경 장소 (`place-*.webp` 가 있는 곳) 에서는 `stage.still`: 사람이 걷지 않고 나타나고 사라지며 발소리 (`footsteps`) 만 나요. 플레이어는 그리지 않아요 (1인칭). 사람은 서 있는 그림 `src/assets/sprites/<사람 id>-<표정>.webp` 이 있으면 그 그림, 없으면 SVG 인물이에요 (블랙기업 루트는 SVG).

---

## 6. PR 별 계획

### 8-1. 인연 장면 틀 + 5명 (한결 · 마도진 · 박지훈 · 이서준 · 최유나)

- **100 고정:** `addBond` 에서 `before >= 100 && delta < 0` 이면 0 을 돌려줘요 (알림 없음). 상사도 `adjustAffinity` 에서 같은 규칙. 블랙기업 루트도 같아요.
  - 마도진이 100 이면 0 이 되어 자회사로 가는 일도 없어요. 테스트로 확인해요.
- **넘을 때 큐에 넣기:** `addBond` / `adjustAffinity` 가 50 · 80 · 100 을 처음 넘으면 `{ type: 'cut', id: 'bond', arg: '<사람>-<단계>' }` 를 넣어요. 본 단계는 `store.bondScenes: string[]` (새 맨 위 키).
  - 예전 세이브: 출근할 때 지금 호감도보다 낮은 단계 중 안 본 것 **하나만** 큐에 넣어요 (하루 하나).
- **장면 데이터:** `src/data/cutscenes/bond.ts`. 사람 × 단계 (50 · 80 · 100). 50 은 2지선다 (개인 얘기, 짧게), 100 은 축하 장면 + `art` 단계 (수업 없음, 3~6줄).
- **인연 80 = 배우는 장면 ("그때 그 사고"):** 그 사람이 자기 분야에서 실제로 겪은 사고 이야기를 들려줘요. 배울 거리는 여기에만 넣어요 (1-1 장 2번).
  - 흐름 (10~14줄): 사고가 난 상황 → 그 사람이 처음 한 실수 → "너라면 뭐부터 볼래?" 3지선다 → 실제 원인과 고친 방법 → 그 뒤로 지키는 습관 한 줄.
  - 고르기: 맞는 답 (그 분야에서 먼저 볼 것) 이면 호감도 +2 와 그 사람 스택 숙련도 +3, 틀리면 그 사람이 왜 아닌지 한 줄로 설명하고 숙련도 +1. 호감도는 깎지 않아요.
  - 장면에 나온 명령 · 개념은 실제 게임 엔진에서 되는 것만 써요 (예: 윤성호 `pg_dump` 없이 백업을 믿었던 이야기 → 복원 연습, 서지윤 컨슈머 리밸런스 폭풍, 오태식 디스크 가득 참). 미션 · 레퍼런스 책 항목과 이어지면 장면 끝에 "레퍼런스: ○○" 한 줄.
  - 장면이 끝나면 개발 노트에 `인연: <이름>의 사고 이야기` 메모를 자동으로 남겨요 (`createNote` · `updateNote`, 기술 소식과 같은 방식).
  - 사람별 주제 (겹치지 않게): 한결 첫 코드 리뷰에서 놓친 것, 마도진 무리한 배포 일정, 백도윤 오래된 장애 회고, 박지훈 N+1 쿼리, 이서준 (동기라 사고 대신) 같이 헤맨 merge 충돌, 최유나 force push, 윤성호 백업 · 복원, 김하늘 데이터 0.1% 차이, 문재현 캐시 TTL 동시 만료, 서지윤 리밸런스, 오태식 디스크 · 로그, 강보라 피싱 링크, 나은비 (기술 대신) 온보딩 문서를 안 읽어서 생긴 일.
  - 말투는 `voices.ts` 의 `persona` 를 따라요. 한 장면 8~12줄.
  - 장소: 50 은 카페 · 탕비실, 80 은 옥상 · 퇴근길 · 회의실, 100 은 그 사람다운 곳 (CUTSCENE_PROMPTS.md 표).
- **100 보상 (작게):** 칭호 하나 (8-8 전이면 `store.titles` 를 이 PR 에서 만들어요), 책상 물건 하나 (8-5 전이면 `store.desk.owned` 에 id 만 넣어 두고 8-5 가 그려요), 주 1회 "같이 보기" (그 사람 스택 미션에서 힌트 하나를 시간 없이, `bond.ts` 의 `hardHelpAt` 처리 옆에).
  - 상사 100: 한결은 진급 면접 힌트 하나 더, 마도진은 연봉 심사 한 번 +2%p.
- 블랙기업 루트 (`cast.black`): 같은 단계, 자회사 사람 이름과 말투로. 대사가 다르면 `blackCast` 에 맞춰 따로 써요. 창업 루트에는 사람이 없으니 편지 (메신저) 로 대신해요.
- 테스트: `src/tests/bondScenes.test.ts` (넘을 때 한 번만 큐, 100 고정, 예전 세이브 하나씩, 보상).
- 영상: 개발 패널로 호감도를 올려 50 → 100 장면.

**8-1 에서 실제로 만든 것 (2026-12-07, #118). 8-2 는 이걸 따라요:**

- 장면 id 는 단계마다 따로예요: `bond-<사람>-<50|80|100>` (계획의 `{ id: 'bond', arg }` 대신. 앨범이 단계마다 남기려고). 100 장면 id 는 그림 id 와 같아요.
- 데이터: `src/data/cutscenes/bond.ts` 의 `bondStories[사람]` = `stack` · `title` · `gift` · `lesson` · `scenes[50|80|100]`. 8-2 는 여기에 8명을 더하면 돼요 (`BondPerson` 타입도). 대사에는 이름 대신 "팀장님" · "실장님" 을 써요 (블랙기업 루트에서 그대로 쓰려고).
- 규칙: `src/game/bondScenes.ts`. `bond.changed` (새 이벤트, `addBond` 가 냄) · `affinity.changed` (`before` 를 더함) 로 넘는 것을 봐요. 본 단계는 `store.bondScenes`. 예전 세이브는 2일째부터 출근할 때 하나씩 (상사는 50 에서 시작하므로 2 · 3일째에 50 장면이 와요).
- 장면 뒤 처리: `game/cutscene.ts` 의 `afterCut[id]` (앨범 다시 보기에서는 안 불러요). 80 = 맞히면 호감도 +2 · 숙련도 +3, 틀리면 숙련도 +1, 개발 노트 `인연: <이름>의 사고 이야기`. 100 = `store.titles` · `store.desk.owned` 에 넣기.
- 100 이 계속 주는 것: 동료는 메신저에 "이 단계 같이 봐 달라고 하기 (주 1회)" (자기 분야 업무일 때, 그 부분의 명령을 순서대로 알려 줌, `store.bondPerks.together`). 한결은 진급 면접에서 자기 질문의 틀린 답 하나를 더 지워 줌. 마도진은 연봉 심사에서 한 번 +2%p (`store.bondPerks.devilRaise`).
- 블랙기업 루트: 같은 장면, 말투는 장면 엔진이 바꾸고, 100 그림은 빼요 (본사 사람 그림이라서). 창업 루트: 장면 대신 메신저 한 줄.
- 개발 패널 "다음 인연 단계": 진짜 규칙으로 다음 단계까지 올려서 장면이 큐에 들어가요. 영상 `tools/video/bond.mjs`.

### 8-2. 나머지 동료 8명 인연 장면

- 윤성호 · 김하늘 · 문재현 · 서지윤 · 오태식 · 강보라 · 나은비 · 백도윤 (CTO). 8-1 틀 그대로 데이터만.
- 100 선물 물건과 칭호 목록을 CUTSCENE_PROMPTS.md 표와 맞춰요.

**8-2 에서 실제로 만든 것 (2026-12-07, #119):** 이제 사무실 사람 13명 모두 인연 장면이 있어요 (39개).

| 사람   | 80 사고 이야기 (스택)                       | 80 장소 | 칭호 · 선물 (id)                                                 |
| ------ | ------------------------------------------- | ------- | ---------------------------------------------------------------- |
| 백도윤 | 오래된 장애 회고: 사람 대신 길 (leadership) | 회의실  | CTO 의 자전거 친구 · 낡은 노트북 스티커 (`gift-cto-sticker`)     |
| 윤성호 | 되살려 본 적 없는 백업 (sql)                | 회의실  | 백업 지킴이 · 보리차 보온병 (`gift-sungho-thermos`)              |
| 김하늘 | 숫자 0.1% 차이: 조용히 건너뛴 줄 (python)   | 거리    | 새벽 러닝 크루 · 편의점 신상 스티커 (`gift-haneul-sticker`)      |
| 문재현 | 캐시 TTL 동시 만료 (redis)                  | 책상    | 캐시는 냉장고 · 작은 몬스테라 (`gift-jaehyun-monstera`)          |
| 서지윤 | 컨슈머 리밸런스 폭풍 (kafka)                | 식당    | 멱등하게 · 손글씨 Kafka 치트시트 액자 (`gift-jiyoon-cheatsheet`) |
| 오태식 | 디스크가 가득 참 (linux)                    | 옥상    | 말없이 통하는 · 낚시찌 모형 (`gift-taesik-float`)                |
| 강보라 | 피싱 링크 (security)                        | 회의실  | 의심 많은 동료 · 보안 키 모형 (`gift-bora-key`)                  |
| 나은비 | 아무도 안 읽은 온보딩 문서 (leadership)     | 옥상    | 인사팀 단골 · 사원 기념 배지 (`gift-eunbi-badge`)                |

- 장소는 배경 그림이 있는 곳만 써요 (복도는 그림이 없어 SVG 사람이 나와서 뺐어요). 50 은 모두 탕비실.
- 게임 셸에 없는 명령 (`df`, `du`) 은 대사 · 노트에 쓰지 않았어요. 레퍼런스 줄은 게임 레퍼런스 책에 있는 예시만 적어요 (성호 · 보라 · 은비 · CTO 는 맞는 예시가 없어 뺌).
- 8-5 (책상 꾸미기) 는 선물 id 13개를 그려요: 위 8개 + 8-1 의 5개.
- 영상: `node tools/video/bond.mjs <사람>` (예: `taesik`, `jiyoon`). 정답 버튼은 장면 데이터에서 읽어요.

### 8-3. 점심 · 카페 · 탕비실 (7단계 PR 3 과 합침)

- **점심 (12:00~13:00):** 사무실 화면에 `점심 먹으러 가기`. 같이 갈 사람 (7단계 `whereIs` 로 자리에 있는 동료 중 1~2명, 없으면 혼자) 과 메뉴 (국밥 · 돈까스 · 샐러드 · 편의점) 를 골라요.
  - 메뉴마다 값 · 컨디션 · 시간이 달라요 (`balance.lunch`). 같이 간 사람 호감도 +1. 단 카페 · 점심 · 탕비실 · 수다를 합쳐 하루 +1 까지예요 (`balance.bond.casualPerDay`, 1-1 장 1번).
  - 장면은 3장 규칙의 묶음 `lunch` (메뉴 × 사람 조합 일부, 6개 이상 + 짧은 판).
- **카페:** `buyCoffee()` 뒤 그날 첫 잔이면 묶음 `cafe` 에서 하나. 30% 로 아는 사람과 마주침 (선택지 하나, 호감도 +1).
- **탕비실:** 7단계 계획 그대로 (공짜, 회복 적음, 마주침 하루 한 번). 묶음 `pantry`.
- **집 활동:** `homeActivities` 6개에 각각 묶음 하나씩 짧은 장면 (혼잣말 2~3줄, 그림 없이). 같은 규칙.
- 테스트: 점심 시간 밖에서는 버튼 없음, 하루 한 번, 메뉴 값이 빠지는지.

**8-3 에서 실제로 만든 것 (2026-12-07, #122):**

- 코드: `game/breaks.ts` (점심 · 카페 · 탕비실 · 집 혼잣말), 장면 데이터 `src/data/cutscenes/daily.ts` (계획의 `lunch.ts` 대신 한 파일), 값은 `balance.lunch` · `balance.pantryBreak` · `balance.cafeMeetChance` · `balance.bond.casualPerDay`. 그날 기록은 저장 키 `breaks` (`{ day, lunch, pantry, met, casual }`, 날이 바뀌면 새로).
- **하루 +1 상한 (1-1 장 1번):** `addCasualBond` 가 카페 · 점심 · 탕비실 · 수다 (메신저 정해진 주제 + 층에서 말 걸기) 를 합쳐 하루 `casualPerDay` (1) 까지만 줘요. 예전엔 수다가 사람마다 하루 +1 이었어요. **AI 채팅에 내 말로 쓴 것 (`aiChat` +2) 은 상한에 안 들어가요** (직접 글을 쓰니까 수다가 아니라고 봄).
- **점심:** 12:00~13:00, 하루 한 번. 사무실 화면 `점심 먹으러 가기` → 메뉴 4개 + 같이 갈 사람 (그 시각 `whereIs` 가 `seat` 인 동료, 2명까지, 한결 빼고). 블랙기업 · 창업은 혼자. 같이 간 첫 사람이 상한 안에서 +1. 장소: 국밥 · 돈까스 = 식당, 샐러드 = 카페, 편의점 = 거리.
  - 묶음 `lunch` 10개: 국밥 · 돈까스 (선택지) · 샐러드 · 편의점 (혼자 / 같이) · 혼밥 · 월요일 · 금요일 (주급) · 장애 난 날 (선택지) · 박지훈과 · 희귀 "옆 테이블의 CTO". 희귀 빼고 모두 짧은 판.
- **카페:** `1층 카페 다녀오기` 의 그날 첫 잔만 묶음 `cafe` (8개: 아침 · 오후 · 월요일 · 계절 · 장애 · 단골 · 마주침 · 늦은 오후 마주침). 마주침은 그날 씨앗으로 30%, 그때 출근해 있는 개발 층 동료 + 다른 층 4명 중 한 명.
- **탕비실:** 본사 근무 시간에 `탕비실 가기` (무료 · 10분 · 컨디션 +3 · 하루 3번). 그 시각 `whereIs` 가 `pantry` 인 동료가 있으면 하루 한 번 마주침 (묶음 `pantry-meet` 3개, 선택지 2개), 아니면 혼자 장면 (묶음 `pantry` 4개). 두 묶음을 나눠서 조용한 방문 뒤에도 마주침이 나올 수 있어요. 버튼에 "N명 있음" 이 보여요.
- 대사에는 이름을 안 써요 (같이 간 사람이 바뀌어도 맞게). 사람 맛은 `smallTalk` (11명 × 한 줄) 로 넣었어요.
- **집 활동:** 게임 · 운동 · 야식 · 공부 · 사이드 프로젝트 5개에 묶음 `home-<id>` (3~4개씩, 2줄). 집 화면 생각 풍선에 줄마다 2.6초씩. 재택 야근은 PC 가 바로 열려서 뺐어요. 앨범에는 안 들어가요.
- 앨범: 일상 그룹에 25개 (점심 10 · 카페 8 · 탕비실 4 · 마주침 3, 장소 그림이 썸네일). 다시 보기는 `sample` 배역으로.
- 장소 `cafe` 를 더했어요 (`place-cafe.webp`, 그림이 없을 때 SVG 도 있음).
- **고친 것:** `seeded()` (8-0) 가 날짜만 다른 글자 (`lunch:41`, `lunch:42`) 에서 고르게 안 퍼져, 희귀 5% 가 묶음마다 0~12% 로 나왔어요. 끝에 섞는 단계 (murmur3 fmix32) 를 더하고 테스트를 넣었어요. 점심 · 카페 · 탕비실의 "누구와 마주치나" 는 7단계와 같은 `randomFrom` 을 써요.
- 테스트 `src/tests/breaks.test.ts` (18개), 영상 `node tools/video/breaks.mjs` (카페 마주침 → 둘과 점심 → 탕비실 마주침).
- **7-3 의 나머지 (월요일 주간회의 참석 · 있는 사람만 도움 요청 · 없는 전문가는 30분 뒤 메신저)** 는 다음 PR 로 나눴어요 (9장 표 6-2).

### 8-4. 이벤트 컷신

| 컷신           | 걸리는 곳                                                      | 내용                                                                                 |
| -------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 진급 ×5        | `game/promotion.ts` `promote()` 뒤                             | 직급마다 다른 장면 (주니어: 사원증 바뀜, 미들: 첫 후배, … CTO: 빈 CTO 방). 그림 5장. |
| 대회 입상      | `game/contest.ts` `finishContest()` 에서 1~3등                 | 시상식. 1등은 긴 판 + 그림, 2 · 3등은 짧은 판.                                       |
| 캡스톤         | `game/capstone.ts` 결과                                        | 발표장. 입상하면 그림.                                                               |
| 회식 ×2        | `game/shop.ts` `buy('dinner-team' / 'dinner-all')` → 그날 퇴근 | 고깃집. 3장 묶음 `dinner` (건배 · 한마디 · 선택지 1개). 블랙기업은 2차 강요 변형.    |
| 휴가 ×2        | `buy('hotel' / 'trip')` → 다음 날 아침                         | 호캉스 창밖 · 제주 바다. 다음 날 동료 한 명이 물어보는 짧은 장면.                    |
| 첫 출근 · 엔딩 | 이미 있는 장면                                                 | 앨범에 기록만 더해요.                                                                |

- 모두 `{ type: 'cut' }` 큐로 넣고, 앨범 그룹 "회사" · "큰일" 에 들어가요.
- 테스트: 각 걸리는 곳이 큐에 넣는지, 블랙기업 변형.

**8-4 에서 실제로 만든 것 (2026-12-07, #124):**

- 코드: 장면 데이터 `src/data/cutscenes/events.ts` (진급 · 대회 · 캡스톤 · 회식 · 휴가), 걸기는 `game/eventCuts.ts` (`installEventCutRules`, `rules.ts` 에서 설치). 계획의 `promotion.ts` · `contest.ts` 는 고치지 않고 이미 있는 이벤트 (`career.promoted`, `contest.finished`) 를 들어요. 캡스톤만 `capstone.finished` 이벤트를 새로 내요.
- **진급 ×5:** `promo-junior` ~ `promo-cto`, 그림 `promo-<직급>` + 대사 3~6줄 (축하는 짧게, 1-1 장 2번). 블랙기업은 그림 없이 짧은 변형 (마도진이 "직급만 바뀌고 일은 그대로"). 인턴으로 가는 건 장면 없음.
- **대회:** 1등은 `contest-first` (그림 `contest-win`), 2 · 3등은 `contest-podium` (`rank=` 로 등수, 그림 없음), 4등부터 없음.
- **캡스톤:** 상금이 있으면 `capstone-award` (`rank=`, 그림 `capstone-win`), 없으면 `capstone-result` (짧은 위로).
- **회식:** 낮에 사면 저장 키 `eventCuts.dinner` 에 적어 두고 **그날 퇴근해서 집에서** 묶음 `dinner` 에서 하나 (건배 · 한마디 · 선택지, 모두 짧은 판). 재택으로 집에서 사면 바로. 다른 날까지 남은 건 버려요. 전체 회식은 그림 `dinner-all`, 팀은 `dinner-team`. 블랙기업은 `dinner-black` (그림 없음, 거리): 2차 가면 컨디션 −8 · 마도진 +1, 핑계 대면 마도진 −1.
  - 이를 위해 큐에 **집에서만 트는 장면** (`{ type: 'cut', home: true }`) 을 더했어요. `quietAtHome()` (집 화면, 다른 창 없음) 일 때만 나오고, 그동안 다른 장면은 그대로 회사에서 나와요 (`canPlay`).
- **휴가:** `buy('hotel' / 'trip')` 을 `eventCuts.vacation` 에 적고 다음 날 아침 (`day.started`) `vacation-hotel` / `vacation-trip` (그림). 묻는 사람은 그날 출근한 개발 층 동료 중 하나 (`who=`), 창업 중이면 혼자 떠올리는 판.
- **앨범:** 회사 행사 장면 (`companyEvents`), 자회사 전출 (`black-transfer`), 창업 퇴사 (`founder-resign`) 도 `data/cutscenes/company.ts` 로 앨범에 넣고 재생하면 기록해요. **첫 출근 · 엔딩은 장면 틀 (SceneDef) 이 아니라 따로 만든 화면이라 이번엔 못 넣었어요** (8-8 엔딩 화면 때 같이).
- **컷신 시간 (1-1 장 4번):** `src/tests/cutsceneTime.test.ts`. 무거운 플레이 200일 (매일 점심 · 카페 · 탕비실 · 마주침, 월요일 회의, 인연 39장면, 진급 5, 대회 1등 10번, 캡스톤 4, 회식 20, 호캉스 40) 을 줄 수로 재면 **약 5,350초, 공부 시간 (하루 6시간 × 200일 = 108,000초) 의 5.0%** 예요. 10% 까지 남은 여유는 약 5%. 한 줄 = 1초 + 글자 12자/초, 선택지 4초, 그림 3초로 셌어요. 반복 묶음이 짧은 판보다 길면 실패하는 테스트도 같이 있어요.
- 테스트 `src/tests/eventCuts.test.ts` (11개), 영상 `node tools/video/events.mjs` (주니어 진급 → 17:50 팀 회식 → 퇴근 후 집에서 회식 → 호캉스 → 다음 날 아침 동료가 물어봄).

### 8-5. 책상 꾸미기 (돈 쓸 곳)

- 데이터 `src/data/deskItems.ts`:
  ```ts
  type DeskSlot = 'left' | 'right' | 'monitor' | 'wall' | 'shelf' | 'sticker'
  interface DeskItem {
    id: string
    name: string
    price: number | null
    slot: DeskSlot
    from?: 'bond' | 'achievement'
    act?: DeskAct
  }
  type DeskAct = 'lamp' | 'plant' | 'figure' | 'clock' | 'duck' | 'board' | 'fan'
  ```
- 상태 `store.desk = { owned: string[]; placed: Partial<Record<DeskSlot, string>>; stickers: { id: string; x: number; y: number }[]; color: string }` (새 맨 위 키).
- 다티몰 새 분류 `desk` (`categoryNames` 에 "책상"). 물건 12개 안팎, 5만 ~ 300만:
  - 책상 색 (흰 · 회색 · 검정 · 하늘색 상판, 각 50만), 모니터 받침, 화분 (물 주기), 무드등 (켜고 끄기, 야근 때 환경음과 연결), 탁상시계 (누르면 퇴근까지 남은 시간), 피규어 (누르면 한마디), 고무 오리 (누르면 `DuckApp` 이 열림), 미니 화이트보드 (개발 노트 최근 메모 한 줄), 선풍기, 노트북 스티커 묶음 (스티커 칸 자유 배치).
  - 인연 100 선물 13개와 업적 물건 (예: 장애 10번 → 소화기 모형) 은 `price: null` (못 삼).
- 화면: 새 `DeskDecor.vue` 를 사무실 내 자리에 얹어요 (`OfficeScene.vue` 에는 한 줄만). 다티몰에서 사면 "책상에 놓기" 를 눌러 칸을 골라요.
- 상호작용 규칙: 화분은 하루 한 번 물, 7일 연속이면 꽃 (업적 하나). 다른 장식은 누르면 반응만, 게임 수치는 바꾸지 않아요 (무드등만 야근 컨디션 −1 덜 깎임 정도로 아주 작게).
- 블랙기업 루트: 책상이 좁아 칸이 3개뿐.
- 테스트: 산 물건만 놓기, 칸 하나에 하나, 선물은 못 삼, 세이브에 남음.

**8-5 에서 실제로 만든 것 (2026-12-08, #125):**

- 코드: 데이터 `src/data/deskItems.ts` (물건 · 그림 · 스티커), 규칙 `game/desk.ts`, 화면 `components/desk/` (`DeskDecor.vue` 는 사무실 SVG 안에 두 겹으로: 책상 바로 뒤 `under` = 색 · 스티커, 키보드 뒤 `over` = 칸의 물건. `DeskPanel.vue` 는 사무실 왼쪽 위 창, `DeskShape.vue` 는 도형 하나). `OfficeScene.vue` 에는 두 줄 + `책상 꾸미기` 버튼 · 창 · 선반 화분 조건.
- **그림은 SVG 도형 데이터**예요 (그림 파일 없음). 물건마다 칸의 기준점 (아래 가운데) 둘레 도형 목록, 켜짐 · 꺼짐 · 꽃 핀 뒤에만 그리는 도형, 선풍기 날개 회전과 서버 불빛 깜빡임 (SVG 애니메이션). 테스트가 도형이 칸 상자 (`slotBox`) 를 안 벗어나는지, 색이 하늘색 · 검정 · 흰색 · 회색 (화분만 사무실과 같은 초록) 인지 봐요.
- 칸 (1200 × 720 기준): 책상 왼쪽 (스탠드와 모니터 사이) · 책상 오른쪽 (머그와 화분 사이) · 모니터 위 · 벽 (선반 아래 오른쪽) · 선반 (작은 화분 자리, 물건을 놓으면 화분이 빠져요) · 스티커 (책상 서랍 앞, 12장까지). 책상 위 물건은 왼쪽 · 오른쪽 어디든 놓여요. 블랙기업 책상은 왼쪽 · 오른쪽 · 모니터 위 3칸, 스티커 없음.
- **다티몰 `책상` 분류 13개:** 상판 흰색 · 회색 · 하늘색 (각 50만, 기본은 검정이라 검정은 안 팔아요), 무드등 18만, 작은 화분 5만, 탁상시계 12만, 로봇 피규어 30만, 고무 오리 5만, 미니 화이트보드 15만, 탁상 선풍기 9만, 노트북 스티커 묶음 5만 (6장), **미니 서버 랙 모형 300만** (계획의 "모니터 받침" 대신: 모니터 아래는 칸을 만들 자리가 없어 선반에 올리는 비싼 장식으로 바꿨어요).
- **인연 100 선물 13개**를 모두 그렸어요 (`price: null`, 다티몰에 안 나옴). 받으면 빈 칸에 바로 놓여요 (`receiveDesk`, `bondScenes.ts` 도 이걸 써요). 스티커 선물 둘 (CTO 자전거 · 하늘 신상) 은 스티커 목록에 들어가요.
- 사면 빈 칸에 바로 놓이고, 칸이 차 있으면 서랍에 들어가 다티몰 줄에 `책상에 놓기` 가 보여요 (누르면 그 칸의 물건과 바꿈). 사무실 `책상 꾸미기` 에서 칸마다 물건 고르기 (다시 누르면 치우기), 색, 스티커 (고르고 서랍 앞 누르기, 하나 떼기 · 모두 떼기).
- 누르면: 무드등 · 선풍기 켜고 끄기 (저장됨), 화분 · 몬스테라 물 주기 (하루 한 번, **7일 연속이면 꽃 · 새 잎 + 업적 `desk-bloom` "꽃이 폈다"**, 하루 거르면 처음부터), 탁상시계 = 퇴근까지 남은 시간, 화이트보드 = 개발 노트 최신 제목 (그림에도 두 줄로 써 있음), 로봇 · 선물 = 한마디씩 돌아가며, 고무 오리 = DuckDB 앱이 열린 직급이면 PC 에 앉아 DuckDB 를 열고, 아니면 고무 오리 디버깅 한마디.
- 게임 수치는 무드등 하나만: 켜 두면 퇴근 뒤 PC 피로가 2배 → 1.9배 (`MOOD_LAMP_CUT` 0.05, 야근 3시간에 컨디션 약 1 덜 닳음). 계획의 "환경음과 연결" 은 이번에 안 했어요.
- 저장: `store.desk` 에 `placed` · `stickers` · `color` · `off` · `plants` · `bloomed` 를 더해 **세이브 버전 6** (v5 → v6 이 빈 값으로 채워요).
- 업적 물건 (`from: 'achievement'`, 예: 소화기 모형) 은 틀만 있고 물건은 8-8 에서 더해요.
- 테스트 `src/tests/desk.test.ts` (16개), 영상 `node tools/video/desk.mjs` (선물 → 다티몰에서 무드등 사서 놓기 → 하늘색 상판 · 로봇 · 서버 랙 · 스티커 → 누르기 · 물 주기 → 밤 무드등).

### 8-6. PC · 캐릭터 꾸미기 (돈 쓸 곳)

- **바탕화면:** `DesktopScreen.vue` 의 `wallpapers` 를 `src/data/pcItems.ts` 로 옮겨요. 지금 4개는 공짜, 새로 8개를 다티몰 분류 `pc` 에서 팔아요 (5만 ~ 50만). 그림은 CSS 그라디언트 또는 `src/assets/wallpapers/*.webp` (CUTSCENE_PROMPTS.md 의 바탕화면 프롬프트).
- **PC 스티커:** 바탕화면에 붙이는 스티커 (2만 ~ 10만, 20개 안팎, SVG 아이콘 모양). 끌어서 붙이고 우클릭 떼기. `store.pc = { wallpapers: string[]; stickers: { id; x; y }[] }`.
- **캐릭터 꾸미기:** `looks.ts` 에 사서 여는 옷 · 액세서리를 더해요 (`from` 직급 외에 `price`). `outfitUnlocked` 에 "샀는지" 를 더해요. 새 액세서리 (목도리 · 비니 · 이어폰 · 사원증 줄 색) 는 `HeadParts.vue` 에 그려요. 20만 ~ 200만.
- 색 규칙: 하늘색 · 검정 · 회색 · 흰색 계열만. 빨강 · 초록 같은 다른 강조색 금지 (이미 있는 경고색 제외).
- 테스트: 안 산 바탕화면은 못 고름, 예전 `prefs.wallpaper` 0~3 이 그대로 됨.

**8-6 에서 실제로 만든 것 (2026-12-08, #126):**

- 코드: 데이터 `src/data/pcItems.ts` (바탕화면 12 · 스티커 20), 규칙 `game/pc.ts`, 화면 `components/os/DesktopDecor.vue` (스티커 층 + 바탕화면 고르기 창 + 스티커 서랍) · `PcStickerBadge.vue`. `DesktopScreen.vue` 는 바탕화면 목록을 지우고 `currentWallpaper()` 를 써요.
- **바탕화면:** 공짜 4개는 예전 순서 그대로 (`prefs.wallpaper` 0~3, 예전 세이브 그대로). 다티몰 분류 `pc` ('PC 꾸미기') 에서 그림 8장: 첫 커밋 5만, 설계도 10만, 새벽 옥상 15만, 비 오는 창 15만, 한강의 밤 20만, 키보드 위 고양이 25만, 서버실 30만, 제주 바다 50만. 그림은 `src/assets/wallpapers/*.webp` (사용자가 자리를 비운 사이 Claude 가 그림 도구로 뽑아 골랐어요). 사면 바로 바탕화면이 바뀌어요. 그림 바탕화면에서는 가운데 로고를 숨겨요.
- **상태는 계획과 조금 달라요:** 산 것은 다른 다티몰 물건처럼 `store.shop.owned` 에 있고, `store.pc = { wallpaper: string | null; stickers: { id; x; y }[] }` 만 새로 생겼어요 (새 맨 위 키라 세이브 버전은 6 그대로). `wallpaper` 가 null 이면 공짜 바탕화면 (`prefs.wallpaper`), 산 기록이 없는 id 면 공짜로 돌아가요.
- **PC 스티커 20개** (2만 ~ 10만): 게임 아이콘 14 + 글자 6 (LGTM · WIP · 200 OK · 404 · sudo · Ship it), 동그라미 · 네모, 색은 하늘색 · 파랑 · 검정 · 흰색 · 회색만. 바탕화면 우클릭 → `스티커 붙이기` 서랍에서 끌어다 붙이고, 붙인 것은 끌어서 옮기고 우클릭으로 떼요 (한마디). 하나에 한 번, 20개까지, 자리는 바탕화면 너비 · 높이의 비율로 저장돼 창 크기가 바뀌어도 그대로예요.
- **옷 · 소품 (다티몰 분류 `look`, '옷 · 소품'):** 옷 가디건 60만 · 패딩 200만, 소품 비니 20만 · 무선 이어폰 30만 · 목도리 40만. `outfitUnlocked` · `accessoryUnlocked` · `validLook` 이 산 목록 (`look-<id>`) 을 받아요. 진급 알림에는 안 나와요. 거울에서는 안 산 것이 흐리게 "다티몰" 표시. 얼굴 (`FaceAvatar` · `HeadParts`) 과 사무실 뒷모습 (`OfficeScene`) 에 그렸어요. 세이브 카드도 산 소품을 보여 줘요 (`SlotSummary.bought`).
- **안 한 것:** 사원증 줄 색. 플레이어 사원증 줄은 지금 어디에도 그려지지 않아서 이번에는 뺐어요.
- 테스트 `src/tests/pc.test.ts` (11개), 영상 `node tools/video/pc.mjs` (다티몰에서 한강의 밤 사기 → 바로 바뀜 → 우클릭 스티커 붙이기 · 떼기 → 바탕화면 고르기 → 거울에서 패딩 · 비니 · 목도리 → 책상 뒷모습).

### 8-7. 이사 (큰 돈 쓸 곳)

- 데이터 `src/data/homes.ts`:

  | id        | 이름        | 보증금  | 월세 (주급에서) | 출근 시간 | 효과                                         |
  | --------- | ----------- | ------- | --------------- | --------- | -------------------------------------------- |
  | studio    | 원룸 (처음) | 0       | 0               | 50분      | 지금 그대로                                  |
  | officetel | 오피스텔    | 1,000만 | 주급의 8%       | 30분      | 집 활동 칸 +1, 아침 컨디션 +3                |
  | tworoom   | 투룸 전세   | 3,000만 | 0               | 25분      | 집 꾸미기 칸 +2, 작업방 (사이드 프로젝트 +1) |
  | apartment | 아파트 전세 | 7,000만 | 0               | 15분      | 손님 초대 (인연 80 이상 동료 집들이 장면)    |

- 상태 `store.house = { place: string; deposit: number }` (새 맨 위 키, `store.home` 은 그대로).
- 보증금은 **돌려받는 돈**: 더 작은 집으로 가거나, 창업 자금으로 꺼내거나 (`startupSaved` 에 더함), 2세 때 물려줘요.
- 이사 날 컷신 (짐 상자, 동료 메시지) 묶음 `moving`, 그림 집마다 1장.
- 집 화면 `HomeScene.vue` 배경을 집마다 바꿔요.
- 직급 조건: 오피스텔 주니어, 투룸 미들, 아파트 리드.
- 테스트: 보증금 빠지고 돌아오는지, 월세가 payday 에 빠지는지, 창업 자금 연결.

**8-7 에서 실제로 만든 것 (2026-12-08, #127):**

- 코드: 데이터 `src/data/homes.ts` (집 4개 + 숫자), 규칙 `game/house.ts`, 화면 `components/HousePanel.vue` (집 알아보기 창) · `HomeScene.vue` (집마다 방), 장면 `data/cutscenes/moving.ts`.
- **"칸" 은 이렇게 풀었어요:** 집 활동에는 원래 개수 제한이 없어서 "집 활동 칸 +1" 은 **새 활동 `건물 헬스장`** (오피스텔부터, 40분 · 컨디션 +6) 으로, 집 꾸미기도 칸이 없어서 "집 꾸미기 칸 +2" 는 **다티몰 집 꾸미기 둘** (`벽걸이 TV` 150만 · `북셸프 스피커` 60만, 투룸부터 팔고, 더 작은 집으로 가면 그림 · 밤잠 +2 가 빠짐) 로 했어요. 큰 집은 작은 집의 효과를 모두 가져요.
- 출근 시간: 원룸은 지금 값 그대로 (`balance.commuteMinutes` 60분, 계획의 50분이 아님), 오피스텔 40 · 투룸 35 · 아파트 25분. 퇴근해서 집에 오는 시각만 바뀌어요 (아침 출근 시각은 그대로).
- 아침 컨디션 +3 (오피스텔부터) 은 밤잠 회복에 더해요 (`houseSleepBonus`, 잠자기 버튼 숫자에도 보임). 작업방은 사이드 프로젝트 포트폴리오 +1 → +2.
- 이사: 집에서 저녁에 `집 알아보기` → 집 카드 4장. 직급 (오피스텔 주니어 · 투룸 미들 · 아파트 리드), 2시간 걸림 (자정 넘으면 안 됨), 한 번 옮기면 5일 뒤에 다시. 예전 보증금을 돌려받고 새 보증금을 내서 **차액만 있으면 돼요.** 장부에 `보증금 돌려받음 (…)` · `보증금 (…)` 두 줄.
- 월세: 오피스텔만, 주급날 주급 다음에 주급의 8% (`월세 (오피스텔)`). 통장이 모자라면 보증금에서 빠져요. 창업자 루트도 월세는 나가요 (주급은 없음).
- 창업 자금: 창업한 뒤 집 알아보기에 `보증금을 창업 자금으로` (원룸으로 옮기고 `store.founder.fund` 에 더함). 창업 전에 `startupSaved` 에 더하지는 않았어요 (보증금은 사는 동안 묶인 돈이라서).
- 상태 `store.house = { place, deposit, movedDay, lived, invitedDay }` (새 맨 위 키, 세이브 버전 6 그대로). 2세 (8-10) 는 `place` · `deposit` 을 넘겨 주면 돼요.
- 장면 (앨범 `큰일`): `move-officetel` · `move-tworoom` (그림), `move-apartment` (그림 없이 거리, 한결이 집들이를 물어봄). 집마다 처음 한 번, 그날 저녁 집에서. **집들이** (`housewarming`, 앨범 `일상`, 그림 `move-apartment`): 아파트의 집 활동 `손님 초대` (2시간 30분 · 6만 원 · 컨디션 +5, 일주일에 한 번) 가 인연 80 이상 동료 가까운 순서로 셋까지 부르고 그들이 한 줄씩 말해요. 호감도는 올리지 않아요 (학습 원칙 1-1). 블랙기업 루트에서는 그림 대신 골목 배웅.
- 집 화면: 원룸 그대로, 오피스텔 = 높은 층에서 본 도시 + 벽걸이 에어컨, 투룸 = 왼쪽에 작업방 문 (누르면 한마디), 아파트 = 강과 다리가 보이는 창 + 커튼. 위 제목이 `우리 집 · <집 이름>`.
- 컷신 시간 테스트에 이사 3번 + 집들이 20번을 넣었어요: 5.0% → **5.3%**.
- 테스트 `src/tests/house.test.ts` (14개), 영상 `node tools/video/moving.mjs` (원룸 → 오피스텔 장면 → 투룸 · TV · 작업방 문 → 아파트 → 집들이).

### 8-8. 업적 상 (칭호 · 쿠폰)

- `src/data/titles.ts`: 칭호 = `{ id, name, from: 'achievement' | 'bond' | 'event' }`. 업적 42개 중 30개 안팎에 칭호, 몇 개는 책상 물건 (8-5). 비밀 업적은 짧은 컷신.
- 상태 `store.titles = { owned: string[]; worn: string | null }`. 메신저 프로필 · 커리어 카드 · 랭킹 이름 아래 한 줄.
- 쿠폰: 업적 10 · 20 · 30 · 42개에 5 · 10 · 15 · 20% 쿠폰 하나씩. `store.coupons = { pct: number; used: boolean }[]`. 다티몰에서 살 때 고를 수 있고, 한 번 쓰면 끝. 창업 자금 · 이사 보증금 · 주식 · 2세에는 못 써요.
- `game/shop.ts` `buy(id, couponIndex?)` 로 값을 바꿔요. 화면 `ShopApp.vue` 에 쿠폰 고르기.
- 테스트: 개수 넘을 때 한 번만, 제외 분류, 쿠폰 한 번.

### 8-9. 주식 (가상 시장)

- **게임 안 가상 회사만.** 실제 종목 · 실제 시세는 쓰지 않아요. 투자 조언처럼 보이는 글도 쓰지 않아요.
- 새 앱 "증권" (`src/components/apps/StockApp.vue`, app id `stock`, 주니어부터). 종목 6개 (`src/data/stocks.ts`):
  - 다티부스 (우리 회사), 다티부스 솔루션즈 (자회사), 클라우드 회사, 게임 회사, 반도체 회사, 배달 앱 회사. 이름은 모두 지어낸 것.
- 값 움직임 (`src/game/stocks.ts`, 순수 함수): 그날 씨앗으로 작은 무작위 걸음 + 게임 사건 충격.
  - 우리 회사: 장애가 오래가면 −, 대회 입상 · 큰 배포 성공이면 +. 기술 소식 (`news.ts`) 의 분야와 종목을 이어요.
  - 장 시간 09:00~15:30 (게임 시계), 주말 휴장.
- 수수료 0.015%, 팔 때 세금 0.2%. 빚 · 신용 없음. 가진 돈으로만.
- 농담 장면: 우리 회사 주식을 장애 공지 전에 팔면 보안팀 강보라가 "내부자 거래" 를 묻는 컷신 (벌금 없음, 업적 'oops' 하나).
- 상태 `store.stocks = { held: Record<id, { qty: number; avg: number }>; history: Record<id, number[]> }` (history 는 최근 60일만).
- 테스트: 같은 씨앗 같은 값, 장 시간 밖 주문 막기, 수수료 · 세금 계산, 돈 모자람.

### 8-10. 2세 (환생, 새 게임+)

- **열리는 때:** 어떤 루트든 엔딩을 본 뒤 (`store.ending.seen` 또는 창업 · 블랙 엔딩), 집 화면 또는 커리어 카드에 "다음 세대" 버튼.
- **값:** `balance.heir.cost` = 5,000만 원 (CTO 이후 약 100일 모으는 돈). 이사 보증금도 함께 넘어가요.
- **물려받는 것:**
  - 남은 돈의 50%, 이사한 집과 보증금, 책상 물건 · PC 꾸밈 · 산 옷, 칭호, 주식 (그대로), 인수한 회사 (8-11).
  - 도감 · 앨범 · 업적 기록은 원래 세이브와 따로라 그대로 남아요.
- **새로 하는 것:** 직급 인턴, 날짜 1일, 미션 진도 · 숙련도 · 호감도 · 자격증 처음부터. Git 미션부터 다시.
- **달라지는 것:**
  - 이름은 새로 지어요 (`store.profile.name`). `store.legacy = { generation: number; parents: { name: string; look: Look; path: PathId; rank: RankId; day: number }[] }` (새 맨 위 키).
  - 부모 (이전 플레이어) 는 NPC "고문" 으로 남아요. 메신저로 가끔 한마디, 주 1회 "집안 비법" 힌트 하나. 얼굴은 저장된 `look` 으로 그려요.
  - 동료들은 그대로지만 "그 집 아이" 를 알아봐요 (첫날 장면 변형). 몇 년 뒤라는 설정이라 이서준은 선임이 되어 있어요 (직함만 바꿈).
  - 세대마다 칭호 "2대째 개발자" 등.
- **구현:** `src/game/heir.ts` `startHeir()`: 물려받을 것만 뽑아 두고 `initialProgress()` 로 덮은 뒤 다시 넣어요. 같은 슬롯에 저장해요. 되돌릴 수 없으니 확인 창 두 번.
- 컷신: 아이 첫 출근 (부모가 배웅) 1장, 그림 1장.
- 테스트: 물려받는 것 / 지워지는 것 목록, 돈 50%, 세대 수, 예전 세이브 (legacy 없음).

### 8-11. 회사 인수 (사용자 프로젝트, 주소 받은 뒤)

- **먼저 사용자에게 GitHub 주소를 받아요.** 받기 전에는 이 PR 을 시작하지 않아요.
- 회사 하나 = 사용자 프로젝트 하나. `src/data/companies.ts`: `{ id, name, repo, stack, desc, price, missions? }`. README 를 읽고 회사 소개와 미션 2~3개를 만들어요 (그 프로젝트의 실제 기술로).
- 흐름: 리드부터 (창업 루트는 창업 뒤) "투자" 앱 탭에서 지분을 사요. 51% 가 되면 인수 컷신 (그 회사 사무실 · 대표와 악수), 그 회사 미션이 업무 포털에 열리고 분기 배당 (작게).
- 가격 1억 ~ 5억. 2세가 물려받아요.
- 개인 정보 주의: README 에 실명 · 이메일이 있으면 게임 글에 넣지 않아요.

---

### 8-12. 기술 소식 문제 (호감도도 공부로)

지금은 동료가 보낸 기술 소식에 `관심 있어요` 만 눌러도 호감도 +3 (`balance.bond.newsLike`) 이 올라요 (`src/game/news.ts` `replyToNews`). 읽었는지 확인하지 않아요. 이걸 짧은 문제로 바꿔요.

- **흐름 (메신저):** 소식 → `관심 있어요` 를 누르면 동료가 바로 묻는 말투로 문제 하나 (3지선다) → 고르면 동료가 답과 한 줄 설명.
  - 맞히면 호감도 +3, 그 소식 분야 스택 숙련도 +1 (`gainForReference` 처럼 하루 상한 안에서), 노트에 문제와 답까지 저장.
  - 틀리면 호감도 +1, 동료가 설명해 주고 노트에 저장 (틀린 것도 공부라서 0 은 아니에요).
  - `나중에` 는 지금처럼 호감도 없음. 문제는 그날 퇴근 전까지 메신저에 남아 있어요.
  - `링크 열기` 는 그대로 (처음 한 번 +1). 기사를 읽고 풀면 맞히기 쉬워요.
- **문제 만들기 (두 곳):**
  1. **서버 (Groq):** `src/cloud/news.ts` `summaryPrompt` 에 `quiz: { q, choices[3], answer, why }` 를 더해요. 요약과 마찬가지로 **제목 · 요약에 적힌 사실만으로** 만들게 해요 (지어낸 사실 금지). 받은 뒤 검사: 보기 3개가 서로 다르고, 답 번호가 0~2, `why` 가 60자 이내. 검사에 떨어지면 그 소식은 문제 없이 2번으로 가요.
     - D1 `news` 표에 `quiz TEXT` (JSON) 열을 더해요. `src/cloud/server.ts` 의 `migrateRanks` 처럼 첫 요청 때 `ALTER TABLE` 하고, `migrations/0004_news_quiz.sql` 에도 같은 SQL 을 둬요.
  2. **분야 문제 은행 (늘 있음):** `src/data/newsQuiz.ts` 에 분야 (`NewsTopic` 8개) 마다 문제 6개 이상. 그 분야의 기본 개념 문제예요 (예: stream "컨슈머 그룹 안에서 파티션 하나를 동시에 읽는 컨슈머는 몇 개?"). 서버 문제가 없거나 요약이 비었을 때 (`summary: ''`), 그리고 `fallbackNews` 에 써요. 같은 문제는 30일 안에 다시 안 내요 (`store.news` 에 본 문제 id).
- **AI 문제 검증 (선택):** 분야 문제 은행 문제는 `src/tests/newsQuiz.test.ts` 에서 형식 (보기 3개, 답 범위, 설명 길이, 분야마다 6개 이상) 을 확인해요.
- **건드리는 파일:** `src/data/news.ts` (`NewsItem.quiz?`), `src/game/news.ts` (`replyToNews`, 새 `answerNewsQuiz(room, i)`), `src/components/apps/MessengerApp.vue` (보기 버튼), `src/cloud/news.ts`, `src/data/newsQuiz.ts`, `src/config/balance.ts` (`newsRight` 3, `newsWrong` 1).
- 블랙기업 루트: 같은 문제, 말투만 `blackVoice`.
- 테스트: 맞힘 · 틀림 호감도, 하루 숙련도 상한, 서버 문제 검사 (`parsePicks` 처럼 순수 함수로), 문제 없는 소식은 은행에서, 30일 안 반복 없음.
- 이 PR 은 다른 8단계 PR 과 파일이 겹치지 않아서 **언제든 먼저 해도 돼요** (`MessengerApp.vue` 를 고치는 다른 열린 PR 만 확인).

### 8-13. 위키 교과서에 움직이는 그림 (모든 챕터)

사용자 요청 (2026-12-08): 교과서 (사내 위키) 에서 구조도를 보여 주며 **움직임으로** 설명해요. "이렇게 흘러가서 이쪽이 더 빠르다", "이 코드는 이 역할을 한다", "이 저장소에서 이 명령을 치면 안에 이런 브랜치가 생긴다" 같은 것을 그림이 움직이며 보여 줘요. **필요한 곳은 전부** 넣어요 (아래 표, 챕터 62개).

#### 지금 구조

- 교과서 데이터 `src/data/textbook.ts`: `books` (13권) → `chapters` → `blocks` + 확인 문제 `check`. 블록 종류는 `p` · `code` · `tip` · `warn` · `list` · `table` 뿐이에요.
- 화면 `src/components/WikiPane.vue`: 블록을 `v-if` 로 하나씩 그려요 (89줄 근처). 레퍼런스 책 링크와 확인 문제가 그 아래에 있어요.

#### 새 블록: `{ anim: string }`

- `Block` 에 `{ anim: string; caption?: string }` 을 더해요. 값은 그림 id 예요 (보통 챕터 id 와 같고, 한 챕터에 여러 개면 `sql-index-scan` 처럼).
- 그림 데이터는 `src/data/diagrams/<책 id>.ts`, 모아서 `src/data/diagrams/index.ts` 의 `diagramById`.
- 그리는 컴포넌트 `src/components/diagram/DiagramPlayer.vue` (SVG). WikiPane 에는 `<DiagramPlayer v-else-if="'anim' in b" :id="b.anim" />` 한 줄만 더해요.

#### 그림 데이터 모양 (선언형, 코드 없이)

```ts
// src/data/diagrams/types.ts
interface DiagramDef {
  id: string
  title: string
  width: number // viewBox, 보통 640 × 300
  height: number
  nodes: DNode[] // 처음 모습
  steps: DStep[] // 한 단계 = 화면 아래 설명 한 줄 + 바뀌는 것들
}
type DNode =
  | { id: string; kind: 'box'; x: number; y: number; w: number; h: number; label: string; tone?: Tone }
  | { id: string; kind: 'commit'; x: number; y: number; label?: string } // 동그라미
  | { id: string; kind: 'ref'; at: string; label: string; head?: boolean } // 브랜치 · HEAD 꼬리표
  | { id: string; kind: 'edge'; from: string; to: string; label?: string; dashed?: boolean }
  | { id: string; kind: 'code'; x: number; y: number; lines: string[] } // 줄마다 강조 가능
  | { id: string; kind: 'bar'; x: number; y: number; w: number; value: number; max: number; label: string }
type Tone = 'plain' | 'sky' | 'dark' | 'muted' | 'warn'
interface DStep {
  say: string // 아래 설명 한 줄 (RichText: `code`, **굵게**)
  cmd?: string // 이 단계에서 친 명령 (터미널 모양 한 줄)
  add?: DNode[]
  remove?: string[]
  move?: { id: string; x?: number; y?: number; at?: string }[] // ref 는 at 으로 다른 commit 에 붙어요
  token?: { along: string[]; label?: string; count?: number } // 엣지를 따라 점 (요청 · 메시지 · 데이터) 이 흘러감
  glow?: string[] // 강조 (하늘색 테두리)
  dim?: string[]
  lines?: { node: string; lines: number[] } // code 노드의 몇 번째 줄 강조
  bars?: { id: string; value: number }[] // 막대가 자라며 속도 · 개수 비교
}
```

- 움직임은 CSS transition (위치 · 투명도 · 막대 길이) 과 SVG 점 이동이에요. 라이브러리를 더하지 않아요.
- 조작: `재생` · `일시정지` · `이전` · `다음` · `처음부터`, 단계 점 (●○○). 키보드 ← → 로도 넘겨요. 자동 재생은 하지 않고, 처음엔 1단계 그림 + 재생 버튼이에요 (읽는 흐름을 끊지 않게).
- `prefers-reduced-motion` 이면 움직임 없이 단계만 바뀌어요 (`game/scene.ts` 의 `prefersReducedMotion()` 재사용).
- 색: 하늘색 · 검정 · 회색 · 흰색만. 경고 (`warn`) 는 이미 쓰는 경고색 그대로.
- 글은 그림 안에 짧은 꼬리표만, 설명은 아래 `say` 한 줄로 (모바일에서도 읽히게). 너비 640 기준, 좁으면 비율대로 줄어요.

#### Git 그림은 진짜 엔진으로 만들어요

- Git 그림 (`git`, `collab` 책) 은 손으로 좌표를 찍지 않아요. **명령 목록을 게임 Git 엔진에서 실제로 실행**하고 단계마다 `historyGraph` (`src/terminal/gitView.ts`) 결과를 그림으로 바꿔요. 그래서 그림이 엔진과 늘 같아요.
  ```ts
  { id: 'collab-merge', kind: 'git', setup: ['git init', 'echo a > a.txt', 'git add .', 'git commit -m 시작'],
    steps: [{ cmd: 'git switch -c feat', say: '새 브랜치 `feat` 가 지금 커밋을 가리켜요.' }, …] }
  ```
- 실행은 테스트와 같은 방식 (빈 작업공간 + `createShell(io, ws).run`) 으로 **빌드 전에 미리** 해서 결과를 `src/data/diagrams/git.gen.json` 으로 저장해요 (`npm run diagrams`, `tools/diagrams.mjs`). 게임 안에서 매번 돌리지 않아요.
- 테스트 `src/tests/diagrams.test.ts` 가 다시 실행해서 저장된 JSON 과 같은지 비교해요 (레퍼런스 책 예시를 엔진으로 확인하는 것과 같은 생각).

#### 챕터별 그림 목록

표의 "그림" 이 비어 있는 챕터는 없어요. 한 챕터에 1개, 필요하면 2개.

| 책           | 챕터 id             | 그림 (움직임)                                                                                                   |
| ------------ | ------------------- | --------------------------------------------------------------------------------------------------------------- |
| terminal     | term-move           | 폴더 나무에서 "현재 위치" 표시가 `cd` · `cd ..` · `cd ~` 를 따라 이동, `pwd` 가 경로를 읽어 줌                  |
| terminal     | term-files          | `touch` · `mkdir` · `mv` · `cp` · `rm` 마다 나무에 파일이 생기고 옮겨지고 사라짐                                |
| git          | git-why             | 작업 폴더 → 스테이징 → 저장소 세 칸, 파일이 `add` · `commit` 으로 칸을 건너가고 커밋 동그라미가 쌓임            |
| git          | git-commands        | (진짜 엔진) `status` · `add` · `commit` · `log` · `diff` 를 차례로, 세 칸 그림 + 커밋 줄                        |
| git          | git-bugfix          | (진짜 엔진) 브랜치 따기 → 고치기 커밋 → main 에 합치기, 회사 규칙 순서대로                                      |
| collab       | collab-message      | 나쁜 메시지 · 좋은 메시지 커밋 줄 비교, `git log --oneline` 이 읽히는 차이                                      |
| collab       | collab-restore      | 세 칸 그림에서 `restore` (작업 폴더로 되돌림) 와 `restore --staged` (스테이징에서 빼기) 화살표                  |
| collab       | collab-merge        | (진짜 엔진) 두 브랜치가 갈라졌다가 merge 커밋으로 만남, 같은 줄을 고치면 충돌 표시 → 고치고 커밋                |
| collab       | collab-revert       | (진짜 엔진) 이미 push 한 커밋은 지우지 않고 "반대로 하는 커밋" 이 새로 붙음, reset 과 나란히 비교               |
| collab       | collab-cherry-pick  | (진짜 엔진) 다른 브랜치의 커밋 하나가 복사되어 지금 브랜치 끝에 붙음 (새 해시)                                  |
| collab       | collab-secret       | 비밀 파일이 `.gitignore` 에 걸려 스테이징 칸으로 못 들어감, 이미 커밋된 것은 기록에 남는 것을 강조              |
| collab       | code-review         | PR 상자에 리뷰 댓글이 달리고 → 고침 커밋 → 승인 → merge, 흐름도                                                 |
| sql          | sql-select          | 표에서 `WHERE` 가 행을 거르고 `SELECT` 가 열을 고르고 `ORDER BY` 로 줄이 정렬되는 순서                          |
| sql          | sql-group           | 행들이 그룹 상자로 모이고 `COUNT` 가 붙고, `HAVING` 이 그룹을 걸러 냄                                           |
| sql          | sql-change          | `INSERT` 로 행 추가, `UPDATE` 로 칸 바뀜, `WHERE` 없는 `DELETE` 가 전부 지우는 경고                             |
| sql          | sql-restore         | 트랜잭션 상자 안에서 바꾸다 `ROLLBACK` 하면 원래대로, `COMMIT` 하면 확정. 백업 표에서 되살리는 화살표           |
| sql          | sql-update-from     | 이력 표의 행이 짝을 찾아 본 표의 칸을 덮어씀 (조인 선)                                                          |
| sql          | sql-index           | 2개: 전체 훑기 (행을 하나씩 다 봄, 막대 1,000) vs 인덱스 (나무를 3번 타고 내려감, 막대 3) **속도 비교**         |
| sql          | sql-join            | 두 표의 같은 키끼리 선이 이어지고 결과 표가 만들어짐. INNER 와 LEFT 차이 (빈 칸 NULL)                           |
| linux        | linux-logs          | 로그 줄이 `grep` → `head` → `tail` 파이프를 지나며 줄어드는 흐름                                                |
| linux        | linux-disk          | 디스크 막대가 로그로 차오르고 `du` 로 범인 폴더를 찾고 정리하면 내려감, `systemctl restart` 로 서비스 상태 바뀜 |
| incident     | incident-order      | 장애 대응 순서 (알림 → 영향 확인 → 완화 → 원인 → 공지) 상자를 따라 점이 이동                                    |
| incident     | incident-postmortem | 시간 줄 (타임라인) 위에 사건이 찍히고 원인 · 조치 · 재발 방지 칸으로 정리                                       |
| incident     | incident-runbook    | 헬스체크 요청이 주기적으로 서버로 가고 실패가 쌓이면 알림 → 런북 단계                                           |
| python       | python-traceback    | 함수 호출이 쌓이는 스택, 맨 아래에서 에러가 나서 위로 올라오며 Traceback 줄이 생김 (아래에서 읽기)              |
| python       | python-text         | 정규식이 글 위를 훑으며 맞는 부분을 잡아내는 강조, 테스트가 통과 · 실패 표시                                    |
| python       | python-fallback     | 요청 → 실패 → `except` 로 폴백 값, 코드 줄 강조와 흐름 그림을 나란히                                            |
| python       | python-rate-limit   | 토큰 버킷: 일정하게 토큰이 차고 요청이 토큰을 하나씩 가져감, 다 떨어지면 요청이 거절                            |
| security     | security-login      | 2개: 비밀번호 대입 (요청이 쏟아짐 → 잠금), SQL 인젝션 (입력이 쿼리 문장으로 끼어드는 모습 vs 바인딩)            |
| security     | security-pii        | 원본 표 → 마스킹 뷰를 지나며 이름 · 번호가 `***` 로 바뀜, 누가 어느 쪽을 보는지                                 |
| dataplatform | redis-cache         | 요청 → 캐시 있음 (빠름) / 없음 → DB → 캐시에 저장, TTL 시계가 줄어 만료. 응답 시간 막대 비교                    |
| dataplatform | mongo-index         | 2개: COLLSCAN vs IXSCAN, `explain` 의 `docsExamined` 막대 비교                                                  |
| dataplatform | redis-zset          | 점수 순으로 정렬된 줄에 새 점수가 끼어들며 순위가 바뀜                                                          |
| dataplatform | mongo-migration     | 문서 모양이 v1 → v2 로 하나씩 바뀌고, 읽는 코드가 두 모양을 다 받는 기간                                        |
| dataplatform | redis-lock          | 두 서버가 같은 쿠폰을 동시에 발급 (중복) vs `SET NX` 락으로 한쪽만 통과                                         |
| dataplatform | data-quality        | 데이터가 검사 관문 (null · 중복 · 범위) 을 지나며 걸리는 행이 빠짐                                              |
| dataplatform | batch-skew          | 작업자 4명 중 한 명에게 키 하나가 몰려 막대가 길어짐 → 소금 치기로 고르게 나뉨                                  |
| dataplatform | backfill            | 같은 날짜를 두 번 돌리면 두 배가 됨 (멱등 아님) vs 지우고 다시 쓰기로 같은 결과                                 |
| dataplatform | exactly-once        | 메시지가 다시 배달될 때 멱등 키로 두 번째를 버림                                                                |
| dataplatform | redis-memory        | 메모리 막대가 `maxmemory` 에 닿으면 정책 (allkeys-lru 등) 에 따라 어떤 키가 빠지는지                            |
| dataplatform | kafka-retention     | 파티션 로그 세그먼트가 쌓이고 보존 기간이 지나면 오래된 칸부터 지워짐, 디스크 막대                              |
| dataplatform | streaming-design    | 스트리밍 (점이 계속 흐름) vs 배치 (모였다가 한 번에), 지연 시간 막대 비교                                       |
| bigdata      | columnar-storage    | 같은 표를 행 저장 · 열 저장으로 읽을 때 읽는 칸 수 비교 (한 열만 필요할 때 열 저장이 빠름)                      |
| bigdata      | partitioning        | 날짜 폴더로 나뉜 파일에서 필요한 폴더만 읽음 (파티션 가지치기), 작은 파일이 너무 많을 때의 느림                 |
| bigdata      | shuffle             | 작업자 사이로 데이터가 키별로 옮겨 다니는 셔플 화살표, 네트워크가 느려지는 곳                                   |
| bigdata      | orchestration       | DAG 상자들이 순서대로 켜지고, 하나가 실패하면 재시도 후 아래로 이어짐                                           |
| bigdata      | consumer-rebalance  | 컨슈머가 들어오고 나갈 때 파티션이 다시 나뉘는 모습, 리밸런스 동안 멈춤                                         |
| bigdata      | lakehouse           | 파일 위에 메타데이터 층이 생겨 표처럼 읽고, 스냅샷으로 시간 여행                                                |
| events       | event-outbox        | DB 쓰기와 메시지 보내기를 따로 하면 하나만 성공하는 경우 vs outbox 표 → 릴레이가 보냄                           |
| events       | event-consumer-lag  | 생산 속도 막대 > 소비 속도 막대일 때 lag 가 쌓이는 그래프, 컨슈머를 늘리면 줄어듦                               |
| ai           | agent-graph         | LangGraph 노드 (생각 → 도구 → 확인) 를 점이 돌며, 조건 엣지로 끝나거나 다시 돎                                  |
| lead         | lead-planning       | 사람 · 시간 용량 막대에 일감 상자를 채워 넘치는 것을 보여 주고 협상으로 덜어 냄                                 |
| lead         | incident-command    | 지휘자 · 기록자 · 작업자 역할 상자, 정보가 지휘자에게 모였다 나가는 흐름                                        |
| lead         | lead-one-on-one     | 지표 신호 (커밋 수 · 리뷰 대기) 가 변하는 그래프 → 1:1 대화 칸으로 이어짐                                       |
| lead         | lead-metrics        | 배포 지표 네 가지 (배포 빈도 · 리드 타임 · 실패율 · 복구 시간) 막대가 팀 상황에 따라 움직임                     |
| lead         | lead-tech-debt      | 부채 상자들을 영향 × 비용 2축 위에 놓고 먼저 갚을 칸이 강조                                                     |
| lead         | cto-adr             | 결정 → 선택지 → 이유 → 결과 칸이 채워지는 ADR 문서 그림                                                         |
| lead         | cto-error-budget    | 한 달 에러 예산 막대가 장애마다 줄고, 바닥나면 배포 멈춤 표시                                                   |
| lead         | cto-finops          | 비용 막대를 항목별로 쪼개고, 예약 · 크기 줄이기로 줄어드는 모습                                                 |
| lead         | cto-roadmap         | 후보 상자에 RICE 점수가 붙어 순서대로 정렬되고, 아래쪽은 "다음에" 칸으로                                        |

#### 코드가 하는 일 그림 (`code` 노드)

- 코드 블록이 있는 챕터 (python-_, sql-_, redis-lock 등) 는 왼쪽에 코드, 오른쪽에 흐름 그림을 두고, 단계마다 **지금 실행되는 줄** 과 **그 줄이 움직이는 상자** 를 같이 강조해요 (`lines` + `glow`).
- 예: python-fallback — 2번 줄 `try:` 강조 + 요청 점이 서버로 → 서버 상자 흐려짐 (실패) → 4번 줄 `except` 강조 + 점이 폴백 상자로.

#### 다른 곳에서도 쓰기

- 레퍼런스 책 (`src/data/reference`) 항목에도 `anim` 을 붙일 수 있게 해요 (같은 컴포넌트). 처음에는 git 몇 개만.
- 미션 힌트 (`StepHint.vue`) 에서 "그림으로 보기" 링크로 그 챕터 그림을 열어요.
- 도감은 건드리지 않아요.

#### PR 나누기

| PR    | 내용                                                                                          | 먼저 필요 |
| ----- | --------------------------------------------------------------------------------------------- | --------- |
| 8-13a | `anim` 블록, `DiagramPlayer.vue`, 그림 형식 · 검사 테스트, terminal 책 2개 + sql-index (보기) | -         |
| 8-13b | 진짜 엔진 Git 그림 (`npm run diagrams`, 생성 JSON 비교 테스트), git · collab 책 10개          | 8-13a     |
| 8-13c | sql · linux · incident · security 책 15개                                                     | 8-13a     |
| 8-13d | python · events · ai 책 7개 (코드 노드 쓰는 것 위주)                                          | 8-13a     |
| 8-13e | dataplatform · bigdata 책 18개                                                                | 8-13a     |
| 8-13f | lead 책 9개, 레퍼런스 책 · 힌트 링크                                                          | 8-13a     |

- 테스트 (`src/tests/diagrams.test.ts`): 모든 `anim` id 가 있는지, 모든 챕터에 그림이 하나 이상인지 (표 기준, 8-13f 에서 켬), 단계의 `glow` · `move` 가 있는 노드를 가리키는지, `say` 가 비지 않았는지 (80자 이내), 색은 `Tone` 만.
- 영상: 8-13a 와 8-13b 는 위키에서 그림을 재생하는 영상 (`tools/video/diagram.mjs`).
- 8-13 은 다른 8단계 PR 과 파일이 겹치지 않아요 (`textbook.ts` · `WikiPane.vue` · 새 폴더). 다만 8-13c~f 는 모두 `textbook.ts` 에 `anim` 블록을 넣으니 **한 번에 하나씩** 머지해요.

---

## 7. 숫자 (`src/config/balance.ts` 에 넣을 첫 값)

| 키                             | 값                                                        | 이유                                      |
| ------------------------------ | --------------------------------------------------------- | ----------------------------------------- |
| `lunch`                        | 국밥 9,000 · 돈까스 11,000 · 샐러드 12,000 · 편의점 5,000 | 하루 지출이 체감되게                      |
| `desk` 가격                    | 5만 ~ 300만, 합계 약 1,500만                              | 미들 ~ 시니어에 다 살 정도                |
| `pc` 가격                      | 바탕화면 5만 ~ 50만, 스티커 2만 ~ 10만, 옷 20만 ~ 200만   | 작은 돈 쓸 곳                             |
| `house`                        | 7장 표                                                    | 큰 돈 (돌려받음)                          |
| `stocks.fee` · `tax`           | 0.00015 · 0.002                                           |                                           |
| `bond.casualPerDay`            | 1                                                         | 카페 · 점심 · 탕비실 · 수다 합계 (1-1 장) |
| `bond.newsRight` · `newsWrong` | 3 · 1                                                     | 기술 소식 문제 (8-12)                     |
| `heir.cost`                    | 50,000,000                                                | CTO 뒤 목표                               |
| `coupons`                      | `[[10, 5], [20, 10], [30, 15], [42, 20]]`                 | 업적 수, %                                |

가격을 정하면 `src/tests/economy.test.ts` (이미 있음, 거기에 더해요) 에서 "직급별 받는 돈 합계 대비 살 수 있는 비율" 을 확인해요. CTO 엔딩까지 다 사고도 2세 값이 남지 않게 (선택하게) 맞춰요.

---

## 8. 하지 말 것

- 컷신이 업무 중 PC 화면을 끊지 않아요. 큐에 넣고 `quietMoment()` 를 기다려요.
- 보상으로 게임을 쉽게 만들지 않아요 (힌트 주 1회, 수치 +3 수준).
- 공부 없이 오르는 호감도를 늘리지 않아요 (1-1 장). 축하 컷신에 수업을 끼워 넣지 않아요.
- 이모지, 하늘색 · 검정 · 회색 밖의 강조색을 쓰지 않아요. 그림 프롬프트도 같은 색 규칙이에요.
- 실제 회사 · 실제 주식 이름을 쓰지 않아요.
- 운영 D1 에 테스트 기록을 쓰지 않아요 (쓸 일이 생기면 사용자에게 먼저 물어요).
- 사용자에게 API 키를 채팅에 붙여 달라고 하지 않아요 (그림 API 도).

---

## 9. PR 순서와 상태

동시에 해도 되는 것은 "같이 가능" 칸에 적었어요 (고치는 파일이 겹치지 않음).

| 순서 | PR                               | 먼저 필요        | 같이 가능            | 주로 고치는 파일                                                        | 상태      |
| ---- | -------------------------------- | ---------------- | -------------------- | ----------------------------------------------------------------------- | --------- |
| 1    | 7-1 층 배치 + `whereIs`          | -                | 8-0                  | `OfficeScene.vue` → `OfficeFloor.vue`, `data/officeLife.ts`             | 완료 #120 |
| 2    | 7-2 걷기 + 말 걸기               | 7-1              | 8-0, 8-1             | `OfficeFloor.vue`, `game/officeLife.ts`                                 | 완료 #121 |
| 3    | **8-0 기반 (장소 · 큐 · 앨범)**  | -                | 7-1, 7-2             | `scene.ts`, `ScenePlace.vue`, `discipline.ts`, `gallery.ts`             | 완료 #116 |
| 4    | 8-1 인연 틀 + 5명                | 8-0              | 7-2                  | `bond.ts`, `store.ts` (`adjustAffinity`), `data/cutscenes/bond.ts`      | 완료 #118 |
| 5    | 8-2 인연 8명                     | 8-1              | 8-5, 8-6             | `data/cutscenes/bond.ts`                                                | 완료 #119 |
| 6    | 8-3 점심 · 카페 · 탕비실 (+ 7-3) | 7-2, 8-0         | 8-5, 8-6             | `game/breaks.ts`, `data/cutscenes/daily.ts`, `OfficeScene.vue`          | 완료 #122 |
| 6-2  | 7-3 주간회의 · 있는 사람만 도움  | 8-3              | 8-5, 8-6             | `game/meeting.ts`, `game/colleagues.ts`, `game/bond.ts`                 | 완료 #123 |
| 7    | 8-4 이벤트 컷신                  | 8-0              | 8-5, 8-6             | `promotion.ts`, `contest.ts`, `capstone.ts`, `data/cutscenes/events.ts` | 완료 #124 |
| 8    | 8-5 책상 꾸미기                  | 8-0              | 8-2, 8-3, 8-4, 8-6   | `data/deskItems.ts`, `DeskDecor.vue`, `data/shop.ts`                    | 완료 #125 |
| 9    | 8-6 PC · 캐릭터 꾸미기           | -                | 8-2 ~ 8-5            | `DesktopScreen.vue`, `data/pcItems.ts`, `looks.ts`, `HeadParts.vue`     | 완료 #126 |
| 10   | 8-7 이사                         | 8-0              | 8-8, 8-9             | `data/homes.ts`, `HomeScene.vue`, `wallet.ts`                           | 완료 #127 |
| 11   | 8-8 업적 상 (칭호 · 쿠폰)        | 8-5 (물건)       | 8-7, 8-9             | `data/titles.ts`, `game/shop.ts`, `ShopApp.vue`                         | 대기      |
| 12   | 8-9 주식                         | -                | 8-7, 8-8             | `data/stocks.ts`, `game/stocks.ts`, `StockApp.vue`                      | 대기      |
| 13   | 7-4 자회사 층 · 자리 이동        | 7-2              | 8-9                  | `OfficeFloor.vue`                                                       | 대기      |
| 14   | 8-10 2세                         | 8-7, 8-8         | -                    | `game/heir.ts`, `store.ts`, `ending.ts`                                 | 대기      |
| 0    | 8-12 기술 소식 문제              | -                | 모두                 | `news.ts` (game · data · cloud), `MessengerApp.vue`, `data/newsQuiz.ts` | 대기      |
| 0    | 8-13a~f 위키 움직이는 그림       | -                | 모두 (서로는 하나씩) | `textbook.ts`, `WikiPane.vue`, `components/diagram/`, `data/diagrams/`  | 대기      |
| 15   | 8-11 회사 인수                   | 사용자 주소, 8-9 | -                    | `data/companies.ts`, `StockApp.vue` (투자 탭)                           | 주소 대기 |

`data/shop.ts` 의 분류를 고치는 PR (8-5, 8-6, 8-8) 은 `ShopCategory` 줄에서 충돌하기 쉬워요. 먼저 머지된 쪽에 맞춰 다시 올리면 돼요 (rebase).
