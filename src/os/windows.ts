import { computed, reactive } from 'vue'
import type { IconName } from '../data/icons'
import type { RoomId } from '../data/messages'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'

export type AppId =
  | 'portal'
  | 'messenger'
  | 'terminal'
  | 'editor'
  | 'wiki'
  | 'archive'
  | 'sql'
  | 'directory'
  | 'kafka'
  | 'redis'
  | 'mongo'
  | 'duck'
  | 'python'
  | 'swtest'
  | 'spark'
  | 'airflow'
  | 'docker'
  | 'kube'
  | 'spc'
  | 'hdfs'
  | 'console'
  | 'erd'
  | 'docs'
  | 'api'
  | 'groupware'
  | 'tickets'
  | 'git'
  | 'server'
  | 'cloud'
  | 'shop'
  | 'stock'
  | 'notes'
  | 'pair'
  | 'team'
  | 'music'
  | 'case'
  | 'teach'
  | 'stuck'

export interface AppMeta {
  id: AppId
  name: string
  glyph: string
  /** A drawn icon in place of the glyph. */
  icon?: IconName
  tile: string
  ink: string
  w: number
  h: number
  /** Installed on the PC from this rank on. */
  minRank?: RankId
  /** Only on the founder path (the founder's own PC). */
  founder?: boolean
}

/** Apps installed on the company PC, in taskbar order. */
export const apps: AppMeta[] = [
  { id: 'portal', name: '다티부스 포털', glyph: 'D', tile: '#121417', ink: '#8fcdf0', w: 760, h: 540 },
  { id: 'messenger', name: '메신저', glyph: '', icon: 'chat', tile: '#8fcdf0', ink: '#121417', w: 720, h: 520 },
  { id: 'terminal', name: '터미널', glyph: '>_', tile: '#0e1217', ink: '#8fcdf0', w: 780, h: 470 },
  { id: 'editor', name: '코드', glyph: '</>', tile: '#2f8fd0', ink: '#ffffff', w: 780, h: 540 },
  { id: 'wiki', name: '사내 위키', glyph: '', icon: 'book', tile: '#ffffff', ink: '#121417', w: 900, h: 620 },
  { id: 'archive', name: '업무 기록실', glyph: '', icon: 'folder', tile: '#fbf1d6', ink: '#121417', w: 940, h: 600 },
  {
    id: 'groupware',
    name: '그룹웨어',
    glyph: 'GW',
    tile: '#e6f4fc',
    ink: '#121417',
    w: 860,
    h: 560,
  },
  {
    id: 'tickets',
    name: '이슈 트래커',
    glyph: 'DTV',
    tile: '#ffffff',
    ink: '#1d6fa5',
    w: 960,
    h: 580,
  },
  {
    id: 'directory',
    name: '사내 주소록',
    glyph: '',
    icon: 'people',
    tile: '#f6ecf5',
    ink: '#121417',
    w: 900,
    h: 600,
  },
  { id: 'sql', name: 'DB 클라이언트', glyph: 'DB', tile: '#e4f2fb', ink: '#1d6fa5', w: 860, h: 560 },
  {
    id: 'kafka',
    name: 'Kafka',
    glyph: '',
    icon: 'stream',
    tile: '#121417',
    ink: '#8fcdf0',
    w: 1080,
    h: 640,
    minRank: 'senior',
  },
  {
    id: 'redis',
    name: 'Redis 콘솔',
    glyph: '',
    icon: 'layers',
    tile: '#e4f2fb',
    ink: '#111418',
    w: 900,
    h: 560,
    minRank: 'junior',
  },
  {
    id: 'mongo',
    name: 'Mongo 셸',
    glyph: '{ }',
    tile: '#111418',
    ink: '#8fcdf0',
    w: 920,
    h: 580,
    minRank: 'junior',
  },
  {
    id: 'duck',
    name: '분석 SQL',
    glyph: '',
    icon: 'chart',
    tile: '#8fcdf0',
    ink: '#111418',
    w: 1060,
    h: 620,
    minRank: 'junior',
  },
  {
    id: 'python',
    name: 'Python',
    glyph: 'Py',
    tile: '#e4f2fb',
    ink: '#111418',
    w: 1000,
    h: 620,
    minRank: 'mid',
  },
  {
    id: 'spark',
    name: 'Spark UI',
    glyph: 'Sp',
    tile: '#e4f2fb',
    ink: '#111418',
    w: 1000,
    h: 600,
    minRank: 'mid',
  },
  {
    id: 'airflow',
    name: 'Airflow',
    glyph: 'Af',
    tile: '#121417',
    ink: '#8fcdf0',
    w: 1080,
    h: 620,
    minRank: 'senior',
  },
  {
    id: 'docker',
    name: 'Docker',
    glyph: 'Dk',
    tile: '#121417',
    ink: '#8fcdf0',
    w: 1120,
    h: 660,
    minRank: 'mid',
  },
  {
    id: 'kube',
    name: 'Kubernetes',
    glyph: 'K8',
    tile: '#121417',
    ink: '#8fcdf0',
    w: 1180,
    h: 680,
    minRank: 'senior',
  },
  {
    id: 'spc',
    name: '공정 관리도',
    glyph: 'SPC',
    tile: '#eaf6fd',
    ink: '#111418',
    w: 1000,
    h: 680,
    minRank: 'senior',
  },
  {
    id: 'hdfs',
    name: 'HDFS',
    glyph: 'HD',
    tile: '#121417',
    ink: '#8fcdf0',
    w: 1180,
    h: 700,
    minRank: 'mid',
  },
  {
    id: 'console',
    name: '클라우드 콘솔',
    glyph: 'S3',
    tile: '#e6f4fc',
    ink: '#121417',
    w: 1180,
    h: 720,
    minRank: 'senior',
  },
  {
    id: 'erd',
    name: 'ERD 편집기',
    glyph: 'ERD',
    tile: '#ffffff',
    ink: '#111418',
    w: 1180,
    h: 680,
    minRank: 'junior',
  },
  {
    id: 'docs',
    name: '문서 작업실',
    glyph: 'Doc',
    tile: '#ffffff',
    ink: '#1d6fa5',
    w: 1100,
    h: 640,
    minRank: 'junior',
  },
  {
    id: 'api',
    name: 'API 클라이언트',
    glyph: 'API',
    tile: '#e6f4fc',
    ink: '#121417',
    w: 1100,
    h: 660,
    minRank: 'junior',
  },
  {
    id: 'swtest',
    name: '코딩테스트 연습',
    glyph: 'SW',
    tile: '#121417',
    ink: '#e4f2fb',
    w: 1180,
    h: 640,
  },
  {
    id: 'git',
    name: '소스 제어',
    glyph: 'git',
    tile: '#ffffff',
    ink: '#2f8fd0',
    w: 1040,
    h: 620,
  },
  {
    id: 'server',
    name: '서버 관리',
    glyph: '',
    icon: 'columns',
    tile: '#111418',
    ink: '#8fcdf0',
    w: 1040,
    h: 620,
    minRank: 'junior',
  },
  {
    id: 'team',
    name: '팀 보드',
    glyph: '',
    icon: 'clipboard',
    tile: '#e4f2fb',
    ink: '#121417',
    w: 980,
    h: 600,
    minRank: 'junior',
  },
  { id: 'notes', name: '개발 노트', glyph: '', icon: 'note', tile: '#ffffff', ink: '#121417', w: 980, h: 620 },
  {
    id: 'case',
    name: '사건 수첩',
    glyph: '',
    icon: 'case',
    tile: '#ffffff',
    ink: '#121417',
    w: 720,
    h: 660,
    minRank: 'junior',
  },
  {
    id: 'teach',
    name: '멘토링',
    glyph: '',
    icon: 'teach',
    tile: '#8fcdf0',
    ink: '#121417',
    w: 760,
    h: 660,
    minRank: 'mid',
  },
  { id: 'stuck', name: '막힌 곳', glyph: '', icon: 'pin', tile: '#e4f2fb', ink: '#121417', w: 760, h: 680 },
  { id: 'music', name: '음악', glyph: '', icon: 'music', tile: '#121417', ink: '#8fcdf0', w: 640, h: 640 },
  { id: 'shop', name: '다티몰', glyph: '', icon: 'bag', tile: '#e4f2fb', ink: '#121417', w: 820, h: 580 },
  {
    id: 'stock',
    name: '증권',
    glyph: '',
    icon: 'chart',
    tile: '#121417',
    ink: '#8fcdf0',
    w: 820,
    h: 540,
    minRank: 'junior',
  },
  { id: 'pair', name: 'AI 짝꿍', glyph: 'AI', tile: '#121417', ink: '#8fcdf0', w: 720, h: 560, founder: true },
  { id: 'cloud', name: '클라우드 · 랭킹', glyph: '', icon: 'cloud', tile: '#ffffff', ink: '#2f8fd0', w: 760, h: 560 },
]

/** The apps installed for a rank (some arrive with a promotion). */
export function appsFor(rank: RankId, founder = false): AppMeta[] {
  const at = ranks.findIndex((r) => r.id === rank)
  return apps.filter((a) => (!a.minRank || at >= ranks.findIndex((r) => r.id === a.minRank)) && (!a.founder || founder))
}
export const appMeta = Object.fromEntries(apps.map((a) => [a.id, a])) as Record<AppId, AppMeta>

export interface Win {
  app: AppId
  x: number
  y: number
  w: number
  h: number
  z: number
  minimized: boolean
  maximized: boolean
}

export interface Toast {
  id: number
  from: RoomId
  text: string
}

export const desktop = reactive({
  booted: false,
  loggedIn: false,
  startOpen: false,
  windows: [] as Win[],
  bounds: { w: 1200, h: 700 },
  messengerRoom: 'devil' as RoomId,
  toasts: [] as Toast[],
})

/**
 * Window stacking: 1 … n, the front one highest. Kept small so the desktop's own overlays
 * (notifications 40, start menu 9000) and the game's (visits, scenes) always stay above windows.
 */
function raise(win: Win) {
  const others = desktop.windows.filter((w) => w !== win).sort((a, b) => a.z - b.z)
  others.forEach((w, i) => (w.z = i + 1))
  win.z = others.length + 1
}
let cascade = 0

const findWin = (app: AppId) => desktop.windows.find((w) => w.app === app)

/** The window currently in front, if any. */
export const focusedApp = computed<AppId | null>(() => {
  const visible = desktop.windows.filter((w) => !w.minimized)
  if (!visible.length) return null
  return visible.reduce((a, b) => (a.z > b.z ? a : b)).app
})

export function focusApp(app: AppId) {
  const win = findWin(app)
  if (!win) return
  win.minimized = false
  raise(win)
}

export function openApp(app: AppId) {
  desktop.startOpen = false
  if (findWin(app)) return focusApp(app)
  const meta = appMeta[app]
  const { w: bw, h: bh } = desktop.bounds
  const w = Math.min(meta.w, bw - 40)
  const h = Math.min(meta.h, bh - 40)
  const step = cascade++ % 6
  desktop.windows.push({
    app,
    w,
    h,
    x: Math.max(20, Math.min(140 + step * 34, bw - w - 20)),
    y: Math.max(16, Math.min(28 + step * 28, bh - h - 16)),
    z: Math.max(0, ...desktop.windows.map((w) => w.z)) + 1,
    minimized: false,
    maximized: false,
  })
}

/** Bring an app to the front in the space left below `top` (a panel drawn over the desktop). */
export function openBelow(app: AppId, top: number) {
  openApp(app)
  const win = findWin(app)!
  const { w: bw, h: bh } = desktop.bounds
  win.maximized = false
  win.w = Math.min(980, bw - 40)
  win.h = Math.max(220, bh - top - 16)
  win.x = Math.round((bw - win.w) / 2)
  win.y = Math.min(top, bh - 60)
}

export function closeApp(app: AppId) {
  desktop.windows = desktop.windows.filter((w) => w.app !== app)
}

export function minimizeApp(app: AppId) {
  const win = findWin(app)
  if (win) win.minimized = true
}

export function toggleMaximize(app: AppId) {
  const win = findWin(app)
  if (win) win.maximized = !win.maximized
}

/**
 * The dual monitor (bought at the mall): the two windows in front share the screen, half each.
 * Returns false when fewer than two windows are showing.
 */
export function sideBySide(): boolean {
  const front = desktop.windows
    .filter((w) => !w.minimized)
    .sort((a, b) => b.z - a.z)
    .slice(0, 2)
  if (front.length < 2) return false
  const { w: bw, h: bh } = desktop.bounds
  const gap = 8
  const half = Math.floor((bw - gap * 3) / 2)
  // The one in front goes left.
  front.forEach((win, i) => {
    win.maximized = false
    win.x = gap + i * (half + gap)
    win.y = gap
    win.w = half
    win.h = bh - gap * 2
  })
  return true
}

/** Taskbar click: open, bring to front, or minimize if already in front. */
export function taskbarClick(app: AppId) {
  const win = findWin(app)
  if (!win) return openApp(app)
  if (focusedApp.value === app) minimizeApp(app)
  else focusApp(app)
}

/** Sign out of the PC: every window closes, like a real end of day. */
export function logOut() {
  switcher.open = false
  desktop.loggedIn = false
  desktop.startOpen = false
  desktop.windows = []
  desktop.toasts = []
}

/**
 * 창 전환기 (Alt+\`): the browser keeps Alt+Tab and Alt+F4 for itself, so the PC uses Alt+\` to step
 * through windows, most recent first, and picks the one shown when Alt is let go.
 */
export const switcher = reactive({ open: false, list: [] as AppId[], index: 0 })

/** Windows most recently in front first (minimized ones too: Alt+Tab brings them back). */
export function recentWindows(): AppId[] {
  return [...desktop.windows].sort((a, b) => b.z - a.z).map((w) => w.app)
}

/** One press of Alt+\` (back = with Shift). */
export function switcherStep(back = false) {
  if (!switcher.open) {
    const list = recentWindows()
    if (list.length < 2) {
      if (list[0]) focusApp(list[0])
      return
    }
    switcher.list = list
    switcher.index = 0
    switcher.open = true
  }
  const n = switcher.list.length
  switcher.index = (switcher.index + (back ? -1 : 1) + n) % n
}

/** Alt let go: the chosen window comes to the front. */
export function switcherCommit() {
  if (!switcher.open) return
  const app = switcher.list[switcher.index]
  switcher.open = false
  if (app) focusApp(app)
}

export type WinShortcut = 'switch' | 'switch-back' | 'close' | 'minimize' | 'maximize' | 'desktop'

/** PC shortcuts (Alt + a key the browser leaves alone), by physical key so they work in any layout. */
export function winShortcut(e: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'code'>) {
  if (!e.altKey || e.ctrlKey || e.metaKey) return null
  const map: Record<string, WinShortcut> = {
    Backquote: e.shiftKey ? 'switch-back' : 'switch',
    KeyW: 'close',
    KeyM: 'minimize',
    Enter: 'maximize',
    KeyD: 'desktop',
  }
  return map[e.code] ?? null
}

/** Do a shortcut; false when there was nothing to do it to. */
export function runShortcut(action: WinShortcut): boolean {
  const front = focusedApp.value
  switch (action) {
    case 'switch':
    case 'switch-back':
      if (!desktop.windows.length) return false
      switcherStep(action === 'switch-back')
      return true
    case 'close':
      if (!front) return false
      closeApp(front)
      return true
    case 'minimize':
      if (!front) return false
      minimizeApp(front)
      return true
    case 'maximize':
      if (!front) return false
      toggleMaximize(front)
      return true
    case 'desktop':
      for (const w of desktop.windows) w.minimized = true
      return desktop.windows.length > 0
  }
}

export function isOpen(app: AppId) {
  return !!findWin(app)
}

let toastId = 0
export function pushToast(from: RoomId, text: string) {
  const id = ++toastId
  desktop.toasts.push({ id, from, text })
  if (desktop.toasts.length > 3) desktop.toasts.shift()
  // Long messages stay longer: about as long as they take to read.
  setTimeout(() => dismissToast(id), Math.min(14_000, 5_000 + text.length * 60))
}

export function dismissToast(id: number) {
  desktop.toasts = desktop.toasts.filter((t) => t.id !== id)
}
