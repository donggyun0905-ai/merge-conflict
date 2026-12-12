import { rowY, rows } from './helpers'
import type { DiagramDef, DNode, Tone } from './types'

const LOG_H = 24
const LOG_GAP = 6
const logY = (i: number) => rowY(20, i, LOG_H, LOG_GAP)
const stage = (id: string, y: number, label: string, tone?: Tone): DNode => ({
  id,
  kind: 'box',
  x: 400,
  y,
  w: 160,
  h: 32,
  label,
  ...(tone ? { tone } : {}),
})

/** Log lines shrinking as they pass grep → tail through a pipe. */
const linuxLogs: DiagramDef = {
  id: 'linux-logs',
  title: '파이프를 지나며 줄어드는 로그',
  width: 640,
  height: 250,
  nodes: [
    ...rows(
      'l',
      16,
      20,
      300,
      [
        '09:00 INFO 서버 시작',
        '09:01 ERROR db 시간 초과',
        '09:02 INFO 요청 처리',
        '09:03 WARN 응답 느림',
        '09:04 ERROR db 시간 초과',
        '09:05 ERROR 외부 API 실패',
        '09:06 ERROR db 시간 초과',
      ],
      { h: LOG_H, gap: LOG_GAP },
    ),
    stage('file', 20, 'app.log'),
  ],
  steps: [
    {
      cmd: 'tail -n 20 app.log',
      say: '로그는 시간순으로 한 줄씩 쌓여요. **최근 기록은 맨 아래**예요.',
      glow: ['l7'],
    },
    {
      cmd: 'grep ERROR app.log',
      say: '`grep ERROR` 는 ERROR 가 든 줄만 남겨요.',
      add: [stage('grep', 80, 'grep ERROR'), { id: 'e1', kind: 'edge', from: 'file', to: 'grep' }],
      token: { along: ['file', 'grep'] },
      remove: ['l1', 'l3', 'l4'],
      move: [
        { id: 'l2', y: logY(0) },
        { id: 'l5', y: logY(1) },
        { id: 'l6', y: logY(2) },
        { id: 'l7', y: logY(3) },
      ],
      glow: ['grep'],
    },
    {
      cmd: 'grep ERROR app.log | tail -n 3',
      say: '`|` 는 앞 결과를 뒤 명령에 넘겨요. `tail -n 3` 은 끝 3줄 (최근 3개).',
      add: [stage('tail', 140, 'tail -n 3'), { id: 'e2', kind: 'edge', from: 'grep', to: 'tail' }],
      token: { along: ['file', 'grep', 'tail'] },
      remove: ['l2'],
      move: [
        { id: 'l5', y: logY(0) },
        { id: 'l6', y: logY(1) },
        { id: 'l7', y: logY(2) },
      ],
      glow: ['tail'],
    },
    {
      cmd: 'grep ERROR app.log | wc -l',
      say: '끝을 `wc -l` 로 바꾸면 줄 대신 **개수** (4) 가 나와요.',
      relabel: [{ id: 'tail', label: 'wc -l' }],
      remove: ['l5', 'l6', 'l7'],
      add: [{ id: 'n', kind: 'box', x: 16, y: logY(0), w: 300, h: LOG_H, label: '4', tone: 'sky' }],
      token: { along: ['file', 'grep', 'tail'] },
      glow: ['n'],
    },
    {
      cmd: 'grep ERROR app.log > ~/errors.txt',
      say: '`>` 는 화면 대신 **파일**로 보내요. `>>` 는 파일 끝에 덧붙여요.',
      remove: ['tail', 'e2', 'n'],
      add: [stage('out', 140, '~/errors.txt', 'sky'), { id: 'e3', kind: 'edge', from: 'grep', to: 'out', label: '>' }],
      token: { along: ['file', 'grep', 'out'] },
      glow: ['out'],
    },
  ],
}

/** The disk fills with logs, du finds the culprit, cleaning and a restart bring the service back. */
const linuxDisk: DiagramDef = {
  id: 'linux-disk',
  title: '디스크가 차면 서버가 멈춰요',
  width: 640,
  height: 240,
  nodes: [
    { id: 'disk', kind: 'bar', x: 20, y: 40, w: 300, value: 60, max: 100, label: '디스크 /var 사용량 (%)' },
    { id: 'svc', kind: 'box', x: 420, y: 26, w: 200, h: 40, label: 'commute-api: 실행 중', tone: 'sky' },
    ...rows('d', 20, 96, 300, ['app/  1.2G', 'log/  38G', 'tmp/  0.4G']),
  ],
  steps: [
    { say: '로그가 쌓이면 디스크가 차요. 지금 60% 예요.', glow: ['disk'] },
    {
      cmd: 'df -h',
      say: '`df -h` 의 **Use%** 가 100%. 로그를 못 써서 서버가 **멈췄어요**.',
      bars: [{ id: 'disk', value: 100 }],
      relabel: [{ id: 'svc', label: 'commute-api: 멈춤' }],
      tone: [{ id: 'svc', tone: 'warn' }],
      glow: ['disk', 'svc'],
    },
    {
      cmd: 'du -sh /var/*',
      say: '`du -sh` 로 폴더 크기를 보면 범인은 `log/` 예요.',
      tone: [{ id: 'd2', tone: 'warn' }],
      glow: ['d2'],
    },
    {
      cmd: 'rm /var/log/commute-api/app.log.*',
      say: '쓰는 중인 `app.log` 는 두고, 날짜별 옛 로그 `app.log.*` 만 지워요.',
      relabel: [{ id: 'd2', label: 'log/  2G' }],
      tone: [{ id: 'd2', tone: 'plain' }],
      bars: [{ id: 'disk', value: 45 }],
      glow: ['disk'],
    },
    {
      cmd: 'systemctl restart commute-api',
      say: '`systemctl restart` 로 다시 켜요. 설정 파일도 이때 다시 읽어요.',
      relabel: [{ id: 'svc', label: 'commute-api: 실행 중' }],
      tone: [{ id: 'svc', tone: 'sky' }],
      glow: ['svc'],
    },
    {
      say: '다시 안 차게 **logrotate** 로 옛 로그를 자동으로 압축 · 삭제해요.',
      add: [
        { id: 'rot', kind: 'box', x: 420, y: 130, w: 200, h: 40, label: 'logrotate (매일)', tone: 'sky' },
        { id: 'e', kind: 'edge', from: 'rot', to: 'd2', dashed: true },
      ],
      glow: ['rot'],
    },
  ],
}

/** One request and its answer: what curl sends (method, path, headers, body) and the status that comes back. */
const httpRequest: DiagramDef = {
  id: 'http-request',
  title: '요청 하나, 응답 하나',
  width: 640,
  height: 260,
  nodes: [
    { id: 'cli', kind: 'box', x: 20, y: 30, w: 150, h: 44, label: 'curl (내 PC)' },
    { id: 'srv', kind: 'box', x: 470, y: 30, w: 150, h: 44, label: 'commute-api :8080' },
    { id: 'go', kind: 'edge', from: 'cli', to: 'srv' },
  ],
  steps: [
    {
      cmd: 'curl localhost:8080/actuator/health',
      say: '주소는 **호스트:포트** + **경로**. 메서드를 안 쓰면 `GET` (읽기) 이에요.',
      add: [
        {
          id: 'req',
          kind: 'code',
          x: 20,
          y: 100,
          lines: ['GET /actuator/health HTTP/1.1', 'Host: localhost:8080', 'Accept: */*'],
        },
      ],
      token: { along: ['cli', 'srv'], label: 'GET' },
      glow: ['srv'],
    },
    {
      cmd: 'curl -i localhost:8080/actuator/health',
      say: '응답의 첫 줄은 **상태 코드**. 2xx 성공, 4xx 내 요청이 틀림, 5xx 서버 문제.',
      add: [
        {
          id: 'res',
          kind: 'code',
          x: 340,
          y: 100,
          lines: ['HTTP/1.1 200', 'Content-Type: application/json', '', '{"status":"UP"}'],
        },
        { id: 'back', kind: 'edge', from: 'srv', to: 'cli', dashed: true, label: '200' },
      ],
      token: { along: ['srv', 'cli'], label: '200' },
      tone: [{ id: 'srv', tone: 'sky' }],
    },
    {
      cmd: "curl 'localhost:8080/api/bus?station=1'",
      say: '`?` 뒤는 **쿼리 파라미터**. 없는 정류장이면 서버가 `404` 로 답해요.',
      relabel: [{ id: 'back', label: '404' }],
      token: { along: ['cli', 'srv', 'cli'], label: '404' },
      tone: [{ id: 'srv', tone: 'warn' }],
    },
    {
      cmd: `curl --json '{"station":"228000710"}' localhost:8080/api/favorites`,
      say: '`POST` 는 만들기. 본문이 JSON 이면 `Content-Type: application/json` 헤더가 필요해요.',
      remove: ['req'],
      add: [
        {
          id: 'post',
          kind: 'code',
          x: 20,
          y: 100,
          lines: ['POST /api/favorites HTTP/1.1', 'Content-Type: application/json', '', '{"station":"228000710"}'],
        },
      ],
      relabel: [{ id: 'back', label: '201' }],
      token: { along: ['cli', 'srv', 'cli'], label: 'POST' },
      tone: [{ id: 'srv', tone: 'sky' }],
    },
    {
      cmd: 'curl -s https://api.dativus.internal/v1/me',
      say: '사내 API 는 `Authorization: Bearer 토큰` 이 없으면 `401` (누구인지 모름).',
      relabel: [
        { id: 'srv', label: 'api.dativus.internal' },
        { id: 'back', label: '401' },
      ],
      token: { along: ['cli', 'srv', 'cli'], label: '401' },
      tone: [{ id: 'srv', tone: 'warn' }],
    },
    {
      cmd: "curl -s … | jq '.arrivals[0].route'",
      say: '`-s` 로 진행 표시를 끄고 `jq` 로 JSON 에서 필요한 값만 꺼내요.',
      relabel: [
        { id: 'srv', label: 'commute-api :8080' },
        { id: 'back', label: '200' },
      ],
      tone: [{ id: 'srv', tone: 'sky' }],
      add: [{ id: 'jq', kind: 'box', x: 20, y: 210, w: 150, h: 32, label: '"7770"', tone: 'sky' }],
      glow: ['jq'],
    },
  ],
}

export const linuxDiagrams: DiagramDef[] = [linuxLogs, linuxDisk, httpRequest]
