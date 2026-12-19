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

/** ssh through the bastion (docs/GAPS_PLAN.md G-4a): keys, the jump, a session, scp. */
const sshBastion: DiagramDef = {
  id: 'ssh-bastion',
  title: 'bastion 을 거쳐 서버로',
  width: 640,
  height: 260,
  nodes: [
    { id: 'pc', kind: 'box', x: 20, y: 40, w: 140, h: 44, label: '내 PC' },
    { id: 'bastion', kind: 'box', x: 250, y: 40, w: 140, h: 44, label: 'bastion' },
    { id: 'web', kind: 'box', x: 480, y: 40, w: 140, h: 44, label: 'web-01' },
    { id: 'a', kind: 'edge', from: 'pc', to: 'bastion' },
    { id: 'b', kind: 'edge', from: 'bastion', to: 'web' },
  ],
  steps: [
    {
      cmd: 'ssh-keygen -t ed25519',
      say: '키는 한 쌍. **개인 키** 는 내 PC 에만, **공개 키** (`.pub`) 는 서버에 둬요.',
      add: [
        { id: 'key', kind: 'code', x: 20, y: 110, lines: ['id_ed25519      (개인, 600)', 'id_ed25519.pub  (공개)'] },
      ],
      glow: ['pc'],
    },
    {
      cmd: 'ssh-copy-id bastion',
      say: '공개 키를 서버의 `~/.ssh/authorized_keys` 에 넣어요. 이제 비밀번호 없이 키로 들어가요.',
      add: [
        { id: 'auth', kind: 'code', x: 250, y: 110, lines: ['authorized_keys', 'ssh-ed25519 AAAA… dev@dativus-pc'] },
      ],
      token: { along: ['pc', 'bastion'], label: '.pub' },
      tone: [{ id: 'bastion', tone: 'sky' }],
    },
    {
      cmd: 'ssh web-01',
      say: '안쪽 서버는 PC 에서 바로 안 열려요 (방화벽). **bastion** 만 밖을 향한 문이에요.',
      token: { along: ['pc', 'bastion'], label: 'timeout' },
      tone: [{ id: 'web', tone: 'warn' }],
    },
    {
      cmd: 'ssh -J bastion web-01',
      say: '`-J` (ProxyJump) 는 bastion 을 거쳐 web-01 까지 한 번에 가요. 키는 여전히 내 PC 의 것을 써요.',
      token: { along: ['pc', 'bastion', 'web'], label: 'ssh' },
      tone: [{ id: 'web', tone: 'sky' }],
      add: [
        { id: 'ps', kind: 'code', x: 330, y: 190, lines: ['dev@web-01:~$ hostname', 'web-01', 'dev@web-01:~$ exit'] },
      ],
    },
    {
      cmd: 'scp -J bastion web-01:/var/log/nginx/access.log .',
      say: '`scp 서버:경로 .` 은 서버 파일을 내 PC 로 복사해요. 거꾸로 쓰면 올리기.',
      token: { along: ['web', 'bastion', 'pc'], label: 'access.log' },
      glow: ['pc'],
    },
  ],
}

/** Telling the three network failures apart (docs/GAPS_PLAN.md G-4c): DNS, the path, the port. */
const networkBasics: DiagramDef = {
  id: 'network-basics',
  title: '이름 · 길 · 포트',
  width: 640,
  height: 260,
  nodes: [
    { id: 'web', kind: 'box', x: 20, y: 40, w: 140, h: 44, label: 'web-01' },
    { id: 'dns', kind: 'box', x: 250, y: 40, w: 140, h: 44, label: 'DNS' },
    { id: 'db', kind: 'box', x: 480, y: 40, w: 140, h: 44, label: 'db-01 :5432' },
    { id: 'a', kind: 'edge', from: 'web', to: 'dns' },
    { id: 'b', kind: 'edge', from: 'dns', to: 'db' },
  ],
  steps: [
    {
      cmd: 'dig +short db-01',
      say: '먼저 **이름**. DNS 가 db-01 을 IP 로 풀어 줘요. 오타면 NXDOMAIN.',
      token: { along: ['web', 'dns'], label: 'db-01?' },
      add: [{ id: 'ip', kind: 'code', x: 250, y: 110, lines: ['10.20.3.31'] }],
      glow: ['dns'],
    },
    {
      cmd: 'nc -zv db-01 5432',
      say: '그다음 **길**. 기다리다 timed out 이면 방화벽이 버린 거예요.',
      token: { along: ['web', 'dns', 'db'], label: 'timeout' },
      tone: [{ id: 'db', tone: 'warn' }],
    },
    {
      cmd: 'ss -tlnp',
      say: '**포트**. postgres 는 5432 로 듣고 있어요. 꺼졌다면 refused 예요.',
      add: [{ id: 'ss', kind: 'code', x: 330, y: 190, lines: ['LISTEN 0.0.0.0:5432 postgres'] }],
      glow: ['db'],
    },
    {
      cmd: 'sudo ufw allow from 10.20.1.11 to any port 5432',
      say: '방화벽에 **web-01 만** 허용을 더해요. 다시 nc 는 succeeded.',
      token: { along: ['web', 'dns', 'db'], label: 'succeeded' },
      tone: [{ id: 'db', tone: 'sky' }],
    },
  ],
}

/** A nightly log archive with cron (docs/GAPS_PLAN.md G-7c): crontab line → tar · gzip → find -delete. */
const cronArchive: DiagramDef = {
  id: 'cron-archive',
  title: '매일 새벽 로그 묶기',
  width: 640,
  height: 260,
  nodes: [
    { id: 'cron', kind: 'box', x: 20, y: 40, w: 140, h: 44, label: 'cron (03:00)' },
    { id: 'logs', kind: 'box', x: 250, y: 40, w: 140, h: 44, label: '*.log' },
    { id: 'arch', kind: 'box', x: 480, y: 40, w: 140, h: 44, label: 'archive/' },
    { id: 'a', kind: 'edge', from: 'cron', to: 'logs' },
    { id: 'b', kind: 'edge', from: 'logs', to: 'arch' },
  ],
  steps: [
    {
      cmd: '0 3 * * * /home/intern/bin/archive-logs.sh',
      say: 'crontab 한 줄: **분 시 일 월 요일** 다음 명령. 매일 03:00 에 돌아요.',
      glow: ['cron'],
    },
    {
      cmd: 'tar -czf archive/app-2026-03-02.tar.gz app-2026-03-02.log',
      say: '어제 로그를 **tar** 로 묶고 **gzip** (z) 으로 줄여요. 글 로그는 보통 10분의 1 이하.',
      token: { along: ['cron', 'logs', 'arch'], label: '.tar.gz' },
      glow: ['arch'],
    },
    {
      cmd: 'find archive -name "*.tar.gz" -mtime +7 -delete',
      say: '7일보다 오래된 묶음은 지워요. 먼저 -delete 없이 돌려 무엇이 지워질지 봐요.',
      add: [{ id: 'old', kind: 'code', x: 330, y: 150, lines: ['app-2026-02-20.tar.gz (지움)'] }],
      tone: [{ id: 'arch', tone: 'warn' }],
    },
    {
      cmd: 'tail /var/log/cron.log',
      say: 'cron 은 **집 폴더**에서, 화면 없이 돌아요. 돌았는지는 cron 로그, 출력은 메일 (/var/mail/dev) 로 봐요.',
      add: [
        { id: 'log', kind: 'code', x: 20, y: 190, lines: ['CRON[2412]: (dev) CMD (/home/intern/bin/archive-logs.sh)'] },
      ],
      glow: ['cron'],
    },
  ],
}

export const linuxDiagrams: DiagramDef[] = [linuxLogs, linuxDisk, httpRequest, sshBastion, networkBasics, cronArchive]
