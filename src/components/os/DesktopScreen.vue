<script setup lang="ts">
import GameIcon from '../GameIcon.vue'
import PersonAvatar from '../PersonAvatar.vue'
import LogoMark from '../LogoMark.vue'
import type { IconName } from '../../data/icons'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import AppWindow from './AppWindow.vue'
import TerminalApp from '../apps/TerminalApp.vue'
import EditorPane from '../EditorPane.vue'
import WikiPane from '../WikiPane.vue'
import MessengerApp from '../apps/MessengerApp.vue'
import PortalApp from '../apps/PortalApp.vue'
import PairApp from '../apps/PairApp.vue'
import DirectoryApp from '../apps/DirectoryApp.vue'
import SqlApp from '../apps/SqlApp.vue'
import ArchiveApp from '../apps/ArchiveApp.vue'
import KafkaApp from '../apps/KafkaApp.vue'
import RedisApp from '../apps/RedisApp.vue'
import CloudApp from '../apps/CloudApp.vue'
import ShopApp from '../apps/ShopApp.vue'
import StockApp from '../apps/StockApp.vue'
import StuckApp from '../apps/StuckApp.vue'
import MusicApp from '../apps/MusicApp.vue'
import TeachApp from '../apps/TeachApp.vue'
import CaseApp from '../apps/CaseApp.vue'
import NotesApp from '../apps/NotesApp.vue'
import { hasSideBySide } from '../../game/shop'
import type { RoomId } from '../../data/messages'
import { roomName } from '../../data/staff'
import { roomToRead, store, totalUnread } from '../../game/store'
import { currentMission } from '../../game/work'
import { letter } from '../../game/discipline'
import { saveInfo, startNewGame } from '../../game/save'
import { rankName } from '../../game/career'
import StatusChips from '../StatusChips.vue'
import ThoughtBubble from '../ThoughtBubble.vue'
import { desktopReactions } from '../../data/reactions'
import { react, think } from '../../game/reactions'
import { balance } from '../../config/balance'
import { nextPayday } from '../../game/wallet'
import { nextPromotion } from '../../game/promotion'
import { enteredToday, nextContestDay } from '../../game/contest'
import { eligible as capstoneEligible, nextRound, recordFor, roundOn } from '../../game/capstone'
import { rankById } from '../../data/ranks'
import { plainText } from '../../data/plainText'
import { requestClockOut } from '../../game/visits'
import {
  appsFor,
  desktop,
  dismissToast,
  focusedApp,
  isOpen,
  openApp,
  pushToast,
  runShortcut,
  sideBySide,
  switcher,
  switcherCommit,
  taskbarClick,
  winShortcut,
} from '../../os/windows'
import type { AppId } from '../../os/windows'
import { onPath } from '../../game/path'
import { currentWallpaper, pcUi, wallpaperCss } from '../../game/pc'
import { cast } from '../../data/blackCast'
import { appName } from '../../os/appName'
import BossBar from '../BossBar.vue'
import { fight } from '../../game/boss'
import { bossSprite } from '../../game/hellArt'
import { artUrl } from '../../game/sceneArt'
import DesktopDecor from './DesktopDecor.vue'
import TodoWidget from './TodoWidget.vue'

/** The Mongo shell brings a query engine: loaded the first time it opens. */
const MongoApp = defineAsyncComponent(() => import('../apps/MongoApp.vue'))
const DuckApp = defineAsyncComponent(() => import('../apps/DuckApp.vue'))
const PythonApp = defineAsyncComponent(() => import('../apps/PythonApp.vue'))
const SwTestApp = defineAsyncComponent(() => import('../apps/SwTestApp.vue'))
const SparkApp = defineAsyncComponent(() => import('../apps/SparkApp.vue'))
const AirflowApp = defineAsyncComponent(() => import('../apps/AirflowApp.vue'))
const DockerApp = defineAsyncComponent(() => import('../apps/DockerApp.vue'))
const KubeApp = defineAsyncComponent(() => import('../apps/KubeApp.vue'))
const SpcApp = defineAsyncComponent(() => import('../apps/SpcApp.vue'))
const HdfsApp = defineAsyncComponent(() => import('../apps/HdfsApp.vue'))
const ApiApp = defineAsyncComponent(() => import('../apps/ApiApp.vue'))
const GroupwareApp = defineAsyncComponent(() => import('../apps/GroupwareApp.vue'))
const IssueApp = defineAsyncComponent(() => import('../apps/IssueApp.vue'))
const CloudConsoleApp = defineAsyncComponent(() => import('../apps/CloudConsoleApp.vue'))
const ErdApp = defineAsyncComponent(() => import('../apps/ErdApp.vue'))
const DocsApp = defineAsyncComponent(() => import('../apps/DocsApp.vue'))
const GitApp = defineAsyncComponent(() => import('../apps/GitApp.vue'))
const ServerApp = defineAsyncComponent(() => import('../apps/ServerApp.vue'))
const TeamApp = defineAsyncComponent(() => import('../apps/TeamApp.vue'))

const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ standUp: [] }>()

const area = ref<HTMLDivElement>()
const selected = ref<AppId | null>(null)
let observer: ResizeObserver | null = null

/** Alt+` · Alt+W · Alt+M · Alt+Enter · Alt+D: before the terminal or an editor sees the key. */
function onShortcut(e: KeyboardEvent) {
  if (!props.active || !desktop.loggedIn) return
  const action = winShortcut(e)
  if (!action) return
  e.preventDefault()
  e.stopPropagation()
  if (!e.repeat || action.startsWith('switch')) runShortcut(action)
}
function onAltUp(e: KeyboardEvent) {
  if (e.key === 'Alt') switcherCommit()
}
const onBlur = () => switcherCommit()

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    desktop.bounds = { w: entry.contentRect.width, h: entry.contentRect.height }
  })
  observer.observe(area.value!)
  window.addEventListener('keydown', onShortcut, true)
  window.addEventListener('keyup', onAltUp, true)
  window.addEventListener('blur', onBlur)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', onShortcut, true)
  window.removeEventListener('keyup', onAltUp, true)
  window.removeEventListener('blur', onBlur)
})

const apps = computed(() => appsFor(store.career.rank, onPath('founder')))

/** More apps than fit (from 미들 on): the wheel moves the bar, its edge fades, and the app in front is kept in view. */
const pinned = ref<HTMLElement | null>(null)
const pinnedMore = ref(false)
function measurePinned() {
  const el = pinned.value
  pinnedMore.value = !!el && el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}
let pinnedSize: ResizeObserver | null = null
watch(pinned, (el) => {
  pinnedSize?.disconnect()
  if (!el || typeof ResizeObserver === 'undefined') return
  pinnedSize = new ResizeObserver(measurePinned)
  pinnedSize.observe(el)
})
onBeforeUnmount(() => pinnedSize?.disconnect())
function scrollPinned(e: WheelEvent) {
  if (pinned.value) pinned.value.scrollLeft += e.deltaY || e.deltaX
}
watch(
  () => [apps.value.length, focusedApp.value] as const,
  async () => {
    await nextTick()
    pinned.value?.querySelector('.focused')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    measurePinned()
  },
  { immediate: true, flush: 'post' },
)

const clockText = computed(() => {
  const h = Math.floor(store.clock / 60)
  const m = store.clock % 60
  return `${h < 12 ? '오전' : '오후'} ${String(h % 12 || 12)}:${String(m).padStart(2, '0')}`
})
const savedTitle = computed(() =>
  saveInfo.savedAt ? `자동 저장됨 ${new Date(saveInfo.savedAt).toLocaleTimeString('ko-KR')}` : '',
)
const unread = computed(() => totalUnread())

// New boss messages pop up as notifications unless that chat is already in front.
watch(
  () => store.messages.length,
  (count, before) => {
    if (!props.active) return
    for (const msg of store.messages.slice(before, count)) {
      if (msg.mine || msg.system) continue
      const reading = focusedApp.value === 'messenger' && desktop.messengerRoom === msg.from
      if (!reading) pushToast(msg.from, plainText(msg.text))
    }
  },
)

function openToast(id: number, from: RoomId) {
  desktop.messengerRoom = from
  openApp('messenger')
  dismissToast(id)
}

function openFromBell() {
  const room = roomToRead(currentMission.value?.from)
  if (room) desktop.messengerRoom = room
  openApp('messenger')
}

function confirmNewGame() {
  if (confirm('지금까지의 진행 상황이 모두 사라지고 첫 출근부터 다시 시작해요. 계속할까요?')) {
    startNewGame()
  }
}

/** Clock out — unless someone stops you on the way out. */
function goHome() {
  desktop.startOpen = false
  requestClockOut()
}

function leaveDesk() {
  desktop.startOpen = false
  emit('standUp')
}

function clickDesktop() {
  selected.value = null
  desktop.startOpen = false
  menu.value = null
  calendarOpen.value = false
}

// ── Little desktop things ──
const areaWidth = ref(1200)
function pokeWallpaper(e: MouseEvent) {
  areaWidth.value = area.value?.clientWidth ?? 1200
  react('desktop', 'wallpaper', desktopReactions, e, area.value)
}

/** The wallpaper (data/pcItems.ts, game/pc.ts): the four that come with the PC, or one bought. */
const wallpaper = computed(() => currentWallpaper())
/** During a boss fight (game/boss.ts) the boss takes the desktop over. */
const bossArt = computed(() => artUrl(fight.value?.boss.art))
/** One without a picture yet stands on it. */
const bossFigure = computed(() => {
  const staff = bossArt.value ? undefined : fight.value?.boss.staff
  return staff && bossSprite(staff, 'angry')
})
/** The hell company's PC comes with its own wallpaper in place of the 다티부스 스카이. */
const hellSky = computed(() => cast.black && wallpaper.value.id === 'sky')
const wallpaperBg = computed(() => {
  if (bossArt.value) return `url(${bossArt.value}) 70% 20% / cover`
  const sky =
    'radial-gradient(900px 480px at 78% 112%, #d3123f 0%, transparent 65%), linear-gradient(165deg, #14060b 0%, #4a0a1b 100%)'
  if (bossFigure.value) return `url(${bossFigure.value}) 86% 100% / auto 92% no-repeat, ${sky}`
  if (hellSky.value) return sky
  return wallpaperCss(wallpaper.value)
})
const darkWallpaper = computed(() => !!bossArt.value || !!bossFigure.value || hellSky.value || !!wallpaper.value.dark)

/** Right-click menu on the empty desktop. */
const menu = ref<{ x: number; y: number } | null>(null)
const refreshing = ref(false)
function openMenu(e: MouseEvent) {
  const box = area.value!.getBoundingClientRect()
  areaWidth.value = box.width
  menu.value = {
    x: Math.min(e.clientX - box.left, box.width - 200),
    y: Math.min(e.clientY - box.top, box.height - 200),
  }
  calendarOpen.value = false
}
function menuAction(action: 'refresh' | 'wallpaper' | 'stickers' | 'arrange' | 'about') {
  const at = menu.value ?? { x: 200, y: 200 }
  menu.value = null
  if (action === 'refresh') {
    refreshing.value = true
    setTimeout(() => (refreshing.value = false), 300)
    think('새로 고침했다. 습관처럼 누르게 된다.', at.x, at.y)
  } else if (action === 'wallpaper' || action === 'stickers') {
    pcUi.panel = action
  } else if (action === 'arrange') {
    think('아이콘은 이미 반듯하다. 내 책상과 달리.', at.x, at.y)
  } else {
    think(
      `${cast.black ? 'Helltivus' : 'Dativus'} OS 2.6 · 가동 ${store.career.day}일째 · 사용자 ${rankName.value}`,
      at.x,
      at.y,
    )
  }
}

/** Taskbar clock → a tiny calendar of what's coming. */
const calendarOpen = ref(false)
const upcoming = computed(() => {
  const day = store.career.day
  const pay = nextPayday()
  const review = Math.ceil(day / balance.review.everyDays) * balance.review.everyDays
  const items: { day: number; icon: IconName; label: string; note: string }[] = [
    { day: pay, icon: 'wallet', label: '주급날', note: pay === day ? '오늘 퇴근 때' : '' },
    { day: review, icon: 'note', label: '분기 연봉 평가', note: store.review.due ? '오늘!' : '' },
  ]
  const contestDay = nextContestDay(day)
  const contestDone = contestDay === day && enteredToday()
  items.push({
    day: contestDone ? nextContestDay(day + 1) : contestDay,
    icon: 'trophy',
    label: '사내 코딩 대회',
    note: contestDay === day && !contestDone ? '오늘!' : '',
  })
  if (capstoneEligible()) {
    const open = roundOn(day)
    if (open !== null && !recordFor(open))
      items.push({
        day: open + balance.capstone.days - 1,
        icon: 'crane',
        label: '캡스톤 대회 제출 마감',
        note: '진행 중',
      })
    else items.push({ day: nextRound(open !== null ? day + 1 : day), icon: 'crane', label: '캡스톤 대회', note: '' })
  }
  const promo = nextPromotion.value
  if (store.promotion.stage)
    items.push({ day, icon: 'cap', label: `${rankById[promo!.to].name} 진급 심사`, note: '진행 중' })
  else if (promo && store.promotion.nextTryDay > day)
    items.push({ day: store.promotion.nextTryDay, icon: 'cap', label: '진급 재도전 가능', note: '' })
  return items.sort((a, b) => a.day - b.day)
})
const appDesc: Record<string, string> = {
  portal: '오늘 업무 · 상사 관계 · 급여를 한눈에',
  messenger: '팀장님, 실장님과의 대화',
  terminal: 'git과 셸 명령어',
  editor: '파일 열어서 코드 고치기',
  directory: '조직도 · 누가 무슨 일을 하는지',
  wiki: '사내 문서: Git · SQL 기초',
  archive: '지난 업무 다시 풀어 보기',
  sql: '회사 DB에 쿼리 날리기',
  kafka: 'Kafka 토픽 · 컨슈머 그룹 · 오프셋 리셋 (웹 콘솔과 kafka-*.sh)',
  redis: '캐시 서버의 키 둘러보기 · redis-cli',
  mongo: '문서 DB 컬렉션 둘러보기 · mongosh',
  duck: '파일째 SQL 로 분석하기 (DuckDB)',
  stuck: '처음 풀 때 오래 걸리거나 도움이 많이 필요했던 단계',
  pair: '내 프로젝트에 대해 AI 에게 묻기 · AI 키 설정',
  console: 'S3 버킷 · IAM 권한 · 비용 (aws 명령과 같은 엔진)',
}
</script>

<template>
  <div class="desktop">
    <BossBar />
    <div
      ref="area"
      class="area"
      :class="{ dark: darkWallpaper }"
      :style="wallpaperBg ? { background: wallpaperBg } : undefined"
      @pointerdown.self="clickDesktop"
      @contextmenu.self.prevent="openMenu"
    >
      <div
        v-if="!wallpaper.image && !bossArt && !bossFigure"
        class="wallpaper"
        aria-hidden="true"
        @click="pokeWallpaper"
      >
        <span class="wp-logo">{{ cast.black ? 'HELLTIVUS' : 'DATIVUS' }}</span>
        <span class="wp-tag">{{ cast.black ? 'DEADLINE · DATA · DOOM' : 'AI · DATA · TRUST' }}</span>
      </div>

      <ul class="icons" :class="{ refreshing }" @pointerdown.self="clickDesktop" @contextmenu.self.prevent="openMenu">
        <li v-for="app in apps" :key="app.id">
          <button
            :class="['icon', { selected: selected === app.id }]"
            :title="`${appName(app)} — ${appDesc[app.id] ?? ''} (더블클릭으로 열기)`"
            @click="selected = app.id"
            @dblclick="openApp(app.id)"
            @keydown.enter="openApp(app.id)"
          >
            <AppIcon :app="app.id" :size="52" />
            <span class="label">{{ appName(app) }}</span>
          </button>
        </li>
      </ul>

      <TodoWidget @leave="goHome" />
      <DesktopDecor :area="area" />

      <AppWindow v-for="win in desktop.windows" v-show="!win.minimized" :key="win.app" :win="win">
        <PortalApp v-if="win.app === 'portal'" />
        <MessengerApp v-else-if="win.app === 'messenger'" :active="active && focusedApp === 'messenger'" />
        <TerminalApp v-else-if="win.app === 'terminal'" :active="active && focusedApp === 'terminal'" />
        <EditorPane v-else-if="win.app === 'editor'" :active="active && focusedApp === 'editor'" />
        <WikiPane v-else-if="win.app === 'wiki'" />
        <ArchiveApp v-else-if="win.app === 'archive'" :active="active && focusedApp === 'archive'" />
        <SqlApp v-else-if="win.app === 'sql'" />
        <DirectoryApp v-else-if="win.app === 'directory'" />
        <KafkaApp v-else-if="win.app === 'kafka'" :active="active && !win.minimized" />
        <RedisApp v-else-if="win.app === 'redis'" :active="active && focusedApp === 'redis'" />
        <MongoApp v-else-if="win.app === 'mongo'" :active="active && focusedApp === 'mongo'" />
        <DuckApp v-else-if="win.app === 'duck'" :active="active && focusedApp === 'duck'" />
        <PythonApp v-else-if="win.app === 'python'" :active="active && focusedApp === 'python'" />
        <SwTestApp v-else-if="win.app === 'swtest'" :active="active && focusedApp === 'swtest'" />
        <SparkApp v-else-if="win.app === 'spark'" :active="active && focusedApp === 'spark'" />
        <AirflowApp v-else-if="win.app === 'airflow'" :active="active && focusedApp === 'airflow'" />
        <DockerApp v-else-if="win.app === 'docker'" :active="active && focusedApp === 'docker'" />
        <KubeApp v-else-if="win.app === 'kube'" :active="active && focusedApp === 'kube'" />
        <SpcApp v-else-if="win.app === 'spc'" :active="active && focusedApp === 'spc'" />
        <HdfsApp v-else-if="win.app === 'hdfs'" :active="active && focusedApp === 'hdfs'" />
        <CloudConsoleApp v-else-if="win.app === 'console'" :active="active && focusedApp === 'console'" />
        <ErdApp v-else-if="win.app === 'erd'" :active="active && focusedApp === 'erd'" />
        <DocsApp v-else-if="win.app === 'docs'" :active="active && focusedApp === 'docs'" />
        <ApiApp v-else-if="win.app === 'api'" />
        <GroupwareApp v-else-if="win.app === 'groupware'" />
        <IssueApp v-else-if="win.app === 'tickets'" />
        <GitApp v-else-if="win.app === 'git'" :active="active && focusedApp === 'git'" />
        <ServerApp v-else-if="win.app === 'server'" :active="active && focusedApp === 'server'" />
        <TeamApp v-else-if="win.app === 'team'" />
        <CloudApp v-else-if="win.app === 'cloud'" />
        <ShopApp v-else-if="win.app === 'shop'" />
        <StockApp v-else-if="win.app === 'stock'" />
        <TeachApp v-else-if="win.app === 'teach'" />
        <CaseApp v-else-if="win.app === 'case'" />
        <StuckApp v-else-if="win.app === 'stuck'" />
        <MusicApp v-else-if="win.app === 'music'" :active="active && !win.minimized" />
        <NotesApp v-else-if="win.app === 'notes'" />
        <PairApp v-else-if="win.app === 'pair'" />
      </AppWindow>

      <TransitionGroup v-show="!letter.open" name="toast" tag="div" class="toasts">
        <button v-for="t in desktop.toasts" :key="t.id" class="toast" @click="openToast(t.id, t.from)">
          <span :class="['avatar', t.from]"><PersonAvatar :id="t.from" size="100%" /></span>
          <span class="toast-text">
            <strong>{{ roomName(t.from) }}</strong>
            <span>{{ t.text }}</span>
          </span>
        </button>
      </TransitionGroup>

      <div v-if="menu" class="ctx" :style="{ left: `${menu.x}px`, top: `${menu.y}px` }" role="menu">
        <button role="menuitem" @click="menuAction('refresh')">↻ 새로 고침</button>
        <button role="menuitem" @click="menuAction('arrange')">▦ 아이콘 정렬</button>
        <button role="menuitem" @click="menuAction('wallpaper')"><GameIcon name="image" /> 배경화면 바꾸기</button>
        <button role="menuitem" @click="menuAction('stickers')"><GameIcon name="pin" /> 스티커 붙이기</button>
        <hr />
        <button role="menuitem" @click="menuAction('about')">ⓘ 이 PC 정보</button>
      </div>

      <Transition name="start">
        <div v-if="calendarOpen" class="calendar">
          <p class="cal-head">
            <strong>Day {{ store.career.day }}</strong> <span>{{ clockText }}</span>
          </p>
          <ul>
            <li v-for="u in upcoming" :key="u.label">
              <span class="cal-day">{{ u.day === store.career.day ? '오늘' : `D-${u.day - store.career.day}` }}</span>
              <span><GameIcon :name="u.icon" /> {{ u.label }}</span>
              <small v-if="u.note">{{ u.note }}</small>
            </li>
          </ul>
          <p class="cal-foot">출근 {{ balance.workStart / 60 }}:00 · 퇴근 {{ balance.workEnd / 60 }}:00</p>
        </div>
      </Transition>

      <ThoughtBubble :width="areaWidth" />

      <div v-if="switcher.open" class="switcher" role="listbox" aria-label="창 전환">
        <div
          v-for="(app, i) in switcher.list"
          :key="app"
          :class="['sw-item', { on: i === switcher.index }]"
          role="option"
          :aria-selected="i === switcher.index"
        >
          <AppIcon :app="app" :size="44" />
          <span>{{ appName(apps.find((a) => a.id === app) ?? { id: app, name: app }) }}</span>
        </div>
        <p class="sw-tip">Alt 를 누른 채 ` 로 넘기기 · Shift 는 거꾸로</p>
      </div>

      <Transition name="start">
        <div v-if="desktop.startOpen" class="start-menu">
          <div class="profile">
            <span class="me"><GameIcon name="user" :size="22" /></span>
            <div>
              <strong>{{ rankName }}</strong>
              <span>{{ store.career.rank }}@dativus.example · Day {{ store.career.day }}</span>
            </div>
          </div>
          <p class="section">앱</p>
          <div class="start-apps">
            <button v-for="app in apps" :key="app.id" @click="openApp(app.id)">
              <AppIcon :app="app.id" :size="40" />
              <span>{{ appName(app) }}</span>
            </button>
          </div>
          <p class="section">단축키</p>
          <ul class="keys">
            <li><kbd>Alt</kbd>+<kbd>`</kbd> 창 전환 (Alt+Tab 대신)</li>
            <li><kbd>Alt</kbd>+<kbd>W</kbd> 창 닫기 (Alt+F4 대신)</li>
            <li><kbd>Alt</kbd>+<kbd>M</kbd> 내리기 · <kbd>Alt</kbd>+<kbd>Enter</kbd> 크게</li>
            <li><kbd>Alt</kbd>+<kbd>D</kbd> 모두 내리고 바탕화면</li>
          </ul>
          <div class="start-foot">
            <button class="danger" @click="confirmNewGame">새로 시작</button>
            <template v-if="store.home.at">
              <button class="primary" @click="leaveDesk">노트북 덮기</button>
            </template>
            <template v-else>
              <button @click="leaveDesk">자리로</button>
              <button class="primary" @click="goHome">퇴근하기</button>
            </template>
          </div>
        </div>
      </Transition>
    </div>

    <footer class="taskbar">
      <button
        :class="['start', { on: desktop.startOpen }]"
        title="시작"
        @click="desktop.startOpen = !desktop.startOpen"
      >
        <LogoMark :size="38" />
      </button>
      <div
        ref="pinned"
        class="pinned"
        :class="{ more: pinnedMore }"
        @wheel.prevent="scrollPinned"
        @scroll="measurePinned"
      >
        <button
          v-for="app in apps"
          :key="app.id"
          :class="['task', { open: isOpen(app.id), focused: focusedApp === app.id }]"
          :title="appName(app)"
          @click="taskbarClick(app.id)"
        >
          <AppIcon :app="app.id" :size="30" />
          <span class="indicator" />
        </button>
      </div>
      <span class="spacer" />
      <button
        v-if="hasSideBySide"
        class="tray split"
        title="맨 앞 창 두 개를 나란히 (듀얼 모니터)"
        @click="sideBySide()"
      >
        <GameIcon name="columns" :size="20" /> 나란히
      </button>
      <button class="tray bell" title="알림" @click="openFromBell">
        <GameIcon name="bell" :size="20" /><span v-if="unread > 0" class="bell-count">{{
          unread > 99 ? '99+' : unread
        }}</span>
      </button>
      <StatusChips class="tray-status" />
      <button
        class="tray clock"
        :class="{ on: calendarOpen }"
        :title="savedTitle"
        @click="((calendarOpen = !calendarOpen), (menu = null), (desktop.startOpen = false))"
      >
        <span>{{ clockText }}</span>
        <small>Day {{ store.career.day }}</small>
      </button>
      <button v-if="store.home.at" class="tray leave" title="노트북 덮기" @click="leaveDesk">
        <GameIcon name="laptop" /> 덮기
      </button>
      <button v-else class="tray leave" title="자리에서 일어나기" @click="leaveDesk">
        <GameIcon name="chair" /> 자리로
      </button>
    </footer>
  </div>
</template>

<style scoped>
.switcher {
  position: absolute;
  left: 50%;
  top: 40%;
  transform: translate(-50%, -50%);
  z-index: 100000;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  max-width: 80%;
  padding: 16px 16px 10px;
  background: rgba(18, 20, 23, 0.92);
  border: 1px solid #8fcdf0;
  border-radius: 12px;
}
.sw-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 96px;
  padding: 10px 6px;
  border: 2px solid transparent;
  border-radius: 8px;
  color: #ffffff;
  font-size: 12px;
  text-align: center;
}
.sw-item.on {
  border-color: #8fcdf0;
  background: rgba(143, 205, 240, 0.16);
}
.sw-tip {
  flex-basis: 100%;
  margin: 4px 0 0;
  color: #9aa3ad;
  font-size: 11px;
  text-align: center;
}
.keys {
  list-style: none;
  margin: 0 0 8px;
  padding: 0 14px;
  font-size: 12px;
  color: #4a525c;
  line-height: 1.8;
}
.keys kbd {
  padding: 0 4px;
  border: 1px solid #c9d1d9;
  border-radius: 3px;
  background: #f4f7fa;
  font-family: inherit;
  font-size: 11px;
}

.desktop {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.area {
  position: relative;
  /* Windows stack only among themselves: never above a visit, a scene or the office behind. */
  isolation: isolate;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background:
    radial-gradient(1200px 600px at 85% 110%, rgba(47, 143, 208, 0.35), transparent 60%),
    radial-gradient(900px 500px at 10% -10%, rgba(255, 255, 255, 0.9), transparent 60%),
    linear-gradient(160deg, #d9efff 0%, #bfe3fa 45%, #9fd2f3 100%);
}
.wallpaper {
  position: absolute;
  right: 48px;
  bottom: 40px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  cursor: default;
  user-select: none;
}
.area.dark .wp-logo,
.area.dark .wp-tag {
  color: rgba(255, 255, 255, 0.1);
}
.area.dark .label {
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}
.icons.refreshing {
  opacity: 0;
}
.icons {
  transition: opacity 0.12s;
}
.ctx {
  position: absolute;
  z-index: 40;
  display: flex;
  flex-direction: column;
  min-width: 180px;
  padding: 6px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 32px rgba(14, 18, 23, 0.2);
}
.ctx button {
  padding: 7px 10px;
  border: 0;
  border-radius: 7px;
  background: none;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.ctx button:hover {
  background: var(--sky-soft);
}
.ctx hr {
  width: 100%;
  margin: 4px 0;
  border: 0;
  border-top: 1px solid var(--line);
}
.calendar {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 40;
  width: 280px;
  padding: 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.97);
  backdrop-filter: blur(14px);
  box-shadow: 0 16px 40px rgba(14, 18, 23, 0.22);
  font-size: 13px;
}
.cal-head {
  display: flex;
  justify-content: space-between;
  margin: 0 0 10px;
  font-size: 15px;
}
.cal-head span {
  color: var(--muted);
  font-size: 13px;
}
.calendar ul {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.calendar li {
  display: flex;
  align-items: center;
  gap: 8px;
}
.cal-day {
  min-width: 44px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--sky-soft);
  font-size: 12px;
  font-weight: 700;
  text-align: center;
}
.calendar small {
  margin-left: auto;
  color: var(--sky-strong);
  font-weight: 600;
}
.cal-foot {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--faint);
}
.wp-logo {
  font-size: 64px;
  font-weight: 800;
  letter-spacing: 10px;
  color: rgba(17, 20, 24, 0.08);
}
.wp-tag {
  font-size: 14px;
  letter-spacing: 6px;
  color: rgba(17, 20, 24, 0.12);
}

.icons {
  position: absolute;
  top: 16px;
  left: 12px;
  bottom: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 6px;
}
.icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 92px;
  padding: 8px 4px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: none;
  cursor: default;
}
.icon:hover {
  background: rgba(255, 255, 255, 0.35);
}
.icon.selected {
  background: rgba(255, 255, 255, 0.55);
  border-color: rgba(255, 255, 255, 0.8);
}
.label {
  font-size: 12px;
  font-weight: 600;
  color: #0f1a24;
  text-align: center;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.8);
}

/* Toasts */
.toasts {
  position: absolute;
  right: 16px;
  bottom: 16px;
  z-index: 9500;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 340px;
}
.toast {
  display: flex;
  gap: 12px;
  padding: 14px;
  border: 1px solid rgba(17, 20, 24, 0.08);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  box-shadow: 0 12px 32px rgba(17, 20, 24, 0.18);
  text-align: left;
  cursor: pointer;
}
.toast-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  font-size: 13px;
}
.toast-text span {
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 5;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 18px;
}
.avatar.angel {
  background: var(--angel-soft);
}
.avatar.devil {
  background: var(--devil-soft);
}
.toast-enter-active,
.toast-leave-active {
  transition: all 0.25s ease;
}
.toast-enter-from {
  opacity: 0;
  transform: translateX(30px);
}
.toast-leave-to {
  opacity: 0;
  transform: translateX(30px);
}

/* Start menu */
.start-menu {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 9000;
  display: flex;
  flex-direction: column;
  width: 380px;
  /* From senior on there are more apps than fit: they scroll, the header and 퇴근하기 stay. */
  max-height: calc(100% - 24px);
  padding: 18px;
  border: 1px solid rgba(17, 20, 24, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(14px);
  box-shadow: 0 18px 48px rgba(17, 20, 24, 0.22);
}
.start-enter-active,
.start-leave-active {
  transition: all 0.18s ease;
}
.start-enter-from,
.start-leave-to {
  opacity: 0;
  transform: translateY(12px);
}
.profile {
  display: flex;
  align-items: center;
  gap: 12px;
}
.profile div {
  display: flex;
  flex-direction: column;
}
.profile strong {
  font-size: 15px;
}
.profile span {
  font-size: 12px;
  color: var(--muted);
}
.me {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--sky-soft);
  font-size: 22px;
}
.section {
  margin: 16px 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.start-apps {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  min-height: 120px;
  overflow-y: auto;
}
.start-apps button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 4px;
  border: 0;
  border-radius: 10px;
  background: none;
  font-size: 12px;
  cursor: pointer;
}
.start-apps button:hover {
  background: var(--sky-soft);
}
.start-foot {
  display: flex;
  gap: 6px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}
.start-foot button {
  padding: 8px 14px;
  border: 0;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.start-foot .primary {
  background: var(--accent);
  color: #fff;
}
.start-foot .danger {
  margin-right: auto;
  background: none;
  color: var(--devil);
}
.start-foot button:not(.primary):not(.danger) {
  background: var(--surface-2);
}
.start-foot .danger:hover {
  background: var(--devil-soft);
}

/* Taskbar */
.taskbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 52px;
  padding: 0 10px;
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(16px);
  border-top: 1px solid rgba(17, 20, 24, 0.08);
}
.start {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font-weight: 800;
  cursor: pointer;
}
.start.on,
.start:hover {
  background: #2b3036;
}
.pinned {
  display: flex;
  gap: 2px;
  margin-left: 6px;
  /* Many apps scroll here instead of pushing the clock off the bar. */
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.pinned.more {
  mask-image: linear-gradient(to right, #000 calc(100% - 48px), transparent);
}
.task {
  flex: none;
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 10px;
  background: none;
  cursor: pointer;
}
.task:hover {
  background: rgba(17, 20, 24, 0.06);
}
.task.focused {
  background: rgba(17, 20, 24, 0.08);
}
.indicator {
  position: absolute;
  bottom: 2px;
  width: 0;
  height: 3px;
  border-radius: 2px;
  background: var(--sky-strong);
  transition: width 0.15s;
}
.task.open .indicator {
  width: 6px;
}
.task.focused .indicator {
  width: 16px;
}
.spacer {
  flex: 1;
}
.tray-status {
  flex-wrap: nowrap;
  margin-right: 4px;
}
.tray {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: none;
  font-size: 13px;
  cursor: pointer;
}
.tray:hover {
  background: rgba(17, 20, 24, 0.06);
}
.split {
  white-space: nowrap;
}
.bell {
  position: relative;
  font-size: 16px;
}
.bell-count {
  position: absolute;
  top: 2px;
  right: 2px;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--devil);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
}
.clock {
  flex-direction: column;
  justify-content: center;
  gap: 0;
  line-height: 1.2;
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex: none;
}
.clock.on {
  background: var(--sky-soft);
}
.clock small {
  font-size: 11px;
  color: var(--muted);
}
.leave {
  font-weight: 600;
  white-space: nowrap;
  flex: none;
}
</style>
