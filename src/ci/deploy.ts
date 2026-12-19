import type { Disk } from '../terminal/fs'

/**
 * CD (docs/GAPS_PLAN.md G-3d): a CI job deploys with `deploy <staging|production>` (only inside a
 * runner, in a job whose `environment:` is that name). The release is the checked-out commit: its
 * VERSION and config/application.properties. The two app servers answer curl from the state file:
 * `/actuator/health` (UP, or 503 DOWN when the release cannot reach its DB) and `/api/version`.
 * The production job also needs a change request approved today (groupware/change.ts, ci/engine.ts).
 */

export const DEPLOY_FILE = '/var/lib/mc/deploy.json'
export const ENVIRONMENTS = ['staging', 'production'] as const
export type Environment = (typeof ENVIRONMENTS)[number]
export const APP_HOSTS: Record<Environment, string> = {
  staging: 'commute-staging.dativus.internal',
  production: 'commute.dativus.internal',
}
/** Where 맑은 출근길's DB really is (the same for both: staging has its own schema on db-01). */
export const DB_HOST = 'db-01.dativus.internal'
export const DB_PORT = 5432

export interface Release {
  env: Environment
  version: string
  sha: string
  datasource: string
  healthy: boolean
  /** Why the health check is DOWN. */
  detail: string
  at: number
}

export interface DeployState {
  current: Partial<Record<Environment, Release>>
  history: Release[]
}

export async function readDeploys(disk: Disk): Promise<DeployState> {
  try {
    return JSON.parse(await disk.readText(DEPLOY_FILE)) as DeployState
  } catch {
    return { current: {}, history: [] }
  }
}

export async function saveDeploys(disk: Disk, s: DeployState) {
  await disk.mkdirp(DEPLOY_FILE.slice(0, DEPLOY_FILE.lastIndexOf('/')))
  await disk.writeText(DEPLOY_FILE, JSON.stringify(s))
}

/** Can a release with this datasource URL reach its DB? (null: yes, else what the pool says). */
export function dbProblem(url: string): string | null {
  const m = /^jdbc:postgresql:\/\/([^:/]+)(?::(\d+))?\/\w+/.exec(url.trim())
  if (!m) return `잘못된 JDBC URL: ${url || '(비어 있음)'}`
  const [, host, port = '5432'] = m
  if (host !== DB_HOST) return `UnknownHostException: ${host}`
  if (Number(port) !== DB_PORT)
    return `Connection to ${host}:${port} refused. Check that the hostname and port are correct`
  return null
}

const prop = (text: string, key: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith(`${key}=`))
    ?.slice(key.length + 1) ?? ''

/** Put a release on an environment (the state the app servers answer from). */
export async function putRelease(disk: Disk, r: Omit<Release, 'healthy' | 'detail'>): Promise<Release> {
  const problem = dbProblem(r.datasource)
  const release: Release = { ...r, healthy: !problem, detail: problem ?? '' }
  const s = await readDeploys(disk)
  s.current[r.env] = release
  s.history.push(release)
  await saveDeploys(disk, s)
  return release
}

type Out = { out: string; err: string; code: number }

/** `deploy <staging|production>` in a CI job: the checked-out commit becomes that environment's release. */
export async function deployCommand(
  disk: Disk,
  args: string[],
  cwd: string,
  env: (name: string) => string | undefined,
  now = Date.now(),
): Promise<Out> {
  if (env('CI') !== 'true')
    return {
      out: '',
      err: 'deploy: 사람이 손으로 배포하지 않아요. CD 잡 (.github/workflows 의 environment: 잡) 이 배포해요.',
      code: 1,
    }
  const target = args[0] as Environment | undefined
  if (!target || !ENVIRONMENTS.includes(target))
    return { out: '', err: '사용법: deploy staging | deploy production', code: 2 }
  if (env('DEPLOY_ENV') !== target)
    return {
      out: '',
      err: `deploy: 이 잡은 ${target} 에 배포할 수 없어요. 잡에 environment: ${target} 를 써요 (보호 규칙이 그 환경에 걸려요).`,
      code: 1,
    }
  const read = (p: string) => disk.readText(`${cwd}/${p}`).catch(() => '')
  const version = (await read('VERSION')).trim() || '0.0.0'
  const datasource = prop(await read('config/application.properties'), 'spring.datasource.url')
  const sha = env('GITHUB_SHA') ?? ''
  const r = await putRelease(disk, { env: target, version, sha, datasource, at: now })
  const lines = [
    `Deploying commute-api ${version} (${sha.slice(0, 7)}) to ${target}`,
    `  → ${APP_HOSTS[target]}: 새 버전으로 바꿨어요`,
    r.healthy ? '  앱이 떴어요.' : '  앱이 떴어요. (상태는 /actuator/health 로 확인)',
    `배포 끝: https://${APP_HOSTS[target]}`,
  ]
  return { out: lines.join('\n'), err: '', code: 0 }
}

/** The app server of an environment, for curl (null: not one of these hosts). */
export async function appAnswer(
  disk: Disk,
  host: string,
  method: string,
  path: string,
): Promise<{ status: number; body: string } | 'down' | null> {
  const env = ENVIRONMENTS.find((e) => APP_HOSTS[e] === host)
  if (!env) return null
  const r = (await readDeploys(disk)).current[env]
  if (!r) return 'down'
  const json = (status: number, body: unknown) => ({ status, body: JSON.stringify(body) })
  if (method !== 'GET' && method !== 'HEAD') return json(405, { status: 405, error: 'Method Not Allowed', path })
  if (path === '/actuator/health')
    return r.healthy
      ? json(200, { status: 'UP', components: { db: { status: 'UP' }, ping: { status: 'UP' } } })
      : json(503, {
          status: 'DOWN',
          components: { db: { status: 'DOWN', details: { error: r.detail } }, ping: { status: 'UP' } },
        })
  if (path === '/api/version') return json(200, { version: r.version, commit: r.sha.slice(0, 7), env })
  if (path.startsWith('/api/'))
    return r.healthy
      ? json(200, { ok: true })
      : json(500, { status: 500, error: 'Internal Server Error', message: 'Unable to acquire JDBC Connection', path })
  return json(404, { status: 404, error: 'Not Found', path })
}
