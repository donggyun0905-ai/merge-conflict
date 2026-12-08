/**
 * 기술 소식: what the tech world talked about today, told by the colleague who knows the field.
 * Shared by the server (src/cloud/news.ts) and the game, so it stays free of browser code.
 */

/** The fields news is sorted into; each has a colleague who brings it (see `newsSender`). */
export type NewsTopic = 'stream' | 'sql' | 'data' | 'linux' | 'security' | 'git' | 'front' | 'arch'

export const newsTopics: NewsTopic[] = ['stream', 'sql', 'data', 'linux', 'security', 'git', 'front', 'arch']

export const topicNames: Record<NewsTopic, string> = {
  stream: 'Kafka · 스트리밍 · 캐시',
  sql: 'SQL · 데이터베이스',
  data: 'Python · 데이터',
  linux: 'Linux · 인프라',
  security: '보안',
  git: 'Git · CI',
  front: '프런트엔드',
  arch: '아키텍처 · AI',
}

/** Who tells each field's news in the morning (the roadmap's list). */
export const newsSender: Record<NewsTopic, string> = {
  stream: 'jiyoon',
  sql: 'sungho',
  data: 'haneul',
  linux: 'taesik',
  security: 'bora',
  git: 'yuna',
  front: 'seojun',
  arch: 'cto',
}

export type NewsSource = 'hn' | 'github' | 'devto' | 'lobsters' | 'geeknews'

export const sourceNames: Record<NewsSource, string> = {
  hn: 'Hacker News',
  github: 'GitHub',
  devto: 'dev.to',
  lobsters: 'Lobsters',
  geeknews: 'GeekNews',
}

/** One piece of news: never the article itself, only its title, link and a short line. */
export interface NewsItem {
  id: string
  /** KST date it was collected, "2026-12-07". */
  date: string
  source: NewsSource
  title: string
  url: string
  topic: NewsTopic
  /** The technology it is about, e.g. "SQLite". */
  tech: string
  /** One line in Korean (empty when the summary step could not run). */
  summary: string
  /**
   * 8-12: a question from the title and summary only, written by Groq when the news is collected
   * (D1 `news.quiz`). The game checks it with `quizOk` and uses the field's question bank when it
   * is missing.
   */
  quiz?: { q: string; choices: string[]; answer: number; why: string }
}

export const NEWS_LIMITS = { title: 160, url: 500, tech: 40, summary: 120, perDay: 8 }

/** Words in a title that place it in a field, for when there is no summary step. */
export const topicWords: [NewsTopic, RegExp][] = [
  ['security', /\b(security|vulnerab|CVE|exploit|malware|phishing|auth|OAuth|passkey|encrypt|breach|ransomware)/i],
  ['stream', /\b(Kafka|stream|Flink|Redis|cache|queue|pub\/?sub|event[- ]driven|RabbitMQ|NATS)/i],
  ['sql', /\b(SQL|Postgres|PostgreSQL|MySQL|SQLite|database|DuckDB|index|query|ClickHouse|Mongo)/i],
  ['data', /\b(Python|pandas|Polars|dataframe|notebook|Jupyter|ETL|pipeline|Spark|Airflow|dbt|data)/i],
  ['git', /\b(Git|GitHub|GitLab|CI|CD|pull request|merge|commit|monorepo|Actions)\b/i],
  ['linux', /\b(Linux|kernel|systemd|shell|bash|Docker|container|Kubernetes|k8s|server|disk|filesystem|NixOS)/i],
  ['front', /\b(JavaScript|TypeScript|React|Vue|Svelte|CSS|HTML|browser|frontend|web ?app|Vite|Node)/i],
  ['arch', /\b(AI|LLM|GPT|Claude|model|agent|MCP|architecture|microservice|design|scal|distributed|Rust|Go)\b/i],
]

/** The field a title most likely belongs to, or null if nothing matches. */
export function topicOf(text: string): NewsTopic | null {
  for (const [topic, words] of topicWords) if (words.test(text)) return topic
  return null
}

/**
 * Kept in the game for when the server is off or has nothing yet: lasting news (well-known tools
 * and practices), told the same way. Links go to the projects' own pages.
 */
export const fallbackNews: Omit<NewsItem, 'id' | 'date'>[] = [
  {
    source: 'github',
    title: 'apache/kafka',
    url: 'https://github.com/apache/kafka',
    topic: 'stream',
    tech: 'Kafka',
    summary: '파티션과 컨슈머 그룹으로 이벤트를 나눠 읽는 스트리밍 플랫폼. 요즘은 ZooKeeper 없이 KRaft로 돌아요.',
  },
  {
    source: 'github',
    title: 'duckdb/duckdb',
    url: 'https://github.com/duckdb/duckdb',
    topic: 'sql',
    tech: 'DuckDB',
    summary: '서버 없이 파일 하나로 도는 분석용 SQL 엔진. Parquet을 바로 읽어요.',
  },
  {
    source: 'github',
    title: 'pola-rs/polars',
    url: 'https://github.com/pola-rs/polars',
    topic: 'data',
    tech: 'Polars',
    summary: 'Rust로 만든 데이터프레임 라이브러리. 지연 실행으로 큰 데이터도 빠르게 다뤄요.',
  },
  {
    source: 'github',
    title: 'systemd/systemd',
    url: 'https://github.com/systemd/systemd',
    topic: 'linux',
    tech: 'systemd',
    summary: '리눅스 서비스를 띄우고 로그를 모으는 관리자. journalctl로 서비스별 로그를 봐요.',
  },
  {
    source: 'github',
    title: 'OWASP/Top10',
    url: 'https://github.com/OWASP/Top10',
    topic: 'security',
    tech: 'OWASP Top 10',
    summary: '웹 서비스에서 가장 흔한 보안 위험 열 가지. 접근 제어 실패가 늘 상위권이에요.',
  },
  {
    source: 'github',
    title: 'git/git',
    url: 'https://github.com/git/git',
    topic: 'git',
    tech: 'Git',
    summary: '버전 관리의 표준. switch · restore처럼 역할이 분명한 새 명령이 자리 잡았어요.',
  },
  {
    source: 'github',
    title: 'vuejs/core',
    url: 'https://github.com/vuejs/core',
    topic: 'front',
    tech: 'Vue',
    summary: '반응형 상태와 컴포넌트로 화면을 만드는 프레임워크. 이 게임도 Vue로 만들었어요.',
  },
  {
    source: 'github',
    title: 'modelcontextprotocol/specification',
    url: 'https://github.com/modelcontextprotocol/specification',
    topic: 'arch',
    tech: 'MCP',
    summary: 'AI 모델이 도구와 데이터에 붙는 방식을 맞추는 공개 규약.',
  },
  {
    source: 'github',
    title: 'redis/redis',
    url: 'https://github.com/redis/redis',
    topic: 'stream',
    tech: 'Redis',
    summary: '메모리에 두는 키-값 저장소. 캐시는 TTL과 메모리 정책을 같이 정해야 해요.',
  },
  {
    source: 'github',
    title: 'postgres/postgres',
    url: 'https://github.com/postgres/postgres',
    topic: 'sql',
    tech: 'PostgreSQL',
    summary: '확장이 강한 관계형 DB. EXPLAIN ANALYZE로 느린 쿼리의 실행 계획을 봐요.',
  },
]
