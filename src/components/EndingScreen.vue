<script setup lang="ts">
import { computed } from 'vue'
import BossAvatar from './BossAvatar.vue'
import PersonAvatar from './PersonAvatar.vue'
import { bosses } from '../data/messages'
import { rankById } from '../data/ranks'
import { closeEnding, ending, retrospective, routes } from '../game/ending'
import { store } from '../game/store'
import { won } from '../game/wallet'
import { careerRecord } from '../game/record'
import { SUBSIDIARY } from '../data/black'

// The first time each look back opens, it leads back to work.
const firstLook = computed(() => (ending.mode === 'epilogue' ? !store.ending.epilogue : !store.ending.seen))

// Recomputed each time the screen opens.
const r = computed(() => (ending.open ? retrospective() : null))
const route = computed(() => (r.value ? (r.value.black ?? routes[r.value.route]) : null))
const black = computed(() => r.value?.black ?? null)
const stats = computed(() => {
  const x = r.value
  if (!x) return []
  const b = x.black
  return [
    { label: '근무', value: `${x.days}일`, sub: b ? `자회사 Day ${b.since}부터` : '' },
    ...(b
      ? [
          { label: '야근', value: `${b.lateDays}일` },
          { label: '바꾼 문화', value: `${b.culture.length}/${b.cultureTotal}` },
        ]
      : []),
    { label: '끝낸 업무', value: `${x.missions}건`, sub: `별 ${x.stars}개` },
    {
      label: '장애 대응',
      value: `${x.incidentsResolved}건 해결`,
      sub: x.incidentsFailed ? `${x.incidentsFailed}건 실패` : '실패 없음',
    },
    { label: '교과서', value: `${x.learned}/${x.chapters}장` },
    { label: '연봉 평가', value: `${x.reviews}회`, sub: x.bestGrade ? `최고 ${x.bestGrade}` : '' },
    { label: '코딩 대회', value: `${x.contests}회`, sub: x.bestContestRank ? `최고 ${x.bestContestRank}위` : '' },
    { label: '캡스톤', value: `${x.capstones}회`, sub: x.bestCapstoneRank ? `최고 ${x.bestCapstoneRank}위` : '' },
    { label: '연봉', value: won(x.salary), sub: `시작 ${won(x.startSalary)}` },
    {
      label: '친 명령',
      value: `${careerRecord.value.commands.toLocaleString('ko-KR')}번`,
      sub: `커밋 ${careerRecord.value.commits}번`,
    },
    {
      label: '커리어 점수',
      value: (careerRecord.value.career?.score ?? 0).toLocaleString('ko-KR'),
      sub: b ? '' : `야근 ${careerRecord.value.lateDays}일`,
    },
  ]
})
</script>

<template>
  <Transition name="ending">
    <div v-if="ending.open && r && route" class="veil">
      <section
        class="paper"
        :class="{ black }"
        role="dialog"
        :aria-label="black ? '블랙기업 CTO 엔딩 · 커리어 회고' : 'CTO 엔딩 · 커리어 회고'"
      >
        <header class="hero">
          <p class="kicker">
            {{
              black
                ? `${SUBSIDIARY} · 블랙기업 회고`
                : `(주)다티부스 · ${ending.mode === 'epilogue' ? 'CTO 1년 차 회고' : '커리어 회고'}`
            }}
          </p>
          <h2>{{ route.title }}</h2>
          <p class="desc">
            {{
              ending.mode === 'epilogue'
                ? '코드 대신 결정을 남긴 한 해. 무엇을 멈추고, 무엇을 아끼고, 무엇을 하지 않을지 정했어요.'
                : route.desc
            }}
          </p>
        </header>

        <div class="body">
          <ol class="timeline" aria-label="직급 기록">
            <li v-for="(t, i) in r.timeline" :key="t.rank" :class="{ last: i === r.timeline.length - 1 }">
              <span class="dot" />
              <strong>{{ rankById[t.rank].name }}</strong>
              <small>Day {{ t.day }}</small>
            </li>
          </ol>

          <dl class="stats">
            <div v-for="s in stats" :key="s.label">
              <dt>{{ s.label }}</dt>
              <dd>
                {{ s.value }}<small v-if="s.sub">{{ s.sub }}</small>
              </dd>
            </div>
          </dl>

          <section v-if="black" class="decisions culture" aria-label="바꾼 문화">
            <h3>바꾼 문화</h3>
            <ol v-if="black.culture.length">
              <li v-for="c in black.culture" :key="c.title">
                <span>{{ c.line }}</span><small>{{ c.title }}</small>
              </li>
            </ol>
            <p v-else class="none">바꾼 것은 없어요. 대신 끝까지 남았어요.</p>
          </section>

          <section v-if="r.decisions.length" class="decisions" aria-label="CTO 로서 내린 결정">
            <h3>CTO 로서 내린 결정</h3>
            <ol>
              <li v-for="d in r.decisions" :key="d.title">
                <span>{{ d.title }}</span><small>{{ d.doneAt }}</small>
              </li>
            </ol>
          </section>

          <div class="letters">
            <article v-for="l in r.letters" :key="l.from" :class="['letter', l.from]">
              <span class="avatar"><BossAvatar :boss="l.from" size="100%" /></span>
              <div>
                <strong>{{ bosses[l.from].name }} {{ bosses[l.from].title }}</strong>
                <small>호감도 {{ store.affinity[l.from] }}</small>
                <p>{{ l.text }}</p>
              </div>
            </article>
          </div>

          <section v-if="r.farewells.length" class="farewells" aria-label="함께한 동료">
            <h3>{{ black ? '끝까지 지킨 사람' : '함께한 동료' }}</h3>
            <article v-for="f in r.farewells" :key="f.id" class="letter">
              <span class="avatar"><PersonAvatar :id="f.id" size="100%" /></span>
              <div>
                <strong>{{ f.name }}</strong>
                <small>호감도 {{ f.bond }}</small>
                <p>{{ f.text }}</p>
              </div>
            </article>
          </section>
        </div>

        <footer>
          <p class="hint">회고는 업무 포털에서 다시 볼 수 있어요.</p>
          <button class="primary" @click="closeEnding">{{ firstLook ? '계속 근무하기' : '닫기' }}</button>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 58;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(14, 18, 23, 0.72);
}
.paper {
  display: flex;
  flex-direction: column;
  width: min(780px, 100%);
  max-height: 100%;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.35);
  overflow: hidden;
}
.hero {
  padding: 26px 28px 22px;
  background: #121417;
  color: #fff;
}
.kicker {
  margin: 0;
  font-size: 12px;
  color: var(--sky);
  letter-spacing: 0.04em;
}
h2 {
  margin: 6px 0 0;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.desc {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.78);
}
.body {
  padding: 20px 28px 4px;
  overflow-y: auto;
}
.timeline {
  display: flex;
  margin: 0;
  padding: 0;
  list-style: none;
}
.timeline li {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: 13px;
}
.timeline li::before {
  content: '';
  position: absolute;
  top: 6px;
  left: 50%;
  right: -50%;
  height: 2px;
  background: var(--sky);
}
.timeline li.last::before {
  display: none;
}
.dot {
  position: relative;
  z-index: 1;
  width: 14px;
  height: 14px;
  margin-bottom: 6px;
  border: 3px solid var(--sky-strong);
  border-radius: 50%;
  background: var(--surface);
}
.timeline li.last .dot {
  background: var(--sky-strong);
}
.timeline small {
  color: var(--muted);
}
.stats {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 10px;
  margin: 22px 0 0;
}
.stats div {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
}
dt {
  font-size: 12px;
  color: var(--muted);
}
dd {
  margin: 4px 0 0;
  font-size: 15px;
  letter-spacing: -0.02em;
  white-space: nowrap;
  font-weight: 700;
}
dd small {
  white-space: normal;
  display: block;
  margin-top: 2px;
  font-size: 12px;
  font-weight: 400;
  color: var(--muted);
}
.decisions {
  margin-top: 18px;
  padding: 14px 16px;
  border-left: 3px solid var(--sky-strong);
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
}
.decisions h3 {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--muted);
}
.decisions ol {
  display: grid;
  gap: 6px;
  margin: 0;
  padding-left: 20px;
  font-size: 14px;
  font-weight: 600;
}
.decisions small {
  margin-left: 8px;
  font-weight: 400;
  color: var(--muted);
}
.decisions .none {
  margin: 0;
  font-size: 14px;
}
/* 블랙기업: the hero keeps a sky rule under it, the one mark of the subsidiary. */
.paper.black .hero {
  border-bottom: 4px solid var(--sky);
}
.letters {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 18px;
}
.farewells {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 18px;
}
.farewells h3 {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 14px;
}
.letter {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
.avatar {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 14px;
  background: var(--sky-soft);
}
.letter.devil .avatar {
  background: var(--devil-soft);
}
.letter small {
  margin-left: 6px;
  font-size: 12px;
  color: var(--faint);
}
.letter p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.6;
}
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 28px 20px;
}
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
button.primary {
  padding: 10px 22px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
@media (max-width: 640px) {
  .stats {
    grid-template-columns: repeat(2, 1fr);
  }
  .letters,
  .farewells {
    grid-template-columns: 1fr;
  }
}
.ending-enter-active,
.ending-leave-active {
  transition: opacity 0.4s;
}
.ending-enter-from,
.ending-leave-to {
  opacity: 0;
}
</style>
