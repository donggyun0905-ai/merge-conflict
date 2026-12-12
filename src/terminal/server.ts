import { HOME } from './fs'
import type { Disk } from './fs'

/**
 * The "commute-api" server the junior looks after. It lives on the same disk as the work PC:
 * its logs sit on a small volume mounted at /var/log, its state in /run.
 * Sizes are shown scaled up (1 byte on disk = SCALE bytes on screen) so a few hundred KB look like a real disk.
 */
export const SERVICE = 'commute-api'
export const LOG_MOUNT = '/var/log'
export const LOG_DIR = `${LOG_MOUNT}/${SERVICE}`
export const APP_LOG = `${LOG_DIR}/app.log`
export const CONF_DIR = `/srv/${SERVICE}`
export const CONF = `${CONF_DIR}/application.properties`
const STATE = `/run/${SERVICE}/state.json`

export const SCALE = 1000
/** The log volume's size in real bytes (2.0G on screen). */
export const LOG_CAPACITY = 2_000_000
/** At or above this share of the log volume the service cannot write logs and dies. */
export const FULL_AT = 0.95

export const DEFAULT_CONF = `server.port=8080
spring.application.name=${SERVICE}
bus.api.url=https://apis.data.go.kr/6410000/busarrivalservice
bus.api.timeout-ms=3000
airkorea.api.timeout-ms=3000
logging.file.name=${APP_LOG}
`

export interface ServiceState {
  status: 'active' | 'failed' | 'inactive'
  /** Why it stopped (shown by systemctl status). */
  reason: string
  /** The configuration it was (re)started with. */
  config: string
  restarts: number
  /**
   * The JSON names the running build gives the bus arrivals list (`/api/bus`). Read from the API's
   * source (`~/commute-api`, `BusArrivalResponse.java`) when it is restarted; unset: `arrivals`.
   */
  busFields?: string[]
  /** How long the public bus API takes to answer right now, in ms (api-5xx-spike slows it); unset: 100. */
  busUpstreamMs?: number
}

/** The commute API's source the junior fixes (api-contract-break); a restart "deploys" it. */
export const API_SRC_DIR = `${HOME}/commute-api`
export const BUS_DTO = `${API_SRC_DIR}/src/main/java/commute/api/BusArrivalResponse.java`

/** The JSON names a response class gives its List<Arrival> fields (@JsonProperty wins over the field name). */
export function jsonFieldsOf(java: string): string[] {
  const out: string[] = []
  const re =
    /(?:@JsonProperty\(\s*"([^"]+)"\s*\)\s*)?(?:private|public|protected)?\s*(?:final\s+)?List<\s*Arrival\s*>\s+(\w+)\s*[;=]/g
  const code = java.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of code.matchAll(re)) out.push(m[1] ?? m[2]!)
  return out
}

export async function readState(disk: Disk): Promise<ServiceState> {
  try {
    return JSON.parse(await disk.readText(STATE)) as ServiceState
  } catch {
    return { status: 'active', reason: '', config: DEFAULT_CONF, restarts: 0 }
  }
}

export async function writeState(disk: Disk, state: ServiceState) {
  await disk.mkdirp(STATE.slice(0, STATE.lastIndexOf('/')))
  await disk.writeText(STATE, JSON.stringify(state))
}

/** Real bytes used under a folder. */
export async function usage(disk: Disk, dir: string): Promise<number> {
  if (!(await disk.exists(dir))) return 0
  if (!(await disk.isDir(dir))) return (await disk.pfs.stat(dir)).size
  let total = 0
  for (const name of await disk.pfs.readdir(dir)) total += await usage(disk, `${dir}/${name}`)
  return total
}

export const logUsage = async (disk: Disk) => (await usage(disk, LOG_MOUNT)) / LOG_CAPACITY

/** systemctl restart: comes up unless the log volume is full. */
export async function restartService(disk: Disk): Promise<ServiceState> {
  const prev = await readState(disk)
  const full = (await logUsage(disk)) >= FULL_AT
  const config = (await disk.exists(CONF)) ? await disk.readText(CONF) : DEFAULT_CONF
  const next: ServiceState = full
    ? {
        ...prev,
        status: 'failed',
        reason: `java.io.IOException: No space left on device (${APP_LOG})`,
        restarts: prev.restarts + 1,
      }
    : { ...prev, status: 'active', reason: '', config, restarts: prev.restarts + 1 }
  if (!full && (await disk.exists(BUS_DTO))) next.busFields = jsonFieldsOf(await disk.readText(BUS_DTO))
  await writeState(disk, next)
  return next
}

export async function stopService(disk: Disk) {
  await writeState(disk, { ...(await readState(disk)), status: 'inactive', reason: 'stopped by intern' })
}

/** A number setting from a properties text. */
export function setting(conf: string, key: string): number | null {
  const m = conf.match(new RegExp(`^\\s*${key.replace(/\./g, '\\.')}\\s*=\\s*(\\d+)\\s*$`, 'm'))
  return m ? Number(m[1]) : null
}

/** A text setting from a properties text (`bus.api.fallback=cache`). */
export function textSetting(conf: string, key: string): string | null {
  const m = conf.match(new RegExp(`^\\s*${key.replace(/\./g, '\\.')}\\s*=\\s*(\\S+)\\s*$`, 'm'))
  return m ? m[1]! : null
}

/** Put the server's folders and config on a disk if they are not there yet. */
export async function ensureServer(disk: Disk) {
  await disk.mkdirp(LOG_DIR)
  await disk.mkdirp(CONF_DIR)
  if (!(await disk.exists(CONF))) await disk.writeText(CONF, DEFAULT_CONF)
  if (!(await disk.exists(APP_LOG))) await disk.writeText(APP_LOG, '')
}
