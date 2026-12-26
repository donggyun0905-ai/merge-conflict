import { mainDisk } from '../terminal/fs'
import { mainDb } from '../sql/db'
import { logCommand } from '../terminal/workspace'
import type { CommandRecord, Workspace } from '../terminal/workspace'
import { openInEditor, store } from './store'
import { checkWork } from './work'
import { checkIncident } from './incidents'
import { checkBoss, runBoss } from './boss'
import { emit } from './events'
import { isAttempt, noteTry, stepKey } from './help'
import { checkDb, checkDisk, snapshotDb } from './accidents'
import { checkDaily } from './daily'
import { checkDrill } from './drill'
import { runMusic } from './player'
import { checkGolden } from './golden'
import { checkSide, runCase } from './side'
import { runStuck } from './stuckSpots'
import { runTeach } from './teach'
import { checkHard } from './hard'
import { checkTeam, runBoard } from './team'
import { countCommand } from './record'
import { syncLegal } from './legal'
import { syncLeave } from './leave'
import { syncChangeDay } from './change'

/** The action now running at work: which step it started on, and whether it tries to change something. */
let action: { before: string | null; tried: boolean; shell: string | null } | null = null

/** The real workday: the main disk, saved with the game, watched by the bosses. */
export const mainWorkspace: Workspace = {
  disk: mainDisk,
  db: mainDb,
  get sqlHistory() {
    return store.sqlHistory
  },
  get pythonRuns() {
    return store.pythonRuns
  },
  practice: false,
  get cwd() {
    return store.cwd
  },
  set cwd(value) {
    store.cwd = value
  },
  get openFilePath() {
    return store.openFilePath
  },
  set openFilePath(value) {
    store.openFilePath = value
  },
  get pushes() {
    return store.pushes
  },
  openFile: openInEditor,
  dbLocked: () => !store.flags.dbAccess,
  commandLog: [] as CommandRecord[],
  onCommand(input, kind) {
    logCommand(mainWorkspace, input, kind)
    countCommand(input, kind)
    action = { before: stepKey(), tried: isAttempt(input, kind), shell: kind === 'shell' ? input : null }
  },
  onSave() {
    action = { before: stepKey(), tried: isAttempt('', 'save'), shell: null }
  },
  afterChange: async () => {
    const a = action
    action = null
    // Accidents first: they are judged against the work at hand before it may finish.
    if (a?.shell) await checkDisk(mainWorkspace, a.shell)
    // Seconds count in a 골든 타임: it is looked at before everything slower.
    await checkGolden()
    // The boss first: a step may pass on top of what the trap broke.
    await checkBoss(mainWorkspace)
    await checkWork()
    await checkIncident()
    await checkDaily(mainWorkspace)
    await checkSide(mainWorkspace)
    await checkDrill(mainWorkspace)
    await checkHard(mainWorkspace)
    await checkTeam(mainWorkspace)
    await syncLegal(mainWorkspace)
    await syncLeave(mainWorkspace)
    await syncChangeDay(mainWorkspace)
    await noteTry(a?.before ?? null, a?.tried ?? false)
  },
  beforeSql: () => snapshotDb(mainWorkspace),
  afterSql: () => checkDb(mainWorkspace),
  onMainPushRejected: () => emit('push.rejected', { branch: 'main' }),
  music: runMusic,
  stuck: runStuck,
  teach: (args, io) => runTeach(mainWorkspace, args, io),
  case: (args, io) => runCase(mainWorkspace, args, io),
  board: (args, io) => runBoard(mainWorkspace, args, io),
  boss: (args, io) => runBoss(mainWorkspace, args, io),
}
