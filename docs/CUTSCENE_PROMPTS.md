# 컷신 그림 프롬프트

컷신 · 장소 배경 · 바탕화면 그림을 만드는 문서예요. **그림 도구 (`tools/art/`) 가 이 문서를 그대로 읽어요.** 표의 줄을 고치면 도구에도 바로 반영돼요.
코드는 그림이 없어도 돌아가요 ([STAGE8_PLAN.md](STAGE8_PLAN.md) 4장). 그림이 생기는 대로 하나씩 넣으면 돼요.

## 0. 정해진 것 (2026-12-07, 사용자와 시험 그림을 보며 정함)

| 주제        | 결정                                                                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 화풍        | **가챠 일러스트풍 애니** (큰 눈 · 여러 겹 하이라이트 · 빛 번짐). 평소 게임 화면 (사무실 · PC · 집) 은 지금 SVG 그대로, 컷신만 그림이에요.                   |
| 세 층       | 일상 컷신 = 배경 + 인물 · 특별 CG = 인연 100 · 어려운 업적 보상 한 장 그림 · 단체 CG = 대회 우승 · 회식처럼 여럿이 모인 그림.                               |
| 시점        | **1인칭.** 플레이어는 얼굴을 고르는 사람이라 그리지 않아요. 꼭 필요하면 손이나 뒷모습만.                                                                    |
| 수위        | **설렘까지.** 모두 성인이고 옷은 다 입어요. 매력은 구도 · 시선 · 조명 · 볼 홍조 · 풀린 넥타이 같은 분위기로 내요.                                           |
| 남녀        | 본사 13명 = 여 6 (한결 · 유나 · 하늘 · 지윤 · 보라 · 은비), 남 7. 특별 CG 도 남녀를 같은 비율로 만들어요. **한결 (천사 상사) 은 여자예요.**                 |
| 안경        | 사용자가 안경을 싫어해서 **CTO 백도윤만** 안경을 써요. 게임 안 얼굴 (`src/data/looks.ts`) 도 같이 맞췄어요.                                                 |
| 색          | 하늘색 · 남색 · 흰색 · 검정 · 회색이 주인공. 빨강 · 초록 · 노랑 · 보라 강조는 쓰지 않아요.                                                                  |
| 모델 · 크기 | Gemini `gemini-3-pro-image` (Pro), 2K 로 뽑아 webp 로 줄여 넣어요. 싸게 많이 뽑아 볼 때는 `--model flash` (`gemini-3.1-flash-image`).                       |
| 참고 그림   | 2장의 캐릭터 시트 (`tools/art/refs/<id>.webp`) 를 장면에 나오는 사람마다 같이 보내서 얼굴 · 머리 · 옷을 맞춰요. 다른 회사 게임 그림은 참고로 보내지 않아요. |

## 1. 그림 도구 쓰는 법

키는 **채팅에 붙이지 않아요.** 클라우드 세션은 환경의 Network secrets (`generativelanguage.googleapis.com`, 헤더 `x-goog-api-key`) 에 넣어 두었어요. 내 컴퓨터에서는 환경 변수 `GEMINI_API_KEY` 를 넣어요. 무료 등급은 이미지 모델 한도가 0 이라 결제를 연결해야 해요.

CLI (`node tools/art/art.mjs …`):

| 명령                        | 하는 일                                                                       |
| --------------------------- | ----------------------------------------------------------------------------- |
| `list`                      | 이 문서의 그림 목록과 넣었는지 (`[넣음]`)                                     |
| `show bond-angel-100`       | 보낼 프롬프트 전문과 같이 보낼 참고 그림                                      |
| `gen bond-angel-100 --n 3`  | 후보 3장을 `tools/art/out/<id>/` 에 저장 (`--model flash`, `--size 1K/2K/4K`) |
| `pick bond-angel-100 2`     | 후보 2번을 webp 로 바꿔 게임 자리에 넣어요 (아래 "넣는 곳")                   |
| `candidates bond-angel-100` | 뽑아 둔 후보 목록                                                             |

GUI: `node tools/art/server.mjs` → `http://localhost:5180/`. 왼쪽에서 그림을 고르고 "후보 뽑기", 마음에 드는 후보에서 "이걸로 정하기". 화면마다 같은 일을 하는 CLI 명령을 보여 줘요. GUI 와 CLI 는 같은 엔진 (`tools/art/engine.mjs`) 을 써요.

넣는 곳 (`pick` 이 알아서 해요):

| 종류              | 파일                              | 크기                 |
| ----------------- | --------------------------------- | -------------------- |
| 장면 · 장소 배경  | `src/assets/scenes/<id>.webp`     | 1600×900, 250KB 아래 |
| 바탕화면 (`wp-`)  | `src/assets/wallpapers/<id>.webp` | 1920×1080            |
| 캐릭터 시트 (2장) | `tools/art/refs/<id>.webp`        | 768×1024             |

넣은 그림은 7장 진행 표에 적어요.

## 2. 스타일 블록

도구가 그림 종류에 맞게 아래 블록을 앞에 붙여요. `[이름]` 은 도구가 찾는 표시라 지우지 않아요.

```text
[STYLE] Top-tier anime gacha game illustration quality, extremely beautiful and handsome faces, large luminous eyes with
layered highlights and detailed irises, flawless glowing skin, silky hair with strong shine and flyaway strands, soft rim
lighting, gentle bloom and bokeh, ultra detailed, masterpiece. All characters are clearly adults (20s to 50s) with adult
faces and body proportions, fully clothed. Color mood dominated by sky blue, navy and white with near-black and greys;
natural skin and hair colors; no strong red, green, yellow, orange or purple accents. No glasses or eyewear unless the
character description says so. No text, no letters, no numbers, no logos, no watermark, no speech bubbles, no UI.
```

```text
[PLAYER] First-person visual novel view: "the player" is the viewer and is not shown. If the scene needs the player, show
only their hands or a figure seen from behind (short dark hair, grey hoodie or office shirt, sky-blue ID lanyard).
Wide 16:9 composition.
```

```text
[SPECIAL] Special reward event CG: the main character is close to the viewer, attractive and charming, with a rare
intimate expression (soft smile, faint blush, direct eye contact), cinematic lighting, sparkles of light. Tasteful and
fully clothed, the charm comes from mood, pose and lighting.
```

```text
[PLACE] Visual novel background art with no people, wide 16:9, detailed but calm, soft light, empty space in the middle
where a character sprite can stand.
```

```text
[WALLPAPER] Desktop wallpaper with no people, 16:9, calm, lots of empty space in the center for icons.
```

```text
[SPRITE] Visual novel character sprite: one person only, standing, knee-up, facing the viewer at a slight angle, centered
with a little space above the head, arms relaxed. The background is one flat solid pure magenta color (#FF00FF) with no
shadow, gradient, floor or glow, so it can be cut out. No magenta or pink anywhere on the person. No text.
```

```text
[SHEET] Character reference sheet: one person only, knee-up front view standing, relaxed natural pose, plain very light
sky-blue (#E4F2FB) background with a soft glow, no props except those described.
```

## 3. 캐릭터 (참고 그림)

`찾는 말` 이 장면 프롬프트에 들어 있으면 그 사람의 참고 그림과 설명을 같이 보내요. 그래서 장면 프롬프트에서는 이 말을 그대로 써요 (`Team lead Han`, `Director Ma`, `CTO Baek` 처럼).
참고 그림을 다시 만들려면 `gen han` 처럼 id 를 주면 돼요 (`[SHEET]` 로 뽑아요).

| id      | 이름   | 찾는 말       | 모습                                                                                                                                                                                                                                                                                                            |
| ------- | ------ | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| baek    | 백도윤 | CTO Baek      | Distinguished handsome Korean man in his 50s with charisma, neatly styled silver-grey hair, thin rimless glasses, slate-grey turtleneck under a charcoal blazer, calm wise smile.                                                                                                                               |
| ma      | 마도진 | Director Ma   | Strict handsome Korean man in his 40s, black hair slicked back with one loose strand, sharp eyebrows and sharp eyes, black suit, white shirt, black tie, stern but attractive.                                                                                                                                  |
| han     | 한결   | Team lead Han | Warm kind beautiful Korean woman in her late 30s who looks youthful, soft brown long hair tied low at the nape, light sky-blue cardigan over a white blouse, gentle smile.                                                                                                                                      |
| park    | 박지훈 | Park          | Friendly handsome Korean man around 30, curly dark-brown hair, white shirt with rolled sleeves, navy slacks, big confident grin.                                                                                                                                                                                |
| seojun  | 이서준 | Seojun        | Bright handsome Korean man in his mid 20s, intern, short light-brown hair, white hoodie, company ID lanyard, excited smile.                                                                                                                                                                                     |
| yuna    | 최유나 | Yuna          | Composed precise beautiful Korean woman around 30, glossy black bob cut, no glasses, pale sky-blue knit sweater, navy slacks, calm faint smile.                                                                                                                                                                 |
| sungho  | 윤성호 | Sungho        | Handsome gentle Korean man in his early 40s, neat short black hair with soft side-parted bangs, no glasses, sky-blue shirt under a navy knit vest, navy thermos, warm shy smile.                                                                                                                                |
| haneul  | 김하늘 | Haneul        | Cheerful beautiful Korean woman in her late 20s, light-brown high ponytail, sky-blue t-shirt under an open white shirt, bright energetic smile.                                                                                                                                                                 |
| jaehyun | 문재현 | Jaehyun       | Calm handsome Korean man in his late 30s, soft slightly messy dark-brown hair, no glasses, gentle sleepy eyes, deep sky-blue button shirt, coffee mug, easygoing smile.                                                                                                                                         |
| jiyoon  | 서지윤 | Jiyoon        | Quick witty beautiful Korean woman around 30, black ponytail, black hoodie, headphones around her neck, playful smirk.                                                                                                                                                                                          |
| taesik  | 오태식 | Taesik        | Quiet rugged handsome Korean man in his 40s, short cropped black hair under a navy cap, lightly tanned skin, grey t-shirt, dark work pants, slight nod.                                                                                                                                                         |
| bora    | 강보라 | Bora          | Sharp cool beautiful Korean woman in her 30s, long straight black hair, black jacket over a white top, holding a phone, confident cool look.                                                                                                                                                                    |
| eunbi   | 나은비 | Eunbi         | Polite elegant beautiful Korean woman in her early 30s, long wavy brown hair, white blazer, navy skirt, holding a tablet, polite smile.                                                                                                                                                                         |
| jung    | 정혜원 | CEO Jung      | Confident elegant beautiful Korean woman in her late 40s who looks youthful, the company founder, soft pastel pink hair in an elegant low chignon updo with long side-swept bangs and a few loose face-framing strands, black tailored blazer over a white blouse, small pearl earrings, bright decisive smile. |

**블랙기업 (다티부스 솔루션즈) 사람들** (`src/data/blackCast.ts`). 회식 장면에 나오는 4명만 먼저 정했어요. 본사보다 색을 뺀 회색 옷이고, 안경은 여기서도 안 써요. 마도진은 본사 시트 (`ma`) 를 그대로 써요. 나머지 8명은 그 사람이 나오는 장면을 만들 때 더해요.

| id   | 이름   | 찾는 말    | 모습                                                                                                                                                                                                                               |
| ---- | ------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| gu   | 구태호 | Manager Gu | Tired cynical good-looking Korean man in his mid 40s, very short black buzz-cut hair, no glasses, heavy eyelids, light stubble, slate-grey knit vest over a wrinkled white shirt, loosened navy tie, a weary half-sigh expression. |
| ha   | 하민재 | Minjae     | Gentle exhausted handsome Korean man in his mid 20s, curly dark-brown hair, no glasses, faint shadows under kind eyes, slate-grey hoodie, grey headphones around his neck, small apologetic smile.                                 |
| yeom | 염동석 | Dongseok   | Shifty smooth-talking Korean man in his late 30s, short dark-brown hair, no glasses, tanned skin, slate-grey button shirt with the top button open, evasive sideways look and a thin smile.                                        |
| seo  | 서예린 | Yerin      | Sharp cold beautiful Korean woman around 30, chin-length black bob with one side tucked behind the ear, no glasses, black turtleneck, small silver earrings, phone in hand, unimpressed look.                                      |

---

## 4. 장소 배경 (사람 없이)

일상 컷신의 배경이에요. 인물은 그 위에 올려요.

| id                   | 프롬프트                                                                                                                                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| place-desk           | An open-plan developer office, the viewer's own desk with two monitors and a keyboard in front, colleagues' desks behind, daylight.                                                                                                    |
| place-meetingRoom    | Empty small meeting room, long white table, six grey chairs, whiteboard with blank sky-blue sticky notes, glass wall.                                                                                                                  |
| place-pantry         | Office pantry, coffee machine, water purifier, small round table, snack shelf with plain boxes, window with daylight.                                                                                                                  |
| place-rooftop        | Office building rooftop at dusk, railing, a bench, city skyline, wide pale sky with soft clouds.                                                                                                                                       |
| place-street         | Evening street outside the office, crosswalk, street lamps, bus stop, office tower behind, soft blue night.                                                                                                                            |
| place-restaurant     | Korean barbecue restaurant interior, round metal tables with grills, cozy, drawn in sky blue, navy and grey tones.                                                                                                                     |
| place-cafe           | Small cafe on the ground floor of an office building, counter with an espresso machine and a plain menu board, a few small tables, big window to the street, daylight.                                                                 |
| place-restaurant-day | Small Korean lunch restaurant interior at noon, square wooden tables with metal chopstick boxes and small side dishes, steaming stone bowls on the counter, a big window with bright daylight, drawn in sky blue, navy and grey tones. |
| place-street-day     | Daytime street outside the office at noon, crosswalk, a small convenience store with plain signs, bus stop, office tower behind, clear pale blue sky.                                                                                  |

### 4-1. 서 있는 그림 (그림 배경 위 인물)

그림 배경 장소에서는 사람이 SVG 대신 이 그림으로 서요 (8-0, `SceneStage.vue`). 표정은 게임의 `Mood` 와 같아요 (`neutral` · `smile` · `angry` · `sigh` · `surprised`). 없는 표정은 `neutral` 그림을 써요. 지금은 보통 · 웃음 2가지 (2026-12-07 사용자 결정).

자홍색 (#FF00FF) 단색 배경으로 뽑고, `pick` 이 배경을 지워 투명한 webp 로 `src/assets/sprites/<사람 id>-<표정>.webp` 에 넣어요. 사람 id 는 게임의 id 예요 (`cto` = 백도윤, `devil` = 마도진, `angel` = 한결).

| id                     | 프롬프트                                                                 |
| ---------------------- | ------------------------------------------------------------------------ |
| sprite-cto-neutral     | CTO Baek, their usual calm expression, looking at the viewer.            |
| sprite-cto-smile       | CTO Baek, a warm happy smile toward the viewer, eyes softly curved.      |
| sprite-devil-neutral   | Director Ma, their usual calm expression, looking at the viewer.         |
| sprite-devil-smile     | Director Ma, a warm happy smile toward the viewer, eyes softly curved.   |
| sprite-angel-neutral   | Team lead Han, their usual calm expression, looking at the viewer.       |
| sprite-angel-smile     | Team lead Han, a warm happy smile toward the viewer, eyes softly curved. |
| sprite-park-neutral    | Park, their usual calm expression, looking at the viewer.                |
| sprite-park-smile      | Park, a warm happy smile toward the viewer, eyes softly curved.          |
| sprite-seojun-neutral  | Seojun, their usual calm expression, looking at the viewer.              |
| sprite-seojun-smile    | Seojun, a warm happy smile toward the viewer, eyes softly curved.        |
| sprite-yuna-neutral    | Yuna, their usual calm expression, looking at the viewer.                |
| sprite-yuna-smile      | Yuna, a warm happy smile toward the viewer, eyes softly curved.          |
| sprite-sungho-neutral  | Sungho, their usual calm expression, looking at the viewer.              |
| sprite-sungho-smile    | Sungho, a warm happy smile toward the viewer, eyes softly curved.        |
| sprite-haneul-neutral  | Haneul, their usual calm expression, looking at the viewer.              |
| sprite-haneul-smile    | Haneul, a warm happy smile toward the viewer, eyes softly curved.        |
| sprite-jaehyun-neutral | Jaehyun, their usual calm expression, looking at the viewer.             |
| sprite-jaehyun-smile   | Jaehyun, a warm happy smile toward the viewer, eyes softly curved.       |
| sprite-jiyoon-neutral  | Jiyoon, their usual calm expression, looking at the viewer.              |
| sprite-jiyoon-smile    | Jiyoon, a warm happy smile toward the viewer, eyes softly curved.        |
| sprite-taesik-neutral  | Taesik, their usual calm expression, looking at the viewer.              |
| sprite-taesik-smile    | Taesik, a warm happy smile toward the viewer, eyes softly curved.        |
| sprite-bora-neutral    | Bora, their usual calm expression, looking at the viewer.                |
| sprite-bora-smile      | Bora, a warm happy smile toward the viewer, eyes softly curved.          |
| sprite-eunbi-neutral   | Eunbi, their usual calm expression, looking at the viewer.               |
| sprite-eunbi-smile     | Eunbi, a warm happy smile toward the viewer, eyes softly curved.         |

---

## 5. 장면 프롬프트

각 줄은 `[STYLE]` + `[PLAYER]` + 나오는 사람의 설명 · 참고 그림 + 이 프롬프트로 보내요. 인연 100 과 특별 CG 는 `[SPECIAL]` 도 붙어요.

### 5-1. 인연 100 (13장, 특별 CG)

| id               | 사람   | 선물 (책상 물건 · 칭호)                   | 프롬프트                                                                                                                                                                                                   |
| ---------------- | ------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bond-angel-100   | 한결   | 첫 코드 리뷰 노트 · "한결의 사람"         | On the office rooftop bench at sunset, Team lead Han sits beside the viewer, turned toward them, holding out an old worn notebook with both hands, a quiet proud smile.                                    |
| bond-devil-100   | 마도진 | 만년필 · "실장이 인정한"                  | Evening in his office with a big window over the city, Director Ma, jacket off and tie loosened, leans on the desk toward the viewer, for the first time a small approving smile, a fountain pen held out. |
| bond-cto-100     | 백도윤 | 낡은 노트북 스티커 · "CTO 의 자전거 친구" | Morning riverside bicycle path, CTO Baek walking his bicycle beside the viewer, turning back with a warm smile and pointing ahead at the rising sun.                                                       |
| bond-park-100    | 박지훈 | 제육 맛집 쿠폰 액자 · "점심 메이트"       | Across a small restaurant table with two bowls of spicy pork rice, Park leans in laughing mid-joke, chopsticks in hand, looking straight at the viewer.                                                    |
| bond-seojun-100  | 이서준 | 동기 사진 액자 · "인턴 동기"              | Night on the office rooftop, Seojun sits on the floor next to the viewer with a cup of ramen, city lights behind, turning with a bright shy grin.                                                          |
| bond-yuna-100    | 최유나 | 손글씨 Git 치트시트 · "깔끔한 커밋"       | Late night in the empty office lit by monitors and city lights, Yuna sits on the edge of a desk leaning toward the viewer, tucking hair behind her ear, a rare soft smile and faint blush.                 |
| bond-sungho-100  | 윤성호 | 보리차 보온병 · "백업 지킴이"             | A quiet server room corridor in blue light, Sungho pours barley tea from his thermos into the viewer's cup, looking up with a relieved gentle smile.                                                       |
| bond-haneul-100  | 김하늘 | 편의점 신상 스티커 · "새벽 러닝 크루"     | Dawn by the Han river, Haneul in running clothes jogs just ahead and turns back to wave at the viewer, ponytail swinging, glowing morning light.                                                           |
| bond-jaehyun-100 | 문재현 | 작은 몬스테라 · "캐시는 냉장고"           | At his desk by a big monstera plant, Jaehyun hands a small potted monstera to the viewer, sleeves rolled up, calm warm smile and gentle eyes.                                                              |
| bond-jiyoon-100  | 서지윤 | 손글씨 Kafka 치트시트 액자 · "멱등하게"   | In a football stadium stand at night, Jiyoon in a sky-blue and black scarf cheers next to the viewer, turning to them with a playful wink.                                                                 |
| bond-taesik-100  | 오태식 | 낚시찌 모형 · "말없이 통하는"             | A quiet pier at dawn, Taesik sits fishing beside the viewer, cap pushed back, glancing over with a rare small smile, one small fish in a bucket.                                                           |
| bond-bora-100    | 강보라 | 보안 키 모형 · "의심 많은 동료"           | A dim security office glowing with many monitors, Bora leans close and presses a small security key into the viewer's hand, a rare smile.                                                                  |
| bond-eunbi-100   | 나은비 | 사원 기념 배지 · "인사팀 단골"            | At the HR desk in soft afternoon light, Eunbi holds out a small framed badge to the viewer with both hands, a warm bright smile.                                                                           |

### 5-2. 특별 CG (어려운 업적 보상, 4장)

남녀 2장씩. 어떤 업적에 붙일지는 8-8 (업적 상) 에서 정해요.

| id                   | 프롬프트                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| special-ma-office    | Night in a sleek executive office, Director Ma with sleeves rolled up and tie loosened leans both hands on the desk close to the viewer, a slight confident smile. |
| special-bora-rain    | A rainy evening under one umbrella outside the office, Bora holds the umbrella over the viewer, rain drops glowing in street lights, a teasing smile.              |
| special-jaehyun-cafe | A cozy cafe window seat on a rainy afternoon, Jaehyun rests his chin on his hand across the table, looking at the viewer with a soft sleepy smile.                 |
| special-eunbi-party  | The company year-end party, Eunbi in an elegant navy dress on a balcony with city lights, turning to the viewer with a gentle smile, holding a glass.              |

### 5-3. 진급 (5장)

| id           | 프롬프트                                                                                                                                                    |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| promo-junior | In a hallway, Team lead Han hands a new sky-blue employee badge to the viewer with a proud smile, Seojun clapping in the background.                        |
| promo-mid    | At the viewer's desk, a nervous new intern looks at the monitor while the viewer's hand points at simple code lines, Park giving a thumbs up behind.        |
| promo-senior | The meeting room during a design review, a whiteboard with boxes and arrows, Yuna and Park listening and nodding toward the viewer.                         |
| promo-lead   | The whole team in an open office applauding toward the viewer, Team lead Han smiling in front, Director Ma at the side with arms crossed and a faint smile. |
| promo-cto    | An empty CTO office with a big window over the city at dusk, CTO Baek's old laptop left on the desk with a small note, seen from the doorway.               |

### 5-4. 회사 일 (7장, 단체 CG 포함)

| id             | 언제                | 프롬프트                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| contest-win    | 사내 대회 1등       | Group celebration on a stage with soft blue spotlights and white and sky-blue confetti, Team lead Han holds a silver trophy in the middle, Park grinning with a thumbs up, Seojun jumping with joy, Jiyoon making a peace sign, Haneul clapping and laughing, all facing the viewer.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| capstone-win   | 캡스톤 입상         | A presentation stage with a big blank screen, a judges' table where CTO Baek and Director Ma nod and applaud toward the viewer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| dinner-team    | 팀 회식             | Korean barbecue night, Team lead Han, Park, Seojun and Yuna around one table raising glasses toward the viewer for a toast, Park laughing loudest.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| dinner-all     | 개발본부 전체 회식  | A big restaurant hall with long tables and many colleagues, Director Ma standing for a toast, Haneul and Jiyoon cheering near the viewer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| dinner-black   | 블랙기업 회식 (2차) | Late at night in the narrow hallway of a basement karaoke place, closed doors with small round windows on both sides and cold sky-blue neon tubes on dark navy walls. Director Ma in front has already opened a door and looks back over his shoulder at the viewer, beckoning with one hand, stern and expecting no refusal. Behind him Manager Gu rubs the back of his neck with a sigh, Minjae leans on the wall half asleep holding his bag, and Yerin looks down at her glowing phone, and far at the back Dongseok quietly tiptoes away toward the exit stairs. Gloomy, tired mood, grey and navy tones, slightly funny. The viewer's own hand holds a phone at the bottom edge, its screen dark. |
| vacation-hotel | 호캉스              | A hotel room at night, a big window with a city night view, the viewer's phone lying face-down on the white bed, calm and relaxed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| vacation-jeju  | 제주 여행           | A basalt beach in Jeju with the sea and a volcano silhouette, the player seen from behind with wind in their hair.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

**나중에 할 것 (2026-12-07, 사용자 결정):**

- `dinner-black` (2026-12-22, 넣음): 블랙기업 사람 4명 (구태호 · 하민재 · 염동석 · 서예린) 의 시트를 먼저 정하고, 장소는 사무실이 아니라 지하 노래방 복도로 했어요. 블랙기업 사무실 배경은 아직 없어요.
- 대회는 여러 번 열 거라서 대회 그림도 여러 장이 필요해요. 지금 `contest-win` 한 장만 넣었어요. 나중에 구도와 배경이 다른 대회 그림 (`contest-win-2` 처럼) 을 더 만들어요. 같은 무대 구도를 되풀이하지 않아요.

### 5-5. 집 · 이사 (4장)

| id             | 프롬프트                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| move-officetel | A small new officetel among cardboard boxes, the viewer's hands opening the first box, a desk by the window.                                                       |
| move-tworoom   | A new two-room apartment, a separate small work room with a PC desk, boxes half unpacked, afternoon light.                                                         |
| move-apartment | A housewarming party in a bright apartment living room, Park, Seojun, Haneul, Jiyoon and Yuna sitting on the floor around a low table, raising cups to the viewer. |
| heir-first-day | Morning at the office entrance, an older parent (the previous player, seen from behind) sending off a young adult child wearing a new intern badge.                |

### 5-6. 인수 (1장, 회사가 정해지면 회사마다 1장 더)

| id              | 프롬프트                                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| acquire-generic | A small loft office, a young startup founder reaching out to shake the viewer's hand, a few developers watching from desks. |

---

## 6. 바탕화면 (8장, 다티몰 판매용)

| id              | 프롬프트                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------- |
| wp-server-room  | Rows of server racks fading into soft sky-blue light, tiny status dots.                  |
| wp-rooftop      | Office rooftop at dawn, pale sky, a thin line of city.                                   |
| wp-han-river    | Han river at night, bridges as simple shapes, reflections in sky blue.                   |
| wp-rain-window  | Rain on an office window, blurred city lights in grey and blue.                          |
| wp-cat-desk     | A small black cat sleeping on a keyboard, top-down, soft shadows.                        |
| wp-blueprint    | Architecture diagram of boxes and arrows like a blueprint, sky blue lines on near-black. |
| wp-jeju         | Jeju coast with basalt rocks and the sea, minimal.                                       |
| wp-first-commit | A single glowing commit dot on a simple branch line, huge empty space.                   |

---

## 7. 진행 표

`node tools/art/art.mjs list` 가 실제로 넣은 파일을 세요. 이 표는 묶음별로 사람이 고쳐요.

| 묶음         | 장 수 | 넣은 것                                                                                          |
| ------------ | ----- | ------------------------------------------------------------------------------------------------ |
| 캐릭터 시트  | 18    | 본사 14 (2026-12-07, 사용자 고름) · 블랙기업 4 (2026-12-22)                                      |
| 장소 배경    | 7     | 7 (2026-12-07, Flash, 6장 사용자 고름 · 카페는 8-3 에서 Claude 가 고름: 색 규칙에 가장 맞는 2번) |
| 서 있는 그림 | 26    | 26 (2026-12-07, Pro, 사용자 고름)                                                                |
| 인연 100     | 13    | 13 (2026-12-07, Pro, 사용자 고름)                                                                |
| 특별 CG      | 4     | 4 (2026-12-07, Pro, 사용자 고름)                                                                 |
| 진급         | 5     | 5 (2026-12-07, Pro, 사용자 고름)                                                                 |
| 회사 일      | 7     | 7 (블랙 2차는 2026-12-22 에 넣음)                                                                |
| 집 · 이사    | 4     | 4 (2026-12-07, Pro, 사용자 고름)                                                                 |
| 인수         | 1+    | 1 (2026-12-07, Pro, 사용자 고름)                                                                 |
| 바탕화면     | 8     | 8 (2026-12-07, Flash, 사용자 고름)                                                               |
