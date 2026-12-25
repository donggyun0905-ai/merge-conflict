<script setup lang="ts">
import { companyName } from '../../data/blackCast'
import { roomName } from '../../data/staff'
import { computed, onMounted, ref } from 'vue'
import {
  ACCESS,
  ACCOUNT_ID,
  MAX_FAILURES,
  PLEDGE,
  TEMP_PASSWORD,
  VPN_GATEWAY,
  VPN_IP,
  changePassword,
  connectVpn,
  disconnectVpn,
  login,
  logout,
  accessProblem,
  passwordProblem,
  requestAccess,
  takeLegal,
  readGroupware,
  signPledge,
  tickPledge,
  unlockAccount,
  requestLeave,
  cancelLeave,
  leaveKind,
} from '../../groupware/groupware'
import type { AccessKind, GroupwareState, LeaveHalf, LegalResult } from '../../groupware/groupware'
import { LEGAL_PASS, legalCourses } from '../../data/legalTraining'
import type { LegalCourse } from '../../data/legalTraining'
import { rankName } from '../../game/career'
import { store } from '../../game/store'
import { dateLabel, dateOfDay, isoOf } from '../../data/calendar'
import { balance } from '../../config/balance'
import { leaveProblem, usedInQuarter } from '../../game/leave'
import { FREEZES, changeProblem, noteFreezeSeen, readChanges, requestChange } from '../../groupware/change'
import type { ChangeState } from '../../groupware/change'
import { mainWorkspace } from '../../game/workspaces'

/**
 * 그룹웨어: the company intranet (what 다우오피스 · 네이버웍스 · 사내 포털 look like). On the first morning:
 * sign in with the temporary password and set your own, sign the security pledge item by item, then
 * connect to the company network. Same engine and state file as the `gw` and `vpn` commands.
 */
const ws = mainWorkspace
const s = ref<GroupwareState | null>(null)
const tab = ref<'account' | 'pledge' | 'vpn' | 'access' | 'legal' | 'leave' | 'change'>('account')
const msg = ref<{ ok: boolean; text: string } | null>(null)
const open = ref<string | null>(PLEDGE[0]!.id)

const id = ref(ACCOUNT_ID)
const pw = ref('')
const next = ref('')
const again = ref('')
const vpnPw = ref('')
const kind = ref<AccessKind>('db-read')
const reason = ref('')
const days = ref(7)
const course = ref<LegalCourse | null>(null)
const picks = ref<(number | null)[]>([])
const graded = ref<LegalResult | null>(null)
/** This game year's passed courses (the game dates the attempts when it looks). */
const passedNow = computed(() => new Set(store.legal.done[dateOfDay(store.career.day).year] ?? []))
function openCourse(c: LegalCourse) {
  course.value = c
  picks.value = c.questions.map(() => null)
  graded.value = null
}
async function submitCourse() {
  if (!course.value || picks.value.some((p) => p === null)) return
  graded.value = await takeLegal(ws.disk, course.value.id, picks.value as number[])
  await load()
  await ws.afterChange()
}

async function load() {
  s.value = await readGroupware(ws.disk)
}
onMounted(() => {
  void load()
  void loadChanges()
})

async function done(r: { ok: boolean; message: string }) {
  msg.value = { ok: r.ok, text: r.message }
  await load()
  await ws.afterChange()
  // The game answers after it has looked (the 팀장 signs a day off then): show the answer.
  await load()
}

async function doLogin() {
  const r = await login(ws.disk, id.value, pw.value)
  pw.value = ''
  await done(r)
}
async function doChange() {
  const r = await changePassword(ws.disk, next.value, again.value)
  if (r.ok) next.value = again.value = ''
  await done(r)
}
async function doLogout() {
  await logout(ws.disk)
  msg.value = null
  await load()
}
async function tick(item: string, on: boolean) {
  await tickPledge(ws.disk, item, on)
  await load()
}
async function readItem(item: string) {
  open.value = open.value === item ? null : item
  // An item clicked is read: tick it, as the terminal's `gw pledge read` does. Closing counts too: the first
  // one is open from the start, and a click on it used to close it and leave it unread.
  await tick(item, true)
}
const doSign = async () => done(await signPledge(ws.disk))
async function doVpn() {
  const r = await connectVpn(ws.disk, ACCOUNT_ID, vpnPw.value)
  vpnPw.value = ''
  await done(r)
}
const doDisconnect = async () => done(await disconnectVpn(ws.disk))
const doUnlock = async () => done(await unlockAccount(ws.disk))
async function doRequest() {
  const r = await requestAccess(ws.disk, kind.value, reason.value, Number(days.value))
  if (r.ok) reason.value = ''
  await done(r)
}
const requestRule = computed(() => (reason.value ? accessProblem(kind.value, reason.value, Number(days.value)) : null))

/** 연차: the next ten working days, each with why the 팀장 would say no (or null). */
const leaveHalf = ref<LeaveHalf | ''>('')
const leaveReason = ref('')
const leaveDays = computed(() =>
  Array.from({ length: 10 }, (_, i) => {
    const day = store.career.day + 1 + i
    const d = dateOfDay(day)
    return { day, iso: isoOf(d), label: dateLabel(d), problem: leaveProblem(day, leaveHalf.value || null) }
  }),
)
const leaveLeft = computed(() => balance.leave.perQuarter - usedInQuarter(store.career.day + 1))
async function doLeave(iso: string) {
  const r = await requestLeave(ws.disk, iso, leaveHalf.value || null, leaveReason.value)
  if (r.ok) leaveReason.value = ''
  await done(r)
}
const doCancelLeave = async (iso: string) => done(await cancelLeave(ws.disk, iso))

/** 배포 승인: change requests and the code freeze (groupware/change.ts, same file as `gw change`). */
const ch = ref<ChangeState | null>(null)
const chWhat = ref('')
const chImpact = ref('')
const chRollback = ref('')
const chHotfix = ref(false)
const loadChanges = async () => {
  ch.value = await readChanges(ws.disk)
}
async function openChange() {
  tab.value = 'change'
  await noteFreezeSeen(ws.disk)
  await loadChanges()
  await ws.afterChange()
}
const changeRule = computed(() =>
  chWhat.value || chImpact.value || chRollback.value
    ? changeProblem(
        { what: chWhat.value, impact: chImpact.value, rollback: chRollback.value, hotfix: chHotfix.value },
        ch.value?.freeze ?? null,
      )
    : null,
)
async function doChangeRequest() {
  const r = await requestChange(ws.disk, {
    what: chWhat.value,
    impact: chImpact.value,
    rollback: chRollback.value,
    hotfix: chHotfix.value,
  })
  if (r.ok) chWhat.value = chImpact.value = chRollback.value = ''
  await done(r)
  await loadChanges()
}

const locked = computed(() => (s.value?.failures ?? 0) >= MAX_FAILURES)
const rule = computed(() => (next.value ? passwordProblem(next.value) : null))
const readCount = computed(() => s.value?.pledgeChecked.length ?? 0)
</script>

<template>
  <div v-if="s" class="ui">
    <!-- Not signed in: the login page with the welcome mail beside it. -->
    <section v-if="!s.signedIn" class="login">
      <form class="card" @submit.prevent="doLogin">
        <h3>{{ companyName() }} 그룹웨어</h3>
        <label>사번 <input v-model="id" autocomplete="off" /></label>
        <label>비밀번호 <input v-model="pw" type="password" autocomplete="off" /></label>
        <button class="primary" type="submit" :disabled="locked">로그인</button>
        <p v-if="msg && !msg.ok" class="bad">{{ msg.text }}</p>
        <button v-if="locked" type="button" @click="doUnlock">잠금 해제 요청 (인사팀)</button>
      </form>
      <article class="mail">
        <h4>개인 메일함 · 인사팀 나은비</h4>
        <b>[{{ companyName() }}] 입사를 환영합니다</b>
        <p>첫 출근 전에 그룹웨어 계정을 만들어 두었어요.</p>
        <dl>
          <dt>사번 (아이디)</dt>
          <dd>
            <code>{{ ACCOUNT_ID }}</code>
          </dd>
          <dt>임시 비밀번호</dt>
          <dd>
            <code>{{ TEMP_PASSWORD }}</code>
          </dd>
        </dl>
        <p>처음 로그인하면 비밀번호를 바로 바꿔 주세요. 그다음 정보보안 서약 서명, VPN 연결 순서예요.</p>
      </article>
    </section>

    <template v-else>
      <aside>
        <p class="me">
          <b>{{ ACCOUNT_ID }}</b>
          <small>{{ rankName }} · 서비스개발팀</small>
        </p>
        <button :class="{ on: tab === 'account' }" @click="tab = 'account'">
          내 계정 <span class="state">{{ s.passwordHash ? '완료' : '할 일' }}</span>
        </button>
        <button :class="{ on: tab === 'pledge' }" @click="tab = 'pledge'">
          정보보안 서약 <span class="state">{{ s.pledgeAgreedAt ? '완료' : `${readCount}/${PLEDGE.length}` }}</span>
        </button>
        <button :class="{ on: tab === 'vpn' }" @click="tab = 'vpn'">
          VPN <span class="state">{{ s.vpn.connected ? '연결됨' : '끊김' }}</span>
        </button>
        <button :class="{ on: tab === 'access' }" @click="tab = 'access'">
          권한 신청 <span class="state">{{ s.requests.filter((r) => r.status === 'approved').length }}건</span>
        </button>
        <button :class="{ on: tab === 'legal' }" @click="tab = 'legal'">
          의무교육 <span class="state">{{ passedNow.size }}/{{ legalCourses.length }}</span>
        </button>
        <button :class="{ on: tab === 'leave' }" @click="tab = 'leave'">
          연차 <span class="state">{{ leaveLeft }}일 남음</span>
        </button>
        <button :class="{ on: tab === 'change' }" @click="openChange">
          배포 승인 <span class="state">{{ ch?.freeze ? '프리즈' : '' }}</span>
        </button>
        <button class="out" @click="doLogout">로그아웃</button>
      </aside>

      <main>
        <p v-if="msg" :class="msg.ok ? 'good' : 'bad'">{{ msg.text }}</p>

        <section v-if="tab === 'account'">
          <h3>비밀번호 바꾸기</h3>
          <p v-if="!s.passwordHash" class="lead">
            지금은 임시 비밀번호예요. 메일로 받은 비밀번호는 남이 봤을 수 있어서 바로 바꿔요.
          </p>
          <p v-else class="lead">내 비밀번호로 바꿨어요. 회사는 비밀번호를 그대로 두지 않고 해시로만 저장해요.</p>
          <form class="form" @submit.prevent="doChange">
            <label>새 비밀번호 <input v-model="next" type="password" autocomplete="new-password" /></label>
            <label>한 번 더 <input v-model="again" type="password" autocomplete="new-password" /></label>
            <p class="rule" :class="{ bad: rule }">
              {{ rule ?? '10자 이상 · 영문 · 숫자 · 특수문자 모두 · 사번이나 1234 같은 흔한 글자는 빼요' }}
            </p>
            <button class="primary" type="submit">바꾸기</button>
          </form>
        </section>

        <section v-else-if="tab === 'pledge'">
          <h3>정보보안 서약서</h3>
          <p class="lead">항목을 하나씩 펼쳐 읽어요. 다 읽어야 서명할 수 있어요.</p>
          <div v-for="p in PLEDGE" :key="p.id" class="item">
            <div class="head">
              <input
                type="checkbox"
                :checked="s.pledgeChecked.includes(p.id)"
                :disabled="!!s.pledgeAgreedAt"
                @change="tick(p.id, ($event.target as HTMLInputElement).checked)"
              />
              <button class="title" @click="readItem(p.id)">{{ p.title }}</button>
            </div>
            <p v-if="open === p.id" class="text">{{ p.text }}</p>
          </div>
          <button class="primary" :disabled="!!s.pledgeAgreedAt || readCount < PLEDGE.length" @click="doSign">
            {{ s.pledgeAgreedAt ? '서명 완료' : '서명하기' }}
          </button>
        </section>

        <section v-else-if="tab === 'access'">
          <h3>권한 신청</h3>
          <p class="lead">
            무엇을 · 왜 (사유) 와 며칠 (기한) 을 적으면 승인자가 바로 답해요. 필요한 만큼만 받는 게 규칙이에요.
          </p>
          <form class="form" @submit.prevent="doRequest">
            <label
              >종류
              <select v-model="kind">
                <option v-for="a in ACCESS" :key="a.kind" :value="a.kind">{{ a.title }}</option>
              </select>
            </label>
            <p class="rule">
              대상: {{ ACCESS[kind].target }} · 승인: {{ ACCESS[kind].approver }} · 최대 {{ ACCESS[kind].maxDays }}일
            </p>
            <label>사유 <textarea v-model="reason" rows="3" /></label>
            <label>기한 (일) <input v-model.number="days" type="number" min="1" /></label>
            <p class="rule" :class="{ bad: requestRule }">
              {{ requestRule ?? '사유는 10자 이상, 쓰기 권한은 바꿀 테이블 이름도' }}
            </p>
            <button class="primary" type="submit">신청</button>
          </form>
          <h4 class="list">신청 기록</h4>
          <p v-if="!s.requests.length" class="rule">아직 없어요.</p>
          <div v-for="(r, i) in [...s.requests].reverse()" :key="i" class="item">
            <b>{{ r.status === 'approved' ? '승인' : '반려' }}</b> · {{ ACCESS[r.kind].title }} · {{ r.days }}일
            <p class="text">{{ r.reason }}<br />{{ r.note }}</p>
          </div>
          <p class="cli">
            터미널에서는 <code>gw access request db-read --days 90 --reason '사유'</code> · <code>gw access</code>
          </p>
        </section>

        <section v-else-if="tab === 'change' && ch">
          <h3>배포 승인 · 코드 프리즈</h3>
          <p class="lead">
            운영 배포 전에 변경 요청서 (무엇 · 영향 · 되돌리기 방법) 를 올리면 {{ roomName('devil') }}이 승인해요. 코드
            프리즈 기간에는 장애 · 버그를 고치는 핫픽스만 나가요.
          </p>
          <p class="rule" :class="{ bad: !!ch.freeze }">
            {{
              ch.freeze
                ? `오늘은 코드 프리즈예요 (${ch.freeze.to} 까지): ${ch.freeze.why}`
                : '오늘은 코드 프리즈가 아니에요.'
            }}
          </p>
          <div v-for="f in FREEZES" :key="f.from" class="item">
            <b>{{ f.from }} ~ {{ f.to }}</b>
            <p class="text">{{ f.why }}</p>
          </div>
          <form class="form" @submit.prevent="doChangeRequest">
            <label>무엇을 바꾸나 <input v-model="chWhat" /></label>
            <label>영향 (어느 서비스 · 누가 · 언제) <input v-model="chImpact" /></label>
            <label>되돌리기 방법 <input v-model="chRollback" /></label>
            <label class="check"><input v-model="chHotfix" type="checkbox" /> 핫픽스 (장애 · 버그 수정)</label>
            <p class="rule" :class="{ bad: changeRule }">
              {{ changeRule ?? '되돌리기는 어떻게인지 써요. 예) 이전 이미지 태그로 롤백, 커밋 revert 후 재배포' }}
            </p>
            <button class="primary" type="submit">요청</button>
          </form>
          <h4 class="list">요청 기록</h4>
          <p v-if="!ch.requests.length" class="rule">아직 없어요.</p>
          <div v-for="r in [...ch.requests].reverse()" :key="r.id" class="item">
            <b>{{ r.id }} {{ r.status === 'approved' ? '승인' : '반려' }}{{ r.hotfix ? ' · 핫픽스' : '' }}</b>
            <p class="text">{{ r.what }}<br />{{ r.note }}</p>
          </div>
          <p class="cli">
            터미널에서는 <code>gw freeze</code> · <code>gw change request --what '…' --impact '…' --rollback '…'</code>
          </p>
        </section>

        <section v-else-if="tab === 'leave'">
          <h3>연차 · 반차</h3>
          <p class="lead">
            분기마다 {{ balance.leave.perQuarter }}일 (반차는 0.5일), 하루 전까지 신청하면 한결 팀장이 결재해요. 쉬는
            날에는 새 업무와 긴급 장애가 오지 않아요. 이번 분기 남은 연차: {{ leaveLeft }}일
          </p>
          <div class="form">
            <label
              >종류
              <select v-model="leaveHalf">
                <option value="">연차 (하루)</option>
                <option value="am">오전 반차</option>
                <option value="pm">오후 반차</option>
              </select>
            </label>
            <label>사유 (선택) <input v-model="leaveReason" /></label>
          </div>
          <div v-for="d in leaveDays" :key="d.day" class="item">
            <div class="head">
              <b>{{ d.label }}</b>
              <span class="state">{{ d.problem ?? '신청할 수 있어요' }}</span>
              <button :disabled="!!d.problem" @click="doLeave(d.iso)">신청</button>
            </div>
          </div>
          <h4 class="list">신청 기록</h4>
          <p v-if="!s.leave.length" class="rule">아직 없어요.</p>
          <div v-for="(l, i) in [...s.leave].reverse()" :key="i" class="item">
            <div class="head">
              <b>{{ l.date }} {{ leaveKind(l.half) }}</b>
              <span class="state">{{ l.note }}</span>
              <button v-if="l.status === 'approved' || l.status === 'pending'" @click="doCancelLeave(l.date)">
                취소
              </button>
            </div>
          </div>
          <p class="cli">
            터미널에서는 <code>gw leave request 2026-03-16 --half am --reason '병원'</code> · <code>gw leave</code>
          </p>
        </section>

        <section v-else-if="tab === 'legal'">
          <h3>법정 의무교육</h3>
          <p class="lead">
            해마다 한 번, 분기 평가 전에 해요. 과목마다 사례 5문제, {{ LEGAL_PASS }}개 이상 맞히면 이수예요.
          </p>
          <div v-if="!course">
            <div v-for="c in legalCourses" :key="c.id" class="item">
              <div class="head">
                <b>{{ c.title }}</b>
                <span class="state">{{ passedNow.has(c.id) ? '이수' : '미이수' }}</span>
                <button @click="openCourse(c)">{{ passedNow.has(c.id) ? '다시 보기' : '시작' }}</button>
              </div>
              <p class="rule">{{ c.basis }}</p>
            </div>
          </div>
          <div v-else>
            <p class="rule">{{ course.title }} · {{ course.basis }}</p>
            <div v-for="(q, i) in course.questions" :key="i" class="item">
              <p>
                <b>{{ i + 1 }}.</b> {{ q.q }}
              </p>
              <label v-for="(c, j) in q.choices" :key="j" class="choice">
                <input v-model="picks[i]" type="radio" :name="`q${i}`" :value="j" :disabled="!!graded" />
                {{ c }}
              </label>
            </div>
            <p v-if="graded" :class="graded.passed ? 'good' : 'bad'">
              {{ graded.score }}/{{ course.questions.length }} ·
              {{ graded.passed ? '이수' : '미이수, 다시 볼 수 있어요' }}
            </p>
            <div v-for="w in graded?.wrong ?? []" :key="w.q" class="item">
              <b>틀림</b> {{ w.q }}
              <p class="text">{{ w.why }}</p>
            </div>
            <button v-if="!graded" class="primary" :disabled="picks.some((p) => p === null)" @click="submitCourse">
              제출
            </button>
            <button @click="course = null">목록으로</button>
          </div>
          <p class="cli">
            터미널에서는 <code>gw edu</code> · <code>gw edu privacy</code> ·
            <code>gw edu privacy --answers 1,2,3,1,2</code>
          </p>
        </section>

        <section v-else>
          <h3>사내망 VPN</h3>
          <p class="lead">
            회사 밖에서 사내 시스템 (사내 API · 운영 서버) 에 들어갈 때 쓰는 길이에요. 서버:
            <code>{{ VPN_GATEWAY }}</code>
          </p>
          <div v-if="s.vpn.connected" class="vpn on">
            <b>연결됨</b> · 사내 IP <code>{{ VPN_IP }}</code>
            <button @click="doDisconnect">연결 끊기</button>
          </div>
          <form v-else class="form" @submit.prevent="doVpn">
            <label>사번 <input :value="ACCOUNT_ID" disabled /></label>
            <label>비밀번호 <input v-model="vpnPw" type="password" autocomplete="off" /></label>
            <button class="primary" type="submit">연결</button>
            <p v-if="!s.pledgeAgreedAt" class="rule">정보보안 서약에 서명해야 VPN 권한이 열려요.</p>
          </form>
          <p class="cli">
            터미널에서는 <code>echo '비밀번호' | vpn connect -u {{ ACCOUNT_ID }} --password-stdin</code> ·
            <code>vpn status</code>
          </p>
        </section>
      </main>
    </template>
  </div>
</template>

<style scoped>
.ui {
  display: flex;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
  color: #111418;
}
.login {
  display: flex;
  gap: 18px;
  padding: 24px;
  align-items: flex-start;
  width: 100%;
  background: #f3f9fd;
}
.card,
.mail {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 16px;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 280px;
}
.mail {
  flex: 1;
  line-height: 1.6;
}
.mail h4 {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--muted);
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  margin: 8px 0;
}
dt {
  color: var(--muted);
}
dd {
  margin: 0;
}
h3 {
  margin: 0 0 6px;
  font-size: 16px;
}
label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}
input,
select,
textarea {
  font: inherit;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: #111418;
}
button {
  font: inherit;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.primary {
  background: #121417;
  border-color: #121417;
  color: #8fcdf0;
}
aside {
  width: 200px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 8px;
  border-right: 1px solid var(--line);
  background: #f3f9fd;
}
.me {
  display: flex;
  flex-direction: column;
  margin: 0 4px 10px;
}
.me small {
  color: var(--muted);
}
aside button {
  display: flex;
  justify-content: space-between;
  border: 0;
  background: transparent;
  text-align: left;
}
aside button.on {
  background: var(--sky-soft);
  font-weight: 600;
}
.state {
  color: var(--muted);
  font-size: 12px;
}
.out {
  margin-top: auto;
  color: var(--muted);
}
main {
  flex: 1;
  overflow: auto;
  padding: 16px 20px;
}
.lead {
  color: var(--muted);
  margin: 0 0 12px;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 320px;
}
.rule {
  font-size: 12px;
  color: var(--muted);
  margin: 0;
}
.good,
.bad {
  padding: 6px 10px;
  border-radius: 6px;
  margin: 0 0 12px;
}
.good {
  background: var(--sky-soft);
}
.bad {
  background: #eceef1;
  font-weight: 600;
}
.rule.bad {
  padding: 0;
  background: transparent;
}
.item {
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 6px 10px;
  margin-bottom: 6px;
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.title {
  border: 0;
  padding: 2px 0;
  background: transparent;
  font-weight: 600;
}
.text {
  margin: 6px 0 2px 24px;
  line-height: 1.6;
}
.vpn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 8px;
  background: var(--sky-soft);
}
.choice {
  flex-direction: row;
  align-items: center;
  gap: 6px;
  color: #111418;
  font-size: 13px;
  margin: 2px 0 2px 12px;
}
.list {
  margin: 18px 0 6px;
  font-size: 13px;
}
.cli {
  margin-top: 16px;
  font-size: 12px;
  color: var(--muted);
}
code {
  font-family: var(--mono, monospace);
  background: #f0f3f6;
  padding: 1px 4px;
  border-radius: 4px;
}
</style>
