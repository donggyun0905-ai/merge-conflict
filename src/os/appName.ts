import { companyName } from '../data/blackCast'
import { onPath } from '../game/path'
import type { AppId } from './windows'

/** The name on an app's icon and window: the portal carries the company's, or is the founder's project board. */
export function appName(app: { id: AppId; name: string }): string {
  if (app.id !== 'portal') return app.name
  return onPath('founder') ? '프로젝트 보드' : `${companyName()} 포털`
}
