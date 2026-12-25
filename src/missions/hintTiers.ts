import { ranks } from '../data/ranks'
import { chapterById } from '../data/textbook'
import { difficulty } from './difficulty'
import type { MissionDef, MissionStep } from './types'

/**
 * A step's hint in parts (난이도 기본): where to look, then how, then what the command looks like. The hints
 * are written once, in full (매우 쉬움 shows them so); the parts are cut from them. The higher the rank, the
 * less the last part says:
 * - 인턴 and 기초 교육: the full hint at once, they are being taught;
 * - 주니어: the third part is the full hint;
 * - 미들: the third part is the command with blanks for its values;
 * - 시니어: the third part is only the bare outline of the command (with expressions for code to write);
 * - 리드 · CTO: no third part.
 */
type Shown = 'full' | 'blanks' | 'outline' | 'none'

const lastPart = (m: MissionDef): Shown => {
  const rank = ranks.find((r) => r.name === m.rank)?.id
  if (rank === 'mid') return 'blanks'
  if (rank === 'senior') return 'outline'
  return rank === 'lead' || rank === 'cto' ? 'none' : 'full'
}

const SHELL =
  /^(\.\/|~\/bin\/|\S+=\S* )?(beeline|yarn|parquet|bash|sh|nc|dig|ping|ip|ss|netstat|less|more|vim|vi|nano|stat|file|date|sudo|tree|code|cd|ls|cat|git|gh|echo|mkdir|grep|zgrep|curl|python3?|pytest|psql|systemctl|journalctl|gw|vpn|ssh|scp|ssh-keygen|ssh-copy-id|cp|mv|rm|touch|chmod|head|tail|wc|sort|uniq|awk|sed|cut|find|du|df|ps|kill|docker|kubectl|hdfs|spark-submit|airflow|redis-cli|mongosh|kafka-[a-z-]+(\.sh)?|duckdb|aws|logcli|promtool|amtool|terraform|jq|doccheck|mmdc|erd|dbt|hive|trino|crontab|tar|gzip|zcat|diff|tee|xargs|env|export|hostname|spc|ticket|board|boss)(?=\s|$)/
const SQL =
  /^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH|BEGIN|COMMIT|ROLLBACK|EXPLAIN|GRANT|REVOKE|COPY|MSCK|MERGE)\b/i
/** `db.orders.find(…)`; `db.sleep(5)` is a method of the player's own Python. */
const MONGO = /^db\.(\w+\.\w+|runCommand|getSiblingDB|version)\(/

/** The SQL words that carry the idea of a query, in the order they come. */
const SQL_WORDS =
  /\b(CREATE (?:OR REPLACE )?(?:UNIQUE )?(?:TABLE|VIEW|INDEX|MATERIALIZED VIEW)|ALTER TABLE|INSERT INTO|INSERT OVERWRITE|ON CONFLICT|DO NOTHING|DO UPDATE|UPDATE|DELETE FROM|DISTINCT ON|SELECT DISTINCT(?! ON)|SELECT|FROM|LEFT JOIN|FULL JOIN|JOIN|NOT IN|(?<!IF )NOT EXISTS|(?<!IF |IF NOT |NOT )EXISTS|WHERE|GROUP BY|HAVING|ORDER BY|PARTITION BY|OVER|LIMIT|UNION ALL|UNION|WITH RECURSIVE|WITH|MERGE INTO|MSCK REPAIR TABLE|CREATE (?:OR REPLACE )?FUNCTION|CREATE (?:OR REPLACE )?TRIGGER|DROP TRIGGER|DROP VIEW|DROP TABLE|DROP INDEX|DETACH PARTITION|ATTACH PARTITION|TRUNCATE|CREATE EXTERNAL TABLE|SHOW PARTITIONS|DROP COLUMN|EXPLAIN|ROW_NUMBER|RANK|LAG|LEAD|COUNT|SUM|MIN|MAX|AVG|COALESCE|NULLIF|FOR UPDATE|SKIP LOCKED|RETURNING|FOR VERSION AS OF|DROP CONSTRAINT|ADD CONSTRAINT|DROP PARTITION|CASE)\b/gi
/** What shapes a query, without the words every query has. */
const SQL_KEY = /^(SELECT|FROM|WHERE|COUNT|SUM|MIN|MAX|AVG|OVER|LIMIT)$/i

/** `df = pd.read_csv(…)` and `with DAG(…)` are Python, whatever `df` is in a shell and WITH in SQL. */
const isCode = (c: string) =>
  !/^(\w+ = |with \w+[(:]|COPY (?:--from=\S+ )?[^\s('"]+ \S+$)/.test(c) &&
  (SHELL.test(c) || SQL.test(c) || MONGO.test(c))
/** Reading a file, moving about, running a test, saving work: nothing worked out is given away. */
const harmless = (c: string) =>
  /^python3 [\w./-]+\.py\b[^|;&]*$/.test(c) ||
  /^bash [~\w./-]+\.sh$/.test(c) ||
  (!/[|>]/.test(c) &&
    (/^(cd|ls|cat|less|head|tail|code|pwd|tree|mkdir|crontab -[le]|date|exit|board|boss)\b/.test(c) ||
      /^pytest( -\w+)* \S*$/.test(c) ||
      /^git (add|status|log|diff|commit|push|pull|switch|show)\b/.test(c) ||
      /^(gh run list|gh pr list|terraform (init|plan|state list)|kubectl( -n \S+)? get \w+)$/.test(c)))

/** Splits at | && ; and →, outside quotes. */
function stages(line: string): { text: string; sep: string }[] {
  const out: { text: string; sep: string }[] = []
  let quote = ''
  let cur = ''
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (quote) {
      if (ch === quote) quote = ''
      cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      cur += ch
    } else {
      const sep = /^( && | \|\| | \| |; )/.exec(line.slice(i))?.[1]
      if (sep) {
        out.push({ text: cur, sep })
        cur = ''
        i += sep.length - 1
      } else cur += ch
    }
  }
  out.push({ text: cur, sep: '' })
  return out
}

const words = (line: string) => line.match(/(?:[^\s"']|"[^"]*"|'[^']*')+/g) ?? []
/** `kubectl rollout undo`, `git cherry-pick`, `aws s3api put-bucket-policy`: the program and its verbs. */
const VERBS: Record<string, number> = {
  kubectl: 2,
  git: 1,
  gh: 2,
  docker: 1,
  aws: 2,
  hdfs: 2,
  airflow: 2,
  gw: 2,
  promtool: 2,
  amtool: 3,
  terraform: 2,
  dbt: 1,
  systemctl: 1,
  logcli: 1,
  yarn: 2,
  crontab: 0,
  ticket: 1,
  spc: 1,
  parquet: 1,
  vpn: 1,
}
const isFlag = (w: string) => /^--?[A-Za-z]/.test(w) && !/['"]/.test(w.split('=')[0]!)
const flagName = (w: string) => w.split('=')[0]!

function verb(stage: string): string {
  const w = words(stage.trim())
  const [cmd = ''] = w
  // What these two do is the word inside: `redis-cli SET`, `mongosh createIndex`.
  if (cmd === 'redis-cli')
    return [cmd, ...w.slice(1).filter((x) => /^(--)?[A-Za-z]{2,}$/.test(x))].slice(0, 2).join(' ')
  if (cmd === 'mongosh') {
    const does = /\bdb\.\w+\.(\w+)\(/.exec(stage)?.[1] ?? /\b(collMod)\b/.exec(stage)?.[1]
    return does ? `${cmd} ${does}` : cmd
  }
  const want = VERBS[cmd] ?? 0
  const rest: string[] = []
  for (let i = 1; i < w.length && rest.length < want; i++) {
    if (isFlag(w[i]!)) {
      if (/^(-n|--namespace)$/.test(w[i]!)) i++
      if (cmd === 'hdfs') rest.push(w[i]!)
      continue
    }
    if (/^[a-z][\w-]*$/.test(w[i]!)) rest.push(w[i]!)
    else break
  }
  return [cmd, ...rest].join(' ')
}

/** The query's words, not the ones inside its values ('/rank' is no RANK). */
const sqlWords = (sql: string) =>
  [...sql.replace(/'[^']*'/g, "''").matchAll(SQL_WORDS)]
    .map((m) => m[1]!.toUpperCase())
    // A table split in parts is not a window over rows.
    .filter((w) => w !== 'PARTITION BY' || !/^CREATE TABLE/i.test(sql.trim()))

const sqlOutline = (sql: string) => {
  const got = sqlWords(sql)
  if (!got.length) got.push(sql.trim().split(/\s+/)[0]!.toUpperCase())
  return got.filter((w, i) => w !== got[i - 1]).join(' … ') + ' …'
}
/** A query handed to a tool in quotes. */
const inner = (line: string) => /(?:-c|-e|--execute|--eval)\s+(["'])([\s\S]*?)\1/.exec(line)?.[2] ?? null

/** The command with its values taken out: `awk … FILE | sort -rn | head -1`. */
function outline(code: string, keepFlags: boolean): string {
  if (SQL.test(code)) return sqlOutline(code)
  if (MONGO.test(code)) return (code.match(/^db\.\w+(\.\w+)?\(/)?.[0] ?? 'db.…(') + '…)'
  return stages(code)
    .map(({ text, sep }) => {
      const to = /(>{1,2})\s*([^\s"']+)\s*$/.exec(text)
      const asked = to ? text.slice(0, to.index) : text
      // What runs inside the container has flags of its own: `docker run --rm app:1.0 ls -a`.
      const w = words(/^\s*docker run\b/.test(asked) ? asked.replace(/^(.*\s[a-z][\w./-]*:[\w.-]+)\s.*$/, '$1') : asked)
      const head = verb(text)
      const query = inner(text)
      const flags = keepFlags ? w.slice(1).filter(isFlag).map(flagName) : []
      const shown = [...new Set(flags)].filter((f) => !head.includes(f))
      const args = w.length > head.split(' ').length + shown.length
      // A query without the flag that hands it over (psql -c) would be another command.
      const handed = /\s(-c|-e|--execute)\s/.exec(text)?.[1]
      const asks = handed && !shown.includes(handed) ? ` ${handed}` : ''
      const body = query && SQL.test(query.trim()) ? `${asks} "${sqlOutline(query)}"` : args ? ' …' : ''
      return `${head}${shown.map((f) => ` ${f}`).join('')}${body}${to ? ` ${to[1]} ${to[2]}` : ''}${sep}`
    })
    .join('')
}

/** For the second part: which tools, or which ideas of SQL. */
function toolsIn(code: string): string[] {
  const query = SQL.test(code) ? code : inner(code)
  const out = SQL.test(code)
    ? []
    : MONGO.test(code)
      ? [/\.(\w+)\(/.exec(code)?.[1] ?? 'db']
      : stages(code).map((s) => verb(s.text))
  if (query && SQL.test(query.trim())) out.push(...sqlWords(query).filter((w) => !SQL_KEY.test(w)))
  // A plain SELECT has no special idea in it. `BEGIN;` and a Dockerfile's `COPY` are their own.
  return out.length ? [...new Set(out)] : [/^\w+/.exec(code)![0].toUpperCase()]
}

/** What each tool is for, said with the second part. */
const DOES: Record<string, string> = {
  awk: '줄을 칸으로 나눠 고르고 더하기',
  grep: '글자가 든 줄만 남기기',
  sort: '줄 세우기',
  uniq: '이웃한 같은 줄 묶기 (먼저 sort)',
  wc: '줄 수 세기',
  cut: '필요한 칸만 자르기',
  sed: '글자를 찾아 바꾸기',
  comm: '두 목록 견주기',
  jq: 'JSON 에서 골라 내기',
  curl: '서버에 요청 보내기',
  find: '이름 · 날짜로 파일 찾기',
  tar: '여러 파일을 하나로 묶기',
  crontab: '정한 시각에 돌리기',
  duckdb: '파일을 SQL 로 읽기',
  'git cherry-pick': '커밋 하나만 옮겨 오기',
  'git revert': '되돌리는 새 커밋 만들기',
  'git reset': '브랜치를 옛 커밋으로 옮기기',
  'git reflog': '브랜치가 지나온 자리 보기',
  'git merge': '두 갈래 합치기',
  'git blame': '줄마다 마지막으로 고친 커밋 보기',
  'git bisect': '반씩 나눠 범인 커밋 찾기',
  'kubectl describe pod': '파드가 못 뜬 까닭 (Events) 보기',
  'kubectl rollout undo': '바로 앞 버전으로 되돌리기',
  'kafka-consumer-groups.sh': '그룹이 어디까지 읽었는지 보고 옮기기',
  'kafka-console-consumer.sh': '토픽의 메시지 읽기',
  'kafka-console-producer.sh': '토픽에 메시지 넣기',
  'kafka-topics.sh': '토픽 만들고 보기',
  'GROUP BY': '같은 것끼리 묶기',
  HAVING: '묶은 뒤에 거르기',
  'NOT EXISTS': '상대편에 없는 것만',
  'NOT IN': '목록에 없는 것만',
  'mongosh collMod': '모음에 규칙 걸기',
  EXISTS: '상대편에 있는 것만',
  JOIN: '짝이 있는 줄만 잇기',
  'LEFT JOIN': '짝이 없어도 왼쪽은 남기기',
  'ORDER BY': '순서대로 세우기',
  'DISTINCT ON': '묶음마다 첫 줄만',
  'SELECT DISTINCT': '겹친 줄 하나로',
  'PARTITION BY': '줄은 둔 채 묶음마다 계산',
  ROW_NUMBER: '묶음 안에서 번호 매기기',
  LAG: '바로 앞 줄의 값',
  LEAD: '바로 뒤 줄의 값',
  'ON CONFLICT': '이미 있으면 어떻게 할지',
  'WITH RECURSIVE': '이어진 줄을 끝까지 따라가기',
  COALESCE: 'NULL 대신 쓸 값',
  CASE: '경우마다 다른 값',
  'UNION ALL': '위아래로 이어 붙이기',
  'FOR UPDATE': '고칠 줄을 먼저 잠그기',
  'CREATE UNIQUE INDEX': '같은 값이 두 번 못 들어오게',
  EXPLAIN: '어떻게 읽을지 계획 보기',
}

const CODE = /`([^`]+)`/g
/** Where an answer is written and in what form is no hint but the task itself: always told. */
const FORM = /나온 답은|줄 첫머리는|이름은 자유|형식은/

const sentences = (hint: string) => {
  // Not at a dot inside `code`.
  const codes: string[] = []
  const flat = hint.replace(CODE, (c) => `\uE000${codes.push(c) - 1}\uE001`)
  return flat
    .split(/(?<=[.?!])\s+(?=\S)|\s+(?=나온 답은|줄 첫머리는)/)
    .map((s) => s.replace(/\uE000(\d+)\uE001/g, (_, i: string) => codes[Number(i)]!))
}

/** Long expressions are the answer in other words; names and short bits are not. */
const givesAway = (c: string) =>
  /[=<>+*/%()[\]{}|]/.test(c) && /\S \S/.test(c) && !/ = \?$|^Using |^[가-힣]+ [\d/]+$/.test(c)
/** Such an expression by its name only: `r.set(…)`, `valueFrom: …`, `--conf …`; a plain formula is a blank. */
function named(c: string): string {
  const call = /^(?:\w+ = )?((?:raise |with )?(?:[A-Za-z_]\w*\.)*[A-Za-z_]\w*)\(/.exec(c) ?? /\|\| (\w+)\(/.exec(c)
  if (call) return `${call[1]}(…)`
  const word = /^(--[\w-]+|\$?[\w-]+:|RUN|CMD|ENV|FROM|ENTRYPOINT)\s/.exec(c)
  return word ? `${word[1]} …` : /^\{ \$\w+:/.test(c) ? `${c.split(':')[0]}: … }` : '___'
}

function reword(hint: string, code: (c: string) => string) {
  return hint.replace(CODE, (_, c: string) => {
    const now = code(c)
    return now ? `\`${now}\`` : ''
  })
}

function whereToLook(m: MissionDef, step: MissionStep, hint: string): string {
  const all = [...hint.matchAll(CODE)].map((x) => x[1]!).filter(isCode)
  const label = step.label
  const files = new Set<string>()
  const tables = new Set<string>()
  const tools = new Set<string>()
  for (const c of all) {
    if (/^git (add|commit|push)\b/.test(c)) {
      tools.add('git')
      continue
    }
    for (const f of c
      .replace(/>{1,2}\s*\S+/g, ' ')
      .matchAll(
        /(?<![\w.:/$=-])~?[\w./-]*[\w-]\.(?:csv|log|md|py|txt|json|jsonl|ya?ml|sh|sql|parquet|conf|properties|java|toml|ini)\b/g,
      ))
      if (!/^test_|answers\/|^kafka-/.test(f[0]) && ![...files].some((x) => x.endsWith(`/${f[0]}`))) files.add(f[0])
    if (/\b(SELECT|UPDATE|DELETE)\b/i.test(c))
      // Not a column: IS DISTINCT FROM s.sum, EXTRACT(… FROM n.next).
      for (const t of c.matchAll(/(?<!DISTINCT )\b(?:FROM|JOIN)\s+([a-z_][\w.]*)\b(?!\()/g))
        if (!label.includes(t[1]!) && /_|\w\w\./.test(t[1]!)) tables.add(t[1]!)
    for (const s of stages(c)) {
      const [cmd = ''] = words(s.text.trim())
      if (SHELL.test(cmd) && !/^(cd|echo|cat|code|mkdir|exit|python3|git)$/.test(cmd) && s.text.trim() !== 'rm')
        tools.add(cmd.replace(/\.sh$/, ''))
    }
  }
  for (const f of files) if (label.includes(f)) files.delete(f)
  const list = (s: Set<string>) =>
    [...s]
      .slice(0, 4)
      .map((x) => `\`${x}\``)
      .join(' · ')
  const cd = /`cd (~?[^`&]+)`/.exec(hint)?.[1]
  const test = /\btest_\w+\.py/.exec(`${label} ${hint}`)?.[0]
  // A step that only saves the work: the code is fixed by then.
  const saving = /커밋/.test(label) && !/고치|고쳐/.test(label)
  const chapter = chapterById[m.chapter]
  const say = [
    cd && `자리: \`${cd.trim()}\`.`,
    files.size && `볼 파일: ${list(files)}.`,
    tables.size && `볼 표: ${list(tables)}.`,
    tools.size && `쓸 도구: ${list(tools)}.`,
    test &&
      (saving ? '테스트가 모두 통과하는지 보고 커밋해요.' : `\`python3 ${test}\` 를 먼저 돌려 어디가 틀리는지 봐요.`),
  ].filter(Boolean)
  if (chapter && say.length < 2) say.push(`위키 「${chapter.title}」 장이 가장 가까운 이야기예요.`)
  return say.join(' ')
}

/** Every part of a step's hint as the difficulty has it; one part when it is told in full. */
export function hintTiers(m: MissionDef, step: MissionStep): string[] {
  const last = lastPart(m)
  if (difficulty.now === 'easy' || m.rank === '인턴' || m.id.startsWith('edu-')) return [step.hint]
  const all = sentences(step.hint)
  const form = all.filter((s) => FORM.test(s)).join(' ')
  const hint = all.filter((s) => !FORM.test(s)).join(' ')

  const own =
    step.how &&
    sentences(step.how)
      .filter((s) => !FORM.test(s))
      .join(' ')
  const used = new Set<string>()
  const keep = (c: string) => harmless(c) || /^echo\b/.test(c)
  // What a program is asked is the player's to work out: `python3 lineage.py down …`.
  const asked = (c: string) =>
    last === 'outline' || last === 'none'
      ? c.replace(/^(python3 [\w./-]+\.py(?: [a-z]\w*(?= \S))?) (?!<).+?(?=$| >)/, '$1 …')
      : c
  // Where the words alone would say nothing (`…` 면 `…`), the expressions stay.
  const prose = hint
    .replace(/고친 뒤 `[^`]*`/, '')
    .replace(CODE, '')
    .replace(/[\s.,:→]/g, '').length
  const how = reword(own ?? hint, (c) => {
    if (keep(c)) return /^echo\b/.test(c) ? outline(c, false) : asked(c)
    if (/^COPY /.test(c) && !isCode(c) && !own) return 'COPY …'
    if (!isCode(c)) return givesAway(c) && !own && prose > 20 ? named(c) : c
    const tools = toolsIn(c)
    // Mongo's find is not the shell's.
    if (!MONGO.test(c)) tools.forEach((t) => used.add(t))
    return tools.join('` · `')
  })
  const does = [...used].filter((t) => DOES[t]).slice(0, 4)
  const parts = [
    `${whereToLook(m, step, hint)} ${form}`,
    `${how}${does.length ? ` (${does.map((t) => `\`${t}\`: ${DOES[t]}`).join(', ')})` : ''}`,
  ]
  if (last === 'full') parts.push(hint)
  else if (last !== 'none')
    parts.push(
      reword(hint, (c) => {
        if (harmless(c)) return asked(c)
        return isCode(c) ? outline(c, last === 'blanks') : c
      }),
    )
  // A part that says no more than the one before is not worth asking for.
  const said = (p: string) => p.replace(/ …| \(`.*\)$/g, '')
  return parts.map((p) => p.replace(/ {2,}/g, ' ').trim()).filter((p, i, a) => p && (!i || said(p) !== said(a[i - 1]!)))
}
