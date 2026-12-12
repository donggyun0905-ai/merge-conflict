import git from 'isomorphic-git'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { API_SRC_DIR, BUS_DTO, jsonFieldsOf, readState as readService, restartService } from '../terminal/server'
import type { HttpRecord, Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 주니어 · HTTP · API: the app shows no buses although the API answers 200. A refactor renamed the
 * JSON field `arrivals` to `arrivalList`, and the front end (이서준) still reads `arrivals`. Reproduce
 * it with curl, find the commit with `git log -S`, put the old name back (an API keeps its contract
 * until every client has moved), commit, restart the service (the deploy) and check with curl again.
 */
export const CAUSE_FILE = `${HOME}/oncall/api/cause.txt`
export const BAD_MESSAGE = 'refactor: 응답 DTO 필드 이름 정리'
const DTO_PATH = BUS_DTO.slice(API_SRC_DIR.length + 1)
const BUS_URL = "'localhost:8080/api/bus?station=228000710'"

const PEOPLE = {
  hangyeol: { name: '한결', email: 'hangyeol@dativus.example' },
  park: { name: '박지훈', email: 'jihoon.park@dativus.example' },
  yuna: { name: '최유나', email: 'yuna.choi@dativus.example' },
}

const dto = (field: string) => `package commute.api;

import java.util.List;

/** GET /api/bus 의 응답. 앱 (이서준) 이 이 모양을 읽어요: docs/api.md */
public class BusArrivalResponse {

    private String station;
    private String stationName;
    private String updatedAt;
    private List<Arrival> ${field};

    public List<Arrival> get${field[0]!.toUpperCase()}${field.slice(1)}() {
        return ${field};
    }
}
`

const CONTROLLER = `package commute.api;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class BusController {

    private final BusService service;

    public BusController(BusService service) {
        this.service = service;
    }

    @GetMapping("/bus")
    public BusArrivalResponse bus(@RequestParam String station) {
        return service.arrivals(station);
    }
}
`

const API_DOC = `# 맑은 출근길 API

앱 (서비스개발팀 이서준) 과 약속한 응답 모양이에요. 이름을 바꾸려면 먼저 앱 쪽과 이야기해요.

## GET /api/bus?station=정류장번호

\`\`\`json
{
  "station": "228000710",
  "stationName": "수원역환승센터",
  "updatedAt": "2026-03-04T08:10:00.000+00:00",
  "arrivals": [{ "route": "7770", "minutes": 4, "seatsLeft": 12 }]
}
\`\`\`

- arrivals: 도착 예정 버스 (가까운 순). 앱은 이 이름으로 읽어요.
`

const CONTRACT = `#!/bin/bash
# 앱이 기대하는 응답 모양 (docs/api.md) 을 살아 있는 서버에 물어봐요.
curl -s ${BUS_URL} | jq -e '.arrivals | length > 0' > /dev/null && echo "PASS bus: arrivals 있음" || echo "FAIL bus: 응답에 arrivals 가 없어요"
curl -s localhost:8080/actuator/health | jq -e '.status == "UP"' > /dev/null && echo "PASS health" || echo "FAIL health"
`

const FAVORITE = `package commute.api;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/favorites")
public class FavoriteController {
    // GET · POST /api/favorites, GET · DELETE /api/favorites/{id}
}
`

const LOGGING = `logging:
  level:
    root: INFO
    commute: DEBUG
`

async function commit(
  disk: Disk,
  files: Record<string, string>,
  message: string,
  who: { name: string; email: string },
  iso: string,
) {
  const { fs } = disk
  for (const [path, text] of Object.entries(files)) {
    const full = `${API_SRC_DIR}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text)
    await git.add({ fs, dir: API_SRC_DIR, filepath: path })
  }
  return git.commit({
    fs,
    dir: API_SRC_DIR,
    message,
    author: { ...who, timestamp: Math.floor(Date.parse(iso) / 1000), timezoneOffset: -540 },
  })
}

async function prepare(disk: Disk) {
  if (await disk.exists(`${API_SRC_DIR}/.git`)) return
  await disk.mkdirp(API_SRC_DIR)
  await git.init({ fs: disk.fs, dir: API_SRC_DIR, defaultBranch: 'main' })
  await commit(
    disk,
    {
      'README.md':
        '# commute-api\n\n맑은 출근길 백엔드 (Spring Boot). 응답 모양은 docs/api.md, 확인은 bash contract/test_bus.sh\n',
      'docs/api.md': API_DOC,
      [DTO_PATH]: dto('arrivals'),
      'src/main/java/commute/api/BusController.java': CONTROLLER,
      'contract/test_bus.sh': CONTRACT,
    },
    'feat: 버스 도착 API',
    PEOPLE.hangyeol,
    '2026-02-10T10:00:00+09:00',
  )
  await commit(
    disk,
    { 'src/main/java/commute/api/FavoriteController.java': FAVORITE },
    'feat: 즐겨찾기 API',
    PEOPLE.park,
    '2026-02-24T15:20:00+09:00',
  )
  await commit(disk, { [DTO_PATH]: dto('arrivalList') }, BAD_MESSAGE, PEOPLE.park, '2026-03-03T18:40:00+09:00')
  await commit(
    disk,
    { 'src/main/resources/application.yml': LOGGING },
    'chore: 로그 레벨 설정',
    PEOPLE.yuna,
    '2026-03-04T09:10:00+09:00',
  )
  // Yesterday's deploy: the running service has the renamed field.
  await restartService(disk)
}

const busAnswers = (ws: Workspace) =>
  (ws.httpLog ?? []).filter(
    (r) => /^http:\/\/(localhost|127\.0\.0\.1|commute-api):8080\/api\/bus\?/.test(r.url) && r.status === 200,
  )

const keysOf = (r: HttpRecord): string[] => {
  try {
    return Object.keys(JSON.parse(r.response) as object)
  } catch {
    return []
  }
}

async function badCommit(disk: Disk): Promise<string | null> {
  try {
    const log = await git.log({ fs: disk.fs, dir: API_SRC_DIR })
    return log.find((c) => c.commit.message.trim() === BAD_MESSAGE)?.oid ?? null
  } catch {
    return null
  }
}

async function headCommit(disk: Disk) {
  try {
    const [c] = await git.log({ fs: disk.fs, dir: API_SRC_DIR, depth: 1 })
    return c ?? null
  } catch {
    return null
  }
}

async function dtoAtHead(disk: Disk): Promise<string | null> {
  try {
    const oid = await git.resolveRef({ fs: disk.fs, dir: API_SRC_DIR, ref: 'HEAD' })
    const { blob } = await git.readBlob({ fs: disk.fs, dir: API_SRC_DIR, oid, filepath: DTO_PATH })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

async function fixedAtHead(ws: Workspace): Promise<boolean> {
  const head = await headCommit(ws.disk)
  const text = await dtoAtHead(ws.disk)
  if (!head || !text) return false
  const mine = head.commit.message.trim() !== 'chore: 로그 레벨 설정' && head.commit.message.trim() !== BAD_MESSAGE
  const conventional = /^(fix|revert)(\(.+\))?!?:|^Revert "/i.test(head.commit.message.trim())
  return mine && conventional && jsonFieldsOf(text).includes('arrivals')
}

export const apiContract: MissionDef = {
  id: 'api-contract-break',
  title: '앱에 버스 도착이 안 뜬다 (API 는 200 인데)',
  summary:
    '어제 배포 뒤 앱의 버스 도착 칸이 비었다. API 는 200 을 주는데 응답 모양이 앱과 약속한 docs/api.md 와 다르다. curl 로 재현하고, 바뀐 커밋을 찾고, 약속한 이름을 되돌려 커밋하고, 서비스를 다시 띄워 확인한다.',
  rank: '주니어',
  skill: 'HTTP · API · Git',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'linux-http',
  names: ['~/commute-api', 'docs/api.md', '~/oncall/api/cause.txt'],
  parSeconds: 480,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'repro',
      label: 'curl 로 재현: 응답에 arrivals 가 없다',
      hint: `\`curl -s ${BUS_URL} | jq .\` 로 응답을 보고 \`cat ~/commute-api/docs/api.md\` 의 약속과 비교해요. \`jq keys\` 로 키만 볼 수도 있어요.`,
      gui: 'API 클라이언트 → `버스 도착` → `보내기`. 본문의 키 이름을 docs/api.md (코드 앱으로 열기) 와 비교해요.',
      check: async (ws) => busAnswers(ws).some((r) => !keysOf(r).includes('arrivals') && keysOf(r).length > 0),
    },
    {
      id: 'cause',
      label: '이름을 바꾼 커밋을 찾아 ~/oncall/api/cause.txt 에 해시 적기',
      hint: '`cd ~/commute-api` → `git log -S arrivalList --oneline` (그 글자가 생기거나 사라진 커밋만). 맨 앞 7글자가 해시예요. `mkdir -p ~/oncall/api` → `echo 해시 > ~/oncall/api/cause.txt`.',
      gui: '소스 제어 앱에서 ~/commute-api 를 열고 기록에서 BusArrivalResponse.java 를 바꾼 커밋을 눌러 해시를 봐요. 코드 앱 위 칸에 `~/oncall/api/cause.txt` 를 쓰면 새 파일이 열려요.',
      check: async (ws) => {
        const oid = await badCommit(ws.disk)
        const text = await ws.disk.readText(CAUSE_FILE).catch(() => '')
        const words = text.match(/[0-9a-f]{7,40}/gi) ?? []
        return !!oid && words.some((w) => oid.startsWith(w.toLowerCase()))
      },
      async stuck(ws) {
        const text = await ws.disk.readText(CAUSE_FILE).catch(() => null)
        if (text === null) return null
        const oid = await badCommit(ws.disk)
        if (!oid) return null
        const log = await git.log({ fs: ws.disk.fs, dir: API_SRC_DIR })
        const named = (text.match(/[0-9a-f]{7,40}/gi) ?? []).map((w) =>
          log.find((c) => c.oid.startsWith(w.toLowerCase())),
        )
        const other = named.find(Boolean)
        if (other)
          return `적은 해시는 "${other.commit.message.trim()}" 커밋이에요. 필드 이름을 바꾼 커밋을 찾아요: \`git log -S arrivalList --oneline\`.`
        return null
      },
    },
    {
      id: 'fix',
      label: '약속한 이름 arrivals 로 되돌려 fix: 커밋',
      hint: '`code ~/commute-api/src/main/java/commute/api/BusArrivalResponse.java` 에서 `arrivalList` 를 `arrivals` 로 (필드와 getter). 또는 필드 위에 `@JsonProperty("arrivals")`. 그다음 `git add .` → `git commit -m "fix: 버스 응답 arrivals 이름 되돌리기"`. `git revert <해시>` 도 같은 결과예요.',
      gui: '코드 앱으로 고쳐 저장하고, 소스 제어 앱 `변경` 탭에서 스테이지 → 메시지 `fix: …` → 커밋.',
      check: fixedAtHead,
      async stuck(ws) {
        const working = await ws.disk.readText(BUS_DTO).catch(() => '')
        const head = await headCommit(ws.disk)
        if (jsonFieldsOf(working).includes('arrivals') && !(await fixedAtHead(ws))) {
          if (
            head &&
            /^(fix|revert)/i.test(head.commit.message) === false &&
            head.commit.message.trim() !== 'chore: 로그 레벨 설정'
          )
            return '커밋 메시지는 회사 규칙대로 `fix: …` 로 시작해요. `git commit --amend -m "fix: …"` 로 고칠 수 있어요.'
          return '파일은 고쳤어요. 아직 커밋하지 않았어요: `git add .` → `git commit -m "fix: …"`.'
        }
        return null
      },
    },
    {
      id: 'deploy',
      label: '서비스 다시 띄우고 (배포) curl 로 arrivals 확인',
      hint: '이 서버는 다시 켤 때 소스를 읽어요 (배포). `systemctl restart commute-api` → `bash ~/commute-api/contract/test_bus.sh` 가 PASS, `curl -s … | jq .arrivals` 로 버스가 보이면 끝.',
      gui: '서버 관리 앱 `개요` 의 commute-api `재시작` → API 클라이언트에서 `버스 도착` 을 다시 보내요.',
      check: async (ws) => {
        const fields = (await readService(ws.disk)).busFields ?? ['arrivals']
        const last = busAnswers(ws).at(-1)
        return fields.includes('arrivals') && !!last && keysOf(last).includes('arrivals')
      },
      async stuck(ws) {
        const fields = (await readService(ws.disk)).busFields ?? ['arrivals']
        if (!fields.includes('arrivals') && (await fixedAtHead(ws)))
          return '커밋만으로는 돌고 있는 서버가 안 바뀌어요. `systemctl restart commute-api` 로 다시 띄워야 새 코드가 올라가요 (이 PC 의 배포).'
        return null
      },
    },
  ],

  solution: [
    {
      title: '재현',
      commands: [
        `curl -s ${BUS_URL} | jq keys`,
        'cat ~/commute-api/docs/api.md',
        'bash ~/commute-api/contract/test_bus.sh',
      ],
      text: 'API 는 200 인데 arrivals 대신 arrivalList 가 와요. 앱은 arrivals 를 읽으니 빈 칸이에요. 상태 코드만 보면 놓치는 장애예요.',
    },
    {
      title: '원인 커밋',
      commands: [
        'cd ~/commute-api',
        'git log -S arrivalList --oneline',
        'mkdir -p ~/oncall/api',
        'git log -S arrivalList --oneline > ~/oncall/api/cause.txt',
      ],
      text: '`-S 글자` 는 그 글자가 생기거나 사라진 커밋만 보여 줘요. 어제 저녁 박지훈 님의 정리 커밋이에요.',
    },
    {
      title: '약속한 이름으로',
      commands: ['cat src/main/java/commute/api/BusArrivalResponse.java'],
      text: 'API 이름은 쓰는 쪽과의 약속이에요. 바꾸려면 새 이름을 더하고, 앱이 옮긴 뒤에 옛 이름을 빼요.',
    },
    {
      title: '마저 고치고 커밋',
      commands: [
        "sed -i 's/arrivalList/arrivals/g' src/main/java/commute/api/BusArrivalResponse.java",
        "sed -i 's/getArrivalList/getArrivals/' src/main/java/commute/api/BusArrivalResponse.java",
        'git add .',
        'git commit -m "fix: 버스 응답 필드 이름을 arrivals 로 되돌리기"',
      ],
      text: '필드와 getter 를 모두 되돌려요.',
    },
    {
      title: '배포 · 확인',
      commands: [
        'systemctl restart commute-api',
        'bash contract/test_bus.sh',
        `curl -s ${BUS_URL} | jq '.arrivals[0]'`,
      ],
      text: '다시 띄우면 새 코드가 올라가요. 계약 테스트가 PASS 면 앱도 다시 버스를 보여 줘요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '앱에 버스 도착이 안 뜬다고 민원이 들어왔어요. 서버는 200 을 준다는데. 직접 curl 로 확인해 봐요. 소스는 ~/commute-api.',
      },
      {
        from: 'seojun',
        text: '앱은 docs/api.md 대로 arrivals 를 읽어요. 어제부터 빈 배열로 보여요... 제 쪽은 안 바꿨어요!',
      },
    ],
    steps: {
      repro: [
        {
          from: 'devil',
          text: '이름이 바뀌었네요. 누가 언제 바꿨는지 커밋을 찾아서 ~/oncall/api/cause.txt 에 적어요.',
        },
      ],
      cause: [
        { from: 'park', text: '아 제가 어제 정리하면서 바꿨어요... 앱이 그 이름을 쓰는 줄 몰랐어요. 되돌려 주세요!' },
      ],
      fix: [
        { from: 'devil', text: '커밋했으면 배포까지. `systemctl restart commute-api` 하고 다시 curl 로 확인해요.' },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '복구됐네요. 상태 코드가 200 이어도 모양이 틀리면 장애예요. 계약 테스트를 CI 에 넣자고 최유나 님께 말해 둘게요.',
      },
    ],
  },
}
