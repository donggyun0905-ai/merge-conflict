<script setup lang="ts">
import { ref } from 'vue'
import { REPO, backend, journey, judging, numbers, products, quality, tools } from './facts'

/** The hero is a real conflict: the reader resolves it the way an editor offers to. */
type Pick = null | 'ours' | 'theirs' | 'both'
const picked = ref<Pick>(null)

const ours = '책으로 Git 을 배운다'
const theirs = '회사에서 Git 을 쓴다'
const resolved: Record<Exclude<Pick, null>, string> = {
  ours: '책만 읽으면 merge 충돌은 끝까지 남의 일이에요.',
  theirs: '배운 적 없이 쓰면 첫 충돌에서 멈춰요.',
  both: '그래서 이 게임은 둘 다 해요. 가상 회사에서 진짜 도구로 일하고, 막히면 사내 위키로 배워요.',
}

const counts = [
  { n: numbers.missions, label: '업무' },
  { n: numbers.incidents, label: '긴급 장애' },
  { n: numbers.chapters, label: `교과서 장 (책 ${numbers.books}권)` },
  { n: numbers.contestProblems, label: '코딩 대회 문제' },
  { n: numbers.ranks, label: '직급, 인턴부터 CTO' },
  { n: numbers.staff, label: '함께 일하는 동료' },
]
</script>

<template>
  <div class="page">
    <header class="top">
      <a class="brand" href="/">Merge Conflict</a>
      <nav>
        <a href="/">게임 시작</a>
        <a :href="REPO" target="_blank" rel="noopener">GitHub</a>
      </nav>
    </header>

    <main>
      <section class="hero" aria-labelledby="title">
        <h1 id="title">회사에서 일하며 배우는 개발자 게임</h1>

        <div class="conflict" :class="picked ?? 'open'">
          <template v-if="!picked">
            <div class="actions" role="group" aria-label="충돌 해결">
              <button @click="picked = 'ours'">현재 변경 수락</button>
              <button @click="picked = 'theirs'">들어오는 변경 수락</button>
              <button class="both" @click="picked = 'both'">두 변경 모두 수락</button>
            </div>
            <pre aria-label="merge 충돌"><span class="mark">&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD</span>
<span class="side ours">{{ ours }}</span>
<span class="mark">=======</span>
<span class="side theirs">{{ theirs }}</span>
<span class="mark">&gt;&gt;&gt;&gt;&gt;&gt;&gt; feature/첫-출근</span></pre>
          </template>
          <div v-else class="result" aria-live="polite">
            <pre><span v-if="picked !== 'theirs'" class="side ours">{{ ours }}</span><template v-if="picked === 'both'">
</template><span v-if="picked !== 'ours'" class="side theirs">{{ theirs }}</span></pre>
            <p>{{ resolved[picked] }}</p>
            <button class="again" @click="picked = null">충돌 다시 보기</button>
          </div>
        </div>

        <p class="lede">
          브라우저 안의 가상 회사에 인턴으로 출근해요. 진짜 터미널 · Git · PostgreSQL · Python 으로 업무를 끝내고, 진급
          심사를 거쳐 CTO 까지 올라가요. 설치도 계정도 필요 없어요.
        </p>
        <p class="cta">
          <a class="play" href="/">브라우저에서 바로 시작</a>
          <a class="ghost" :href="REPO" target="_blank" rel="noopener">소스 코드 보기</a>
        </p>
      </section>

      <section aria-labelledby="h-count">
        <h2 id="h-count">들어 있는 것</h2>
        <ul class="counts">
          <li v-for="c in counts" :key="c.label">
            <b>{{ c.n }}</b><span>{{ c.label }}</span>
          </li>
        </ul>
      </section>

      <section aria-labelledby="h-journey">
        <h2 id="h-journey">한 판의 흐름</h2>
        <ol class="journey">
          <li v-for="j in journey" :key="j.title">
            <h3>{{ j.title }}</h3>
            <p>{{ j.text }}</p>
          </li>
        </ol>
      </section>

      <section aria-labelledby="h-tools">
        <h2 id="h-tools">흉내가 아니라 진짜 도구</h2>
        <p class="intro">서버 없이 전부 브라우저 안에서 돌아가요.</p>
        <dl class="rows">
          <div v-for="t in tools" :key="t.name">
            <dt>
              {{ t.name }}<small>{{ t.lib }}</small>
            </dt>
            <dd>{{ t.text }}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="h-judge">
        <h2 id="h-judge">업무는 결과로 판정해요</h2>
        <ul class="plain">
          <li v-for="j in judging" :key="j">{{ j }}</li>
        </ul>
      </section>

      <section aria-labelledby="h-server">
        <h2 id="h-server">서버가 하는 일은 세 가지뿐</h2>
        <dl class="rows">
          <div v-for="b in backend" :key="b.name">
            <dt>{{ b.name }}</dt>
            <dd>{{ b.text }}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="h-products">
        <h2 id="h-products">회사의 제품들</h2>
        <p class="intro">업무의 무대는 실제로 만들어 본 서비스들을 바탕으로 했어요.</p>
        <dl class="rows">
          <div v-for="p in products" :key="p.name">
            <dt>{{ p.name }}</dt>
            <dd>{{ p.text }}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="h-quality">
        <h2 id="h-quality">어떻게 만들었나</h2>
        <ul class="plain">
          <li v-for="q in quality" :key="q">{{ q }}</li>
        </ul>
        <p class="stack">Vue 3 · TypeScript · Vite · Vitest · Cloudflare Pages · Pages Functions · D1</p>
      </section>
    </main>

    <footer>
      <a class="play" href="/">게임 시작</a>
      <p>Merge Conflict. 진행은 이 브라우저에 자동 저장돼요.</p>
    </footer>
  </div>
</template>

<style>
:root {
  --paper: #f5fafd;
  --ink: #000;
  --soft: #4d5a66;
  --rule: #cfe3f1;
  --sky: #8fcdf0;
  --sky-deep: #1f6fa6;
  --sky-wash: #e2f1fb;
  --mono: ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace;
}
* {
  box-sizing: border-box;
}
html,
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family:
    'Pretendard Variable',
    Pretendard,
    -apple-system,
    sans-serif;
  font-size: 17px;
  line-height: 1.65;
  word-break: keep-all;
  -webkit-font-smoothing: antialiased;
}
a {
  color: inherit;
}
:focus-visible {
  outline: 3px solid var(--sky-deep);
  outline-offset: 3px;
  border-radius: 4px;
}
</style>

<style scoped>
.page {
  max-width: 820px;
  margin: 0 auto;
  padding: 0 24px;
}
.top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 22px 0;
}
.brand {
  font-weight: 800;
  text-decoration: none;
  letter-spacing: -0.01em;
}
.top nav {
  display: flex;
  gap: 20px;
  font-size: 15px;
}
.top nav a {
  text-decoration: none;
  color: var(--soft);
}
.top nav a:hover {
  color: var(--ink);
}

.hero {
  padding: 48px 0 40px;
}
h1 {
  margin: 0 0 32px;
  font-size: clamp(34px, 6vw, 54px);
  line-height: 1.18;
  font-weight: 800;
  letter-spacing: -0.035em;
  max-width: 14em;
}

/* The conflict block reads like an editor: markers, two sides, and the editor's own actions. */
.conflict {
  border-radius: 14px;
  background: var(--ink);
  color: #e8f3fa;
  overflow: hidden;
}
.conflict pre {
  margin: 0;
  padding: 20px 24px 24px;
  font-family: var(--mono);
  font-size: clamp(15px, 2.4vw, 19px);
  line-height: 1.75;
  white-space: pre-wrap;
}
.mark {
  color: #7d8a96;
}
.side {
  display: inline-block;
  padding: 0 8px;
  margin: 0 -8px;
  border-radius: 4px;
}
.ours {
  background: rgba(143, 205, 240, 0.18);
}
.theirs {
  background: rgba(143, 205, 240, 0.36);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  padding: 14px 24px 0;
  font-size: 13px;
}
.actions button,
.again {
  padding: 0;
  border: 0;
  background: none;
  color: var(--sky);
  font: inherit;
  cursor: pointer;
}
.actions button:hover,
.again:hover {
  text-decoration: underline;
}
.actions .both {
  color: #fff;
  font-weight: 700;
}
.result p {
  margin: 0;
  padding: 0 24px;
  font-size: 16px;
  color: #cfe3f1;
}
.result .again {
  margin: 14px 24px 20px;
  font-size: 13px;
}
.result pre {
  animation: settle 0.35s ease-out;
}
@keyframes settle {
  from {
    opacity: 0.2;
    transform: translateY(-6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .result pre {
    animation: none;
  }
}

.lede {
  margin: 32px 0 0;
  font-size: 19px;
  line-height: 1.7;
  max-width: 36em;
}
.cta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 28px 0 0;
}
.play,
.ghost {
  display: inline-block;
  padding: 12px 22px;
  border-radius: 10px;
  font-weight: 700;
  text-decoration: none;
}
.play {
  background: var(--ink);
  color: #fff;
}
.play:hover {
  background: var(--sky-deep);
}
.ghost {
  border: 1.5px solid var(--ink);
}
.ghost:hover {
  background: var(--sky-wash);
}

section + section,
.hero + section {
  padding: 44px 0;
  border-top: 1px solid var(--rule);
}
h2 {
  margin: 0 0 20px;
  font-size: 24px;
  line-height: 1.3;
  letter-spacing: -0.02em;
}
.intro {
  margin: -8px 0 20px;
  color: var(--soft);
}

.counts {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 22px 20px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.counts li {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.counts b {
  min-width: 1.6em;
  font-size: 30px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--sky-deep);
}
.counts span {
  font-size: 15px;
  color: var(--soft);
}

/* A real sequence: the order you meet things in one game. */
.journey {
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}
.journey li {
  position: relative;
  padding: 0 0 22px 44px;
  counter-increment: step;
}
.journey li::before {
  content: counter(step);
  position: absolute;
  left: 0;
  top: 1px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--sky-wash);
  color: var(--sky-deep);
  font-size: 14px;
  font-weight: 800;
  text-align: center;
  line-height: 28px;
}
.journey li:not(:last-child)::after {
  content: '';
  position: absolute;
  left: 13.5px;
  top: 33px;
  bottom: 4px;
  width: 1px;
  background: var(--rule);
}
.journey h3 {
  margin: 0;
  font-size: 17px;
}
.journey p {
  margin: 2px 0 0;
  color: var(--soft);
}

.rows {
  margin: 0;
}
.rows > div {
  display: grid;
  grid-template-columns: 200px 1fr;
  gap: 4px 28px;
  padding: 16px 0;
  border-top: 1px solid var(--rule);
}
.rows > div:first-child {
  border-top: 0;
  padding-top: 0;
}
.rows dt {
  font-weight: 700;
}
.rows dt small {
  display: block;
  margin-top: 2px;
  font-size: 13px;
  font-weight: 500;
  color: var(--sky-deep);
}
.rows dd {
  margin: 0;
}

.plain {
  margin: 0;
  padding-left: 1.1em;
}
.plain li + li {
  margin-top: 10px;
}
.plain li::marker {
  color: var(--sky-deep);
}
.stack {
  margin: 24px 0 0;
  font-size: 14px;
  color: var(--soft);
}

footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 18px;
  padding: 40px 0 64px;
  border-top: 1px solid var(--rule);
}
footer p {
  margin: 0;
  font-size: 14px;
  color: var(--soft);
}

@media (max-width: 640px) {
  html {
    font-size: 16px;
  }
  .counts {
    grid-template-columns: repeat(2, 1fr);
  }
  .rows > div {
    grid-template-columns: 1fr;
  }
  .actions {
    padding-top: 12px;
  }
}
</style>
