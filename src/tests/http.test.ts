import { describe, expect, it } from 'vitest'
import { curl } from '../http/curl'
import { jq } from '../http/jq'
import { MY_TOKEN, readState } from '../http/server'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { jsonFieldsOf, stopService } from '../terminal/server'
import { rankTrack } from '../data/campaign'
import { expertOfMission } from '../game/bond'
import { isTraining } from '../missions/onboarding'
import { EDU_STATION, httpTraining } from '../missions/training/http'
import { BAD_MESSAGE, apiContract } from '../missions/apiContract'
import { api5xx, recover5xx } from '../missions/api5xx'
import { incidents } from '../data/incidents'
import { logCommand, noteHttp } from '../terminal/workspace'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

const noFiles = () => null

describe('연습용 jq', () => {
  const data =
    '{"station":"1","arrivals":[{"route":"7770","minutes":4},{"route":"3000","minutes":9},{"route":"1007","minutes":15}]}'

  it('경로 · 반복 · 길이 · 키', () => {
    expect(jq(['.arrivals[0].route'], data, noFiles).out).toBe('"7770"')
    expect(jq(['-r', '.arrivals[].route'], data, noFiles).out).toBe('7770\n3000\n1007')
    expect(jq(['-R', '.'], 'a\nb\n', noFiles).out).toBe('"a"\n"b"')
    expect(jq(['-R', '-s', '.'], 'a\nb\n', noFiles).out).toBe('"a\\nb\\n"')
    expect(jq(['.arrivals | length'], data, noFiles).out).toBe('3')
    expect(jq(['-c', '.arrivals | map(.route | IN("7770", "1007"))'], data, noFiles).out).toBe('[true,false,true]')
    expect(jq(['-c', 'keys'], data, noFiles).out).toBe('["arrivals","station"]')
    expect(jq(['.arrivals[-1].minutes'], data, noFiles).out).toBe('15')
    expect(jq(['.nope'], data, noFiles).out).toBe('null')
  })

  it('select · map · 객체 만들기 · sort_by · 들여쓰기', () => {
    expect(jq(['-c', '[.arrivals[] | select(.minutes < 10) | .route]'], data, noFiles).out).toBe('["7770","3000"]')
    expect(jq(['-c', '.arrivals | map(.minutes) | add'], data, noFiles).out).toBe('28')
    expect(jq(['-c', '.arrivals | sort_by(-.minutes) | .[0] | {route, "분": .minutes}'], data, noFiles).out).toBe(
      '{"route":"1007","분":15}',
    )
    expect(jq(['.arrivals[0]'], data, noFiles).out).toBe('{\n  "route": "7770",\n  "minutes": 4\n}')
  })

  it('진짜 jq 와 같은 오류', () => {
    expect(jq(['.arrivals.route'], data, noFiles)).toMatchObject({
      code: 5,
      err: expect.stringContaining('Cannot index array with "route"'),
    })
    expect(jq(['.'], 'hello', noFiles)).toMatchObject({ code: 2, err: expect.stringContaining('parse error') })
    expect(jq(['.arrivals['], data, noFiles)).toMatchObject({ code: 3, err: expect.stringContaining('compile error') })
    expect(jq(['-e', '.nope'], data, noFiles).code).toBe(1)
  })
})

describe('연습용 curl', () => {
  it('헬스 체크 · -i 헤더 · 파이프면 진행 표시는 stderr', async () => {
    const t = await ready()
    expect(await t.run('curl localhost:8080/actuator/health')).toContain('"status":"UP"')
    const head = await t.run('curl -i http://localhost:8080/actuator/health')
    expect(head).toMatch(/^HTTP\/1\.1 200 \n/)
    expect(head).toContain('Content-Type: application/vnd.spring-boot.actuator.v3+json')
    // Piped: the meter goes to the screen, the body to jq.
    const piped = await t.run('curl localhost:8080/actuator/health | jq -r .status')
    expect(piped).toContain('% Total')
    expect(piped.trim().endsWith('UP')).toBe(true)
    expect((await t.run('curl -s localhost:8080/actuator/health | jq -r .status')).trim()).toBe('UP')
  })

  it('쿼리 · 400 · 404 · -f · -w', async () => {
    const t = await ready()
    expect(await t.run("curl -s 'localhost:8080/api/bus?station=228000710' | jq -r '.arrivals[0].route'")).toBe(
      '7770\n',
    )
    expect(await t.run('curl -s localhost:8080/api/bus')).toContain('MISSING_PARAM')
    expect(await t.run("curl -s -o /dev/null -w '%{http_code}' 'localhost:8080/api/bus?station=1'")).toBe('404\n')
    expect(await t.run('curl -sf localhost:8080/nope')).toBe('')
    expect(await t.run('curl -sSf localhost:8080/nope')).toContain('curl: (22) The requested URL returned error: 404')
    expect(t.ws.httpLog?.map((r) => r.status)).toEqual([200, 400, 404, 404, 404])
  })

  it('POST: -d 만 쓰면 415, JSON 헤더를 붙이면 201, 다시 하면 409, DELETE 204', async () => {
    const t = await ready()
    expect(await t.run(`curl -s -d '{"station":"228000710"}' localhost:8080/api/favorites`)).toContain(
      'UNSUPPORTED_MEDIA_TYPE',
    )
    const made = await t.run(
      `curl -si -X POST -H 'Content-Type: application/json' -d '{"station":"228000710"}' localhost:8080/api/favorites`,
    )
    expect(made).toMatch(/^HTTP\/1\.1 201/)
    expect(made).toContain('Location: /api/favorites/1')
    expect(await t.run(`curl -s --json '{"station":"228000710"}' localhost:8080/api/favorites`)).toContain(
      'ALREADY_EXISTS',
    )
    expect((await readState(t.ws.disk)).favorites).toHaveLength(1)
    expect(await t.run(`curl -s -o /dev/null -w '%{http_code}' -X DELETE localhost:8080/api/favorites/1`)).toBe('204\n')
    expect(await t.run(`curl -s -X PUT localhost:8080/api/favorites`)).toContain('METHOD_NOT_ALLOWED')
  })

  it('사내 API: 토큰 없으면 401, 토큰 파일로 200, 쓰기는 403, http 는 301 · -L', async () => {
    const t = await ready()
    expect(await t.run('curl -s https://api.dativus.internal/v1/me')).toContain('unauthorized')
    expect(
      await t.run(`curl -s -H "Authorization: Bearer $(cat ~/.dativus/token)" https://api.dativus.internal/v1/me`),
    ).toContain('"login":"dev"')
    expect(await t.run(`curl -s -H 'Authorization: Bearer x' https://api.dativus.internal/v1/me`)).toContain(
      'invalid_token',
    )
    const bearer = `-H 'Authorization: Bearer ${MY_TOKEN}'`
    expect(await t.run(`curl -si -X POST ${bearer} https://api.dativus.internal/v1/notices`)).toMatch(/^HTTP\/2 403/)
    expect(await t.run(`curl -sI http://api.dativus.internal/v1/me`)).toContain(
      'location: https://api.dativus.internal/v1/me'.replace('location', 'Location'),
    )
    expect(await t.run(`curl -sL ${bearer} http://api.dativus.internal/v1/staff?team=데이터팀 | jq .count`)).toBe('2\n')
  })

  it('-v 는 보낸 헤더 > 받은 헤더 <, 없는 호스트 6, 서비스가 멈추면 7', async () => {
    const t = await ready()
    const v = await t.run('curl -v localhost:8080/actuator/health')
    expect(v).toContain('> GET /actuator/health HTTP/1.1')
    expect(v).toContain('> Host: localhost:8080')
    expect(v).toContain('< HTTP/1.1 200')
    expect(await t.run('curl -s -S http://nope.example/')).toContain('curl: (6) Could not resolve host: nope.example')
    await stopService(t.ws.disk)
    expect(await t.run('curl localhost:8080/actuator/health')).toContain(
      "curl: (7) Failed to connect to localhost port 8080 after 0 ms: Couldn't connect to server",
    )
    expect(await t.run('curl')).toContain('curl: no URL specified')
  })

  it('-o 파일로 저장, --data @파일', async () => {
    const t = await ready()
    await t.ws.disk.writeText(`${HOME}/fav.json`, '{"station":"206000123"}\n')
    await t.run(`curl -s --json @fav.json localhost:8080/api/favorites`)
    await t.run('curl -s -o favs.json localhost:8080/api/favorites')
    expect(JSON.parse(await t.ws.disk.readText(`${HOME}/favs.json`))).toMatchObject([{ stationName: '판교역' }])
    const r = await curl(t.ws.disk, ['-s', 'localhost:8080/api/favorites/9'], HOME, true)
    expect(r.exchanges[0]?.res?.status).toBe(404)
  })
})

describe('기초 교육: API 직접 불러 보기 (edu-http-basics)', () => {
  it('주니어 순번에서 서버 로그 업무 다음에 온다', () => {
    const track = rankTrack.junior!
    expect(track.indexOf(httpTraining.id)).toBe(track.indexOf('api-timeout-logs') + 1)
    expect(isTraining(httpTraining.id)).toBe(true)
    expect(expertOfMission(httpTraining.id)).toBe('park')
  })

  it('풀이를 터미널에서 치면 다섯 단계 모두 통과', async () => {
    const t = await ready()
    await httpTraining.setup(t.ws.disk)
    for (const s of httpTraining.solution) for (const c of s.commands ?? []) await t.run(c)
    expect(await passedSteps(httpTraining, t.ws)).toBe(httpTraining.steps.length)
  })

  it('-d 만 쓰면 415 이고 막힘 안내가 Content-Type 을 알려 준다', async () => {
    const t = await ready()
    await httpTraining.setup(t.ws.disk)
    await t.run(`curl -s -d '{"station":"${EDU_STATION}"}' localhost:8080/api/favorites`)
    const post = httpTraining.steps.find((s) => s.id === 'post')!
    expect(await post.check(t.ws)).toBe(false)
    expect(await post.stuck!(t.ws)).toContain('Content-Type')
  })

  it('토큰을 넣은 200 만으로는 안 되고, 401 을 먼저 봐야 한다', async () => {
    const t = await ready()
    await httpTraining.setup(t.ws.disk)
    const auth = httpTraining.steps.find((s) => s.id === 'auth')!
    await t.run('curl -s -H "Authorization: Bearer $(cat ~/.dativus/token)" https://api.dativus.internal/v1/me')
    expect(await auth.check(t.ws)).toBe(false)
    expect(await auth.stuck!(t.ws)).toContain('토큰 없이')
    await t.run('curl -s https://api.dativus.internal/v1/me')
    await t.run('curl -s -H "Authorization: Bearer $(cat ~/.dativus/token)" https://api.dativus.internal/v1/me')
    expect(await auth.check(t.ws)).toBe(true)
  })

  it('API 클라이언트 앱이 남기는 것 (같은 curl 엔진 + 명령 줄) 으로도 통과', async () => {
    const t = await ready()
    await httpTraining.setup(t.ws.disk)
    const app = async (args: string[], jqFilter?: string) => {
      const r = await curl(t.ws.disk, ['-s', ...args], HOME, true)
      noteHttp(t.ws, r.exchanges)
      const line = `curl -s ${args.join(' ')}`
      logCommand(t.ws, jqFilter ? `${line} | jq '${jqFilter}'` : line, 'shell')
    }
    await app(['-H', 'Accept: application/json', 'http://localhost:8080/actuator/health'])
    await app(['-H', 'Accept: application/json', 'http://localhost:8080/api/bus?station=1'])
    await app(['-H', 'Accept: application/json', 'http://localhost:8080/api/bus?station=228000710'], '.arrivals[0]')
    await app([
      '-H',
      'Content-Type: application/json',
      '-d',
      `{"station":"${EDU_STATION}"}`,
      'http://localhost:8080/api/favorites',
    ])
    await app(['https://api.dativus.internal/v1/me'])
    await app(['-H', `Authorization: Bearer ${MY_TOKEN}`, 'https://api.dativus.internal/v1/me'])
    expect(await passedSteps(httpTraining, t.ws)).toBe(httpTraining.steps.length)
  })
})

describe('업무: 앱에 버스 도착이 안 뜬다 (api-contract-break)', () => {
  it('교육 다음 순번, 서비스는 바뀐 이름 arrivalList 로 답한다', async () => {
    const track = rankTrack.junior!
    expect(track.indexOf(apiContract.id)).toBe(track.indexOf(httpTraining.id) + 1)
    const t = await ready()
    await apiContract.setup(t.ws.disk)
    const body = JSON.parse(await t.run("curl -s 'localhost:8080/api/bus?station=228000710'")) as object
    expect(Object.keys(body)).toContain('arrivalList')
    expect(Object.keys(body)).not.toContain('arrivals')
    expect(await t.run('bash ~/commute-api/contract/test_bus.sh')).toContain('FAIL bus')
    expect(await t.run('cd ~/commute-api && git log -S arrivalList --oneline')).toContain(BAD_MESSAGE)
  })

  it('풀이를 치면 네 단계 모두 통과하고 계약 테스트가 PASS', async () => {
    const t = await ready()
    await apiContract.setup(t.ws.disk)
    for (const s of apiContract.solution) for (const c of s.commands ?? []) await t.run(c)
    expect(await passedSteps(apiContract, t.ws)).toBe(apiContract.steps.length)
    expect(await t.run('bash contract/test_bus.sh')).toContain('PASS bus')
  })

  it('커밋만 하고 재시작을 안 하면 막힘 안내가 배포를 알려 준다', async () => {
    const t = await ready()
    await apiContract.setup(t.ws.disk)
    for (const s of apiContract.solution.slice(0, 4)) for (const c of s.commands ?? []) await t.run(c)
    await t.run("curl -s 'localhost:8080/api/bus?station=228000710'")
    const deploy = apiContract.steps.find((s) => s.id === 'deploy')!
    expect(await deploy.check(t.ws)).toBe(false)
    expect(await deploy.stuck!(t.ws)).toContain('systemctl restart commute-api')
  })

  it('@JsonProperty("arrivals") 로 새 이름을 두고 옛 이름도 내보내도 된다', () => {
    expect(jsonFieldsOf('@JsonProperty("arrivals")\n    private List<Arrival> arrivalList;')).toEqual(['arrivals'])
    expect(jsonFieldsOf('private List<Arrival> arrivals;\n// private List<Arrival> old;')).toEqual(['arrivals'])
  })
})

describe('긴급: 출근 시간 버스 API 504 (api-5xx-spike)', () => {
  it('미들부터, API 업무 뒤에만, API 클라이언트 앱으로 연다', () => {
    const def = incidents.find((i) => i.missionId === api5xx.id)!
    expect(def).toMatchObject({ minRank: 'mid', after: 'api-contract-break', app: 'api' })
  })

  it('버스만 504 (5초), 미세먼지는 200', async () => {
    const t = await ready()
    await api5xx.setup(t.ws.disk)
    expect(
      await t.run(`curl -s -o /dev/null -w '%{http_code} %{time_total}' 'localhost:8080/api/bus?station=228000710'`),
    ).toBe('504 5.004000\n')
    expect(await t.run(`curl -s -o /dev/null -w '%{http_code}' 'localhost:8080/api/dust?region=수원'`)).toBe('200\n')
  })

  it('풀이를 치면 다섯 단계 모두 통과하고 X-Cache: STALE', async () => {
    const t = await ready()
    await api5xx.setup(t.ws.disk)
    for (const s of api5xx.solution) for (const c of s.commands ?? []) await t.run(c)
    expect(await passedSteps(api5xx, t.ws)).toBe(api5xx.steps.length)
    expect(await t.run(`curl -si 'localhost:8080/api/bus?station=228000710'`)).toContain('X-Cache: STALE')
  })

  it('타임아웃을 10초로 늘리면 200 은 오지만 통과하지 못하고 이유를 알려 준다', async () => {
    const t = await ready()
    await api5xx.setup(t.ws.disk)
    await t.run("sed -i 's/bus.api.timeout-ms=5000/bus.api.timeout-ms=10000/' /srv/commute-api/application.properties")
    await t.run('systemctl restart commute-api')
    expect(await t.run(`curl -s -o /dev/null -w '%{http_code}' 'localhost:8080/api/bus?station=228000710'`)).toBe(
      '200\n',
    )
    const step = api5xx.steps.find((s) => s.id === 'fallback')!
    expect(await step.check(t.ws)).toBe(false)
    expect(await step.stuck!(t.ws)).toContain('스레드')
  })

  it('시간이 지나면 동료가 캐시 응답으로 돌려놓는다', async () => {
    const t = await ready()
    await api5xx.setup(t.ws.disk)
    await recover5xx(t.ws.disk)
    expect(await t.run(`curl -s -o /dev/null -w '%{http_code}' 'localhost:8080/api/bus?station=228000710'`)).toBe(
      '200\n',
    )
  })
})
