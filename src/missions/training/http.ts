import type { Disk } from '../../terminal/fs'
import { ensureServer } from '../../terminal/server'
import { ranCommand } from '../../terminal/workspace'
import type { HttpRecord, Workspace } from '../../terminal/workspace'
import { STATE_FILE, ensureToken, readState } from '../../http/server'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · HTTP · API (주니어, after `api-timeout-logs`, 박지훈): call the team's own service with
 * curl. A health check, reading a status code, picking a value out of JSON with jq, a POST with a JSON
 * body (the 415 a plain -d gets is the usual first mistake), and a token for the company API.
 * The service is only read, apart from one favorite of my own.
 */
export const EDU_STATION = '206000123'
export const EDU_STATION_NAME = '판교역'

async function prepare(disk: Disk) {
  await ensureServer(disk)
  await ensureToken(disk)
  // My favorites start empty, so the POST step is mine to do again.
  if (await disk.exists(STATE_FILE)) await disk.pfs.unlink(STATE_FILE)
}

const log = (ws: Workspace) => ws.httpLog ?? []
const commute = (r: HttpRecord) => /^http:\/\/(localhost|127\.0\.0\.1|commute-api):8080\//.test(r.url)
const gateway = (r: HttpRecord) => r.url.startsWith('https://api.dativus.internal/')
const path = (r: HttpRecord) => r.url.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
const got = (ws: Workspace, test: (r: HttpRecord) => boolean) => log(ws).some(test)

export const httpTraining: MissionDef = {
  id: 'edu-http-basics',
  title: '기초 교육: API 직접 불러 보기 (curl · jq)',
  summary:
    '맑은 출근길 API (localhost:8080) 를 curl 로 불러 상태 코드를 읽고, jq 로 값을 꺼내고, JSON 으로 즐겨찾기를 하나 만든다. 사내 API 는 토큰을 넣어 부른다.',
  rank: '주니어',
  skill: 'HTTP · API · Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'linux-http',
  names: ['localhost:8080', EDU_STATION, '~/.dativus/token'],
  parSeconds: 300,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'health',
      label: '서비스가 살아 있는지 (GET /actuator/health)',
      hint: '`curl localhost:8080/actuator/health`. 메서드를 안 쓰면 GET 이에요. `{"status":"UP"}` 이면 살아 있어요.',
      gui: '바탕화면 **API 클라이언트** → 왼쪽 `맑은 출근길 API` 의 `헬스 체크` → `보내기`. 아래에 `200 OK` 와 본문이 나와요.',
      check: async (ws) => got(ws, (r) => commute(r) && path(r) === '/actuator/health' && r.status === 200),
    },
    {
      id: 'status',
      label: '상태 코드 읽기: 없는 정류장은 404 (curl -i)',
      hint: "`curl -i 'localhost:8080/api/bus?station=1'`. `-i` 는 응답 헤더까지, 첫 줄 `HTTP/1.1 404` 가 상태 코드예요. 주소에 `?` · `&` 가 있으면 작은따옴표로 감싸는 습관을 들여요 (`&` 는 셸이 따로 가져가요). 상태 코드만 보려면 `-s -o /dev/null -w '%{http_code}'`.",
      gui: 'API 클라이언트 → `버스 도착` 을 누르고 `파라미터` 탭에서 station 값을 `1` 로 바꿔 `보내기`. 위에 `404 Not Found` 가 떠요. 응답의 `헤더` 탭도 눌러 봐요.',
      check: async (ws) => got(ws, (r) => commute(r) && path(r) === '/api/bus' && r.status === 404),
      async stuck(ws) {
        if (got(ws, (r) => commute(r) && path(r) === '/api/bus' && r.status === 400))
          return '400 은 station 파라미터가 아예 없을 때예요. 주소 끝에 `?station=1` 을 붙여요 (주소 전체를 작은따옴표로 감싸면 안전해요).'
        return null
      },
    },
    {
      id: 'jq',
      label: `버스 도착에서 첫 번째 버스만 꺼내기 (curl -s … | jq)`,
      hint: "`curl -s 'localhost:8080/api/bus?station=228000710' | jq '.arrivals[0]'`. `-s` 는 진행 표시를 꺼요. 노선 번호만이면 `jq -r '.arrivals[0].route'`.",
      gui: "API 클라이언트 → `버스 도착` → `보내기` → 응답 본문 위 칸에 `.arrivals[0]` 을 쓰고 `jq 필터 적용`. 터미널이라면 `curl -s … | jq '.arrivals[0]'` 와 같아요.",
      check: async (ws) => ranCommand(ws, ['shell'], /\bcurl\b[^|]*\/api\/bus\b[^|]*\|\s*jq\b/),
    },
    {
      id: 'post',
      label: `즐겨찾기에 ${EDU_STATION_NAME} (${EDU_STATION}) 넣기 (POST · JSON)`,
      hint: `\`curl -X POST -H 'Content-Type: application/json' -d '{"station":"${EDU_STATION}"}' localhost:8080/api/favorites\`. 201 Created 와 새 즐겨찾기가 와요. 짧게는 \`curl --json '{"station":"${EDU_STATION}"}' localhost:8080/api/favorites\`.`,
      gui: `API 클라이언트 → \`즐겨찾기 추가\` → \`본문\` 탭의 정류장 번호를 \`${EDU_STATION}\` 로 바꾸고 \`JSON\` 체크가 켜진 채 \`보내기\`. \`201 Created\` 가 나와요. 끝나면 \`curl 로 보기\` 로 같은 명령을 봐요.`,
      check: async (ws) => (await readState(ws.disk)).favorites.some((f) => f.station === EDU_STATION),
      async stuck(ws) {
        const fav = log(ws).filter((r) => commute(r) && path(r) === '/api/favorites' && r.method === 'POST')
        const last = fav[fav.length - 1]
        if (!last) return null
        if (last.status === 415)
          return "415 Unsupported Media Type: `-d` 만 쓰면 curl 이 Content-Type 을 폼 (`application/x-www-form-urlencoded`) 으로 붙여요. `-H 'Content-Type: application/json'` 을 더하거나 `--json` 을 써요."
        if (last.status === 400)
          return `400: 본문이 서버가 기대한 JSON 이 아니에요. 바깥은 작은따옴표, 안은 큰따옴표로: \`'{"station":"${EDU_STATION}"}'\`.`
        if (last.status === 404) return `404: 없는 정류장 번호예요. 판교역은 \`${EDU_STATION}\` 이에요.`
        return null
      },
    },
    {
      id: 'auth',
      label: '사내 API: 토큰 없이 401, 토큰을 넣어 200 (Authorization: Bearer)',
      hint: '먼저 `curl -i https://api.dativus.internal/v1/me` 로 401 을 보고, `curl -H "Authorization: Bearer $(cat ~/.dativus/token)" https://api.dativus.internal/v1/me`. 토큰은 큰따옴표 안의 `$(cat …)` 로 파일에서 읽어요 (명령에 직접 쓰지 않기).',
      gui: 'API 클라이언트 → `사내 API` 의 `내 정보` → 토큰 없이 `보내기` (401) → `인증` 탭 `내 토큰 넣기` → 다시 `보내기` (200).',
      check: async (ws) => {
        const me = log(ws).filter((r) => gateway(r) && path(r) === '/v1/me')
        const first401 = me.findIndex((r) => r.status === 401)
        return first401 >= 0 && me.slice(first401 + 1).some((r) => r.status === 200)
      },
      async stuck(ws) {
        const me = log(ws).filter((r) => gateway(r) && path(r) === '/v1/me')
        if (me.some((r) => r.status === 200) && !me.some((r) => r.status === 401))
          return '200 은 받았어요. 이번에는 토큰 없이 (`-H` 빼고) 한 번 불러서 401 이 어떻게 오는지 보고, 다시 토큰을 넣어 200 을 받아요.'
        const last = me[me.length - 1]
        if (last && last.status === 401 && /invalid_token/.test(last.response))
          return '`invalid_token`: 토큰이 틀렸어요. 직접 쓰지 말고 `$(cat ~/.dativus/token)` 으로 파일에서 읽어요. 작은따옴표 안에서는 `$(…)` 가 안 풀리니 큰따옴표로 감싸요.'
        if (log(ws).some((r) => r.curlCode === 6 && /dativus/.test(r.url)))
          return '`Could not resolve host`: 주소 철자를 봐요. `https://api.dativus.internal/v1/me` 예요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '살아 있나',
      commands: ['curl localhost:8080/actuator/health'],
      text: '헬스 체크는 배포 직후 · 장애 때 가장 먼저 부르는 주소예요. UP 이면 서버는 켜져 있어요.',
    },
    {
      title: '상태 코드',
      commands: [
        "curl -i 'localhost:8080/api/bus?station=1'",
        "curl -s -o /dev/null -w '%{http_code}\\n' localhost:8080/api/bus",
      ],
      text: '404 는 없는 것, 400 은 요청이 틀린 것 (station 빠짐). 4xx 는 내 쪽, 5xx 는 서버 쪽이에요.',
    },
    {
      title: 'JSON 에서 값 꺼내기',
      commands: [
        "curl -s 'localhost:8080/api/bus?station=228000710' | jq '.arrivals[0]'",
        "curl -s 'localhost:8080/api/bus?station=228000710' | jq -r '.arrivals[].route'",
      ],
      text: '`-s` 가 없으면 진행 표시가 화면에 섞여요. jq 의 `.arrivals[]` 는 배열을 하나씩 펼쳐요.',
    },
    {
      title: '만들기 (POST)',
      commands: [
        `curl -d '{"station":"${EDU_STATION}"}' localhost:8080/api/favorites`,
        `curl -X POST -H 'Content-Type: application/json' -d '{"station":"${EDU_STATION}"}' localhost:8080/api/favorites`,
        'curl -s localhost:8080/api/favorites | jq length',
      ],
      text: '첫 줄은 415 (폼으로 보냄), 두 번째가 201 이에요. 다시 보내면 409 (이미 있음).',
    },
    {
      title: '토큰',
      commands: [
        'curl -i https://api.dativus.internal/v1/me',
        'curl -H "Authorization: Bearer $(cat ~/.dativus/token)" https://api.dativus.internal/v1/me',
      ],
      text: '401 은 누구인지 모를 때, 403 은 누구인지는 아는데 권한이 없을 때예요. 토큰은 비밀번호처럼 다뤄요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: 'API 교육은 {{park}} 님이 해 줄 거예요. 우리 서비스를 브라우저 없이 직접 불러 봐요!' },
      {
        from: 'park',
        text: '박지훈이에요. API 가 이상하다는 말이 오면 저는 일단 curl 부터 쳐요. `curl localhost:8080/actuator/health` 해 봐요.',
      },
    ],
    steps: {
      health: [
        {
          from: 'park',
          text: "UP 이죠? 이번엔 없는 정류장. `curl -i 'localhost:8080/api/bus?station=1'`. 첫 줄 숫자가 상태 코드예요.",
        },
      ],
      status: [
        {
          from: 'park',
          text: "404. 이제 진짜 정류장에서 첫 버스만. `curl -s 'localhost:8080/api/bus?station=228000710' | jq '.arrivals[0]'`",
        },
      ],
      jq: [
        {
          from: 'park',
          text: `좋아요. 이번엔 만들기. 즐겨찾기에 판교역 \`${EDU_STATION}\` 을 JSON 으로 POST 해 봐요. 그냥 -d 만 쓰면 한 번 혼날 거예요.`,
        },
      ],
      post: [
        {
          from: 'park',
          text: '201 Created! 마지막은 사내 API. 토큰 없이 `/v1/me` 를 불러 보고, `~/.dativus/token` 을 넣어 다시.',
        },
      ],
    },
    complete: [
      {
        from: 'park',
        text: '끝! curl · 상태 코드 · jq · POST · 토큰. 앞으로 "API 가 안 돼요" 하면 이 순서로 직접 확인해요.',
      },
    ],
  },
}
