# 컷신 그림 프롬프트 (Gemini 용)

사용자가 Gemini 에 넣어 그림을 만들고, 저장소에 넣는 데 쓰는 문서예요.
코드는 그림이 없어도 돌아가요 ([STAGE8_PLAN.md](STAGE8_PLAN.md) 4장). 그림이 생기는 대로 하나씩 넣으면 돼요.

## 0. 쓰는 법

1. **먼저 1장의 "캐릭터 시트" 를 만들어요.** 마음에 드는 시트가 나오면 그 그림을 저장해 두고, 이후 모든 장면 요청에 **그 그림을 같이 올리고** "use the attached character sheet for faces, hair and clothes" 를 붙여요. 같은 사람이 장면마다 다르게 나오는 걸 막아요.
2. 장면 프롬프트는 `[스타일]` + 장면 문장 순서로 넣어요. `[스타일]` 은 아래 블록을 그대로 복사해요.
3. 결과를 1600×900 으로 자르고 webp (품질 80, 250KB 아래) 로 저장해요.
4. 파일 이름은 표의 `파일` 칸 그대로, `src/assets/scenes/` 에 넣어요. 바탕화면은 `src/assets/wallpapers/`.
5. 넣은 그림은 4장 표의 "그림" 칸에 표시해요 (PR 하나에 여러 장 모아도 돼요).

### 스타일 블록 (모든 요청 앞에 붙여요)

```text
[STYLE] Flat 2D vector illustration for a cozy office-life video game. Clean shapes, soft thick dark outlines,
gentle flat shading, no gradients except very subtle ones in the sky. Strict limited palette: light sky blue
(#8FCDF0, #E4F2FB, #2F8FD0), near-black (#121417), greys (#5A6672, #9AA4AE, #EEF2F5), white, and natural muted
skin tones. No other accent colors (no red, green, yellow, orange, purple). No text, no letters, no logos,
no emoji, no speech bubbles, no watermark. Characters are adult Korean office workers drawn with simple friendly
faces (dot-like eyes, small mouth), slightly chibi proportions (head about 1/4 of height). Wide 16:9
composition, people in the middle third, calm empty space at the top for subtitles at the bottom.
```

---

## 1. 캐릭터 시트 (먼저 한 장)

성별 · 나이는 게임에 정해진 게 없어서 아래처럼 정했어요. 바꾸고 싶으면 문장만 고쳐요.
옷 색은 게임 안 얼굴 그림 (`src/data/looks.ts`) 과 맞췄어요.

```text
[STYLE] A character model sheet, plain white background, 13 full-body characters standing in two rows,
front view, each separated with space. Same art style for all.
1. CTO Baek: man in his 50s, short grey hair, thin glasses, slate-grey turtleneck, calm.
2. Director Ma (strict division head): man in his 40s, black hair slicked back, sharp eyebrows, black suit,
   arms crossed, stern face.
3. Team lead Han: person in their late 30s, neat short brown hair, warm smile, light sky-blue cardigan over white shirt.
4. Park (backend, chatty): man around 30, curly dark-brown hair, white shirt with rolled sleeves, grinning.
5. Seojun (intern, same year as the player): man in his mid 20s, short light-brown hair, white hoodie, excited.
6. Yuna (git and deploy, precise): woman around 30, black bob cut, glasses, pale sky-blue knit sweater, composed.
7. Sungho (senior DBA, worrier): man in his 40s, buzz cut, glasses, sky-blue shirt, holding a thermos.
8. Haneul (data engineer, morning person): woman in her late 20s, light-brown ponytail, sky-blue t-shirt, cheerful.
9. Jaehyun (Redis, slow and calm): man in his late 30s, short dark-brown hair, glasses, deep sky-blue shirt.
10. Jiyoon (Kafka, fast talker): woman around 30, black ponytail, black hoodie, headphones around neck.
11. Taesik (infra, very few words): man in his 40s, buzz cut, grey t-shirt, cap, tanned skin.
12. Bora (security, sharp): woman in her 30s, long straight black hair, black jacket, checking a phone.
13. Eunbi (HR manager, polite): woman in her early 30s, long brown hair, white blazer, holding a tablet.
```

플레이어는 얼굴을 고를 수 있어서 **그림에서는 뒷모습이나 어깨 너머** 로만 그려요: "the player seen from behind: short dark hair, grey hoodie, lanyard with a sky-blue badge".

---

## 2. 장소 배경 (사람 없이, 선택)

SVG 장소 대신 쓸 수 있는 배경이에요. 없어도 돼요. 파일 `src/assets/scenes/place-<id>.webp`.

| 파일              | 프롬프트 (스타일 블록 뒤에)                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| place-meetingRoom | Empty small meeting room, long white table, six grey chairs, whiteboard with blank sky-blue sticky notes, glass wall. |
| place-pantry      | Office pantry, coffee machine, water purifier, small round table, snack shelf with plain boxes, window with daylight. |
| place-rooftop     | Office building rooftop at dusk, railing, a bench, city skyline silhouettes in grey, wide pale sky.                   |
| place-street      | Evening street outside the office, crosswalk, street lamps, bus stop, office tower behind, soft blue night.           |
| place-restaurant  | Korean barbecue restaurant interior, round metal tables with grills, warm but drawn only in greys and sky blue.       |

---

## 3. 장면 프롬프트

각 줄: `파일` · 언제 나오나 · 프롬프트 (스타일 블록 + 캐릭터 시트를 같이 올린 뒤).

### 3-1. 인연 100 (13장)

| 파일             | 사람   | 선물 (책상 물건 · 칭호)                   | 프롬프트                                                                                                                                      |
| ---------------- | ------ | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| bond-angel-100   | 한결   | 첫 코드 리뷰 노트 · "한결의 사람"         | Team lead Han and the player sit on the rooftop bench at sunset, Han hands over an old worn notebook, both smiling quietly.                   |
| bond-devil-100   | 마도진 | 만년필 · "실장이 인정한"                  | Director Ma in his office, standing by the window, for the first time giving a small nod and a slight smile to the player, a pen on the desk. |
| bond-cto-100     | 백도윤 | 낡은 노트북 스티커 · "CTO 의 자전거 친구" | CTO Baek and the player walking bicycles along a riverside path in the morning, Baek pointing ahead.                                          |
| bond-park-100    | 박지훈 | 제육 맛집 쿠폰 액자 · "점심 메이트"       | Park and the player laughing at a small restaurant table with two bowls of spicy pork rice, Park mid-joke.                                    |
| bond-seojun-100  | 이서준 | 동기 사진 액자 · "인턴 동기"              | Seojun and the player on the office rooftop at night, sitting on the floor with two cup ramen, looking at city lights.                        |
| bond-yuna-100    | 최유나 | 손글씨 Git 치트시트 · "깔끔한 커밋"       | Yuna and the player in front of a big monitor showing a clean branch graph drawn as simple lines, Yuna giving a small thumbs up.              |
| bond-sungho-100  | 윤성호 | 보리차 보온병 · "백업 지킴이"             | Sungho pouring barley tea from a thermos into the player's cup in a quiet server room corridor, relieved expression.                          |
| bond-haneul-100  | 김하늘 | 편의점 신상 스티커 · "새벽 러닝 크루"     | Haneul and the player jogging by the Han river at dawn, both in running clothes, Haneul waving energetically.                                 |
| bond-jaehyun-100 | 문재현 | 작은 몬스테라 · "캐시는 냉장고"           | Jaehyun handing a small potted monstera to the player at his desk, calm smile, a big monstera behind him.                                     |
| bond-jiyoon-100  | 서지윤 | 손글씨 Kafka 치트시트 액자 · "멱등하게"   | Jiyoon and the player at a football stadium stand, cheering, scarves in sky blue and black.                                                   |
| bond-taesik-100  | 오태식 | 낚시찌 모형 · "말없이 통하는"             | Taesik and the player fishing side by side on a quiet pier at dawn, saying nothing, one small fish in a bucket.                               |
| bond-bora-100    | 강보라 | 보안 키 모형 · "의심 많은 동료"           | Bora handing the player a small security key in a dim security office with many monitors, a rare smile.                                       |
| bond-eunbi-100   | 나은비 | 사원 기념 배지 · "인사팀 단골"            | Eunbi presenting a small framed badge to the player at the HR desk, a calendar with marked dates on the wall.                                 |

### 3-2. 진급 (5장)

| 파일         | 프롬프트                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| promo-junior | The player receiving a new sky-blue employee badge from Team lead Han in a hallway, Seojun clapping in the background.          |
| promo-mid    | The player at their desk explaining code to a nervous new intern, a monitor with simple code lines, proud posture.              |
| promo-senior | The player leading a design review in the meeting room, pointing at a whiteboard diagram of boxes and arrows, team listening.   |
| promo-lead   | The player standing in front of their whole team in an open office, the team applauding, Director Ma at the side, arms crossed. |
| promo-cto    | The player alone in an empty CTO office with a big window over the city at dusk, CTO Baek's old laptop left on the desk.        |

### 3-3. 회사 일 (7장)

| 파일           | 언제                | 프롬프트                                                                                                                   |
| -------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| contest-win    | 사내 대회 1등       | An award stage in a company hall, the player holding a plain trophy, colleagues cheering, confetti in sky blue and white.  |
| capstone-win   | 캡스톤 입상         | The player presenting on a stage with a big blank screen behind, a judges' table with three people nodding.                |
| dinner-team    | 팀 회식             | Korean barbecue night, the service team around one table raising glasses for a toast, Park laughing loudest.               |
| dinner-all     | 개발본부 전체 회식  | A big restaurant hall, three long tables, many colleagues, Director Ma standing for a toast, the player in the middle.     |
| dinner-black   | 블랙기업 회식 (2차) | A crowded late-night karaoke hallway, tired employees, a boss figure pulling the player by the arm, gloomy grey tones.     |
| vacation-hotel | 호캉스              | The player lying on a hotel bed, phone face-down, a big window with a city night view, relaxed.                            |
| vacation-jeju  | 제주 여행           | The player standing on a basalt beach in Jeju with the sea and a volcano silhouette, wind in their hair, seen from behind. |

### 3-4. 집 · 이사 (4장)

| 파일           | 프롬프트                                                                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| move-officetel | The player in a small new officetel among cardboard boxes, opening the first box, a desk by the window.                                             |
| move-tworoom   | The player arranging a new two-room apartment, a separate small work room with a PC desk, boxes half unpacked.                                      |
| move-apartment | A housewarming party in a bright apartment living room, five colleagues sitting on the floor around a low table.                                    |
| heir-first-day | Morning at the office entrance, an older parent (the previous player, seen from behind) sending off a young adult child wearing a new intern badge. |

### 3-5. 인수 (1장, 회사가 정해지면 회사마다 1장 더)

| 파일            | 프롬프트                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| acquire-generic | The player shaking hands with a young startup founder in a small loft office, a few developers watching from desks. |

---

## 4. 바탕화면 (8장, 다티몰 판매용)

파일 `src/assets/wallpapers/<id>.webp`, 1920×1080. 사람 없이, 아이콘이 잘 보이게 가운데를 비워요.

```text
[STYLE 앞부분만 사용, 마지막 문장 대신] Desktop wallpaper, 16:9, calm, lots of empty space in the center for icons.
```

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

## 5. API 로 뽑기 (선택)

- 키는 **채팅에 붙이지 않아요.** 쓰려면 사용자가 자기 터미널에서 환경 변수 `GEMINI_API_KEY` 를 넣어요.
- 그러면 AI 가 `tools/art/gemini.mjs` (아직 없음) 를 만들 수 있어요: 이 문서의 표를 읽어, 스타일 블록 + 캐릭터 시트 그림 + 장면 문장을 보내고, 결과를 자르고 webp 로 저장해요. 모델 이름은 만들 때 Gemini 문서에서 확인해요.
- 그림은 한 장씩 사람이 보고 골라야 해서, 지금은 Gemini 앱에서 직접 하는 쪽을 추천해요.

---

## 6. 진행 표

| 묶음        | 장 수 | 넣은 것 |
| ----------- | ----- | ------- |
| 캐릭터 시트 | 1     | -       |
| 장소 배경   | 5     | -       |
| 인연 100    | 13    | -       |
| 진급        | 5     | -       |
| 회사 일     | 7     | -       |
| 집 · 이사   | 4     | -       |
| 인수        | 1+    | -       |
| 바탕화면    | 8     | -       |
