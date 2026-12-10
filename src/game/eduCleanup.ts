import { linuxPipesTraining } from '../missions/training/linuxPipes'
import { stopEduWorker } from '../terminal/system'
import { on } from './events'
import { store } from './store'
import { mainWorkspace } from './workspaces'

/** Is the Linux 2 training still to be done (handed out today, or waiting in the queue)? */
export const pipesTrainingOpen = () =>
  (store.work.current === linuxPipesTraining.id && !store.work.completed) ||
  store.work.queue.includes(linuxPipesTraining.id)

/**
 * The Linux 2 training starts a practice process that eats CPU until the player kills it. If the
 * training is no longer on the player's plate (finished, or the queue was cleared by a route change),
 * stop it the next morning so it does not sit in `top` forever. Runs after the campaign has handed
 * out the day's work.
 */
export function installEduCleanupRules() {
  on('day.started', () => {
    if (pipesTrainingOpen()) return
    void (async () => {
      // Checked again right before stopping: a mission handed out meanwhile may have started it anew.
      if (!pipesTrainingOpen()) await stopEduWorker(mainWorkspace.disk)
    })().catch((e) => console.error('연습 프로세스 정리 실패', e))
  })
}
