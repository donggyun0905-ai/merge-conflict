import type { RefEntry } from './types'

/**
 * Company documents: the three tools of the 문서 작업실 as commands (docs/DOCS_PLAN.md). Every
 * example starts from a fresh home folder with the templates in ~/templates.
 */
const PLAN_BLANK = `# 프로젝트 계획서: 주문 알림
- 작성자: 나
- 작성일: 2026-03-02

## 배경

알림이 늦어요.

## 목표

빠르게.

## 범위

알림 서버.

## 일정

| 단계 | 기간 | 담당 |
| ---- | ---- | ---- |
| 설계 |      | 나   |

## 위험과 대응

- 서버가 느림
`

const FLOW = `flowchart TD
  start([새벽 5시]) --> read[주문 읽기]
  read --> q{주문이 있나?}
  q -->|있음| agg[집계]
  q -->|없음| stop([끝])
`

const BROKEN = `flowchart TD
  a[주문 읽기] -->
`

const RUNS =
  [
    'run_date,job,status',
    '2026-03-01,load,success',
    '2026-03-01,build,failed',
    '2026-03-02,load,success',
    '2026-03-02,build,success',
  ].join('\n') + '\n'

const DASH = `{
  "title": "배치 현황",
  "panels": [
    {
      "title": "실패율",
      "type": "stat",
      "sql": "SELECT round(100.0 * count(*) FILTER (WHERE status = 'failed') / count(*), 1) AS fail_rate FROM 'runs.csv'",
      "unit": "%",
      "threshold": { "value": 5, "above": true }
    }
  ]
}
`

const DASH_WRONG = `{
  "title": "배치 현황",
  "panels": [
    {
      "title": "일별 실행 수",
      "type": "barchart",
      "sql": "SELECT CAST(run_date AS DATE) AS d, count(*) AS runs FROM 'runs.csv' GROUP BY d ORDER BY d"
    }
  ]
}
`

export const docsEntries: RefEntry[] = [
  {
    id: 'doccheck',
    name: 'doccheck',
    summary: '회사 문서 템플릿대로 썼는지 검토 받기',
    syntax: ['doccheck --templates', 'doccheck 문서.md', 'cp ~/templates/plan.md 새문서.md'],
    body: '회사 문서는 Confluence · Notion 템플릿으로 시작해요 (계획서 · 설계 문서 · 회의록 · 주간 보고). `doccheck` 는 팀장이 처음 보는 것들을 미리 봐 줘요: 안 채운 칸 (TODO · 괄호), 숫자 없는 목표, 범위 밖, 일정의 담당 · 날짜, 대응 없는 위험. 첫 줄 `# 종류:` 로 어떤 문서인지 알아봐요.',
    options: [
      ['--templates, -t', '템플릿 목록 (문서 · 그림 · 대시보드)'],
      ['파일 여러 개', '한 번에 여러 문서를 검토'],
    ],
    examples: [
      {
        title: '템플릿 고르기',
        steps: [
          {
            cmd: 'doccheck --templates',
            out: '~/templates/plan.md      프로젝트 계획서: 일을 시작하기 전에: 왜 · 무엇을 · 언제까지 · 누가\n~/templates/design.md    설계 문서: 만들기 전에 구조를 리뷰받을 때 (Design Doc)\n~/templates/minutes.md   회의록: 회의가 끝나면 바로: 정한 것과 누가 언제까지 할지\n~/templates/weekly.md    주간 보고: 금요일: 한 일 · 할 일 · 지표 · 도움 필요\n~/templates/flowchart.mmd 흐름도: 일이 일어나는 순서와 갈림길 (배치 · 업무 절차)\n~/templates/architecture.mmd 구조도: 시스템이 어떤 서버 · 저장소로 되어 있고 데이터가 어디로 흐르는지\n~/templates/sequence.mmd 시퀀스 다이어그램: 누가 누구에게 어떤 순서로 요청 · 응답하는지 (API 호출)\n~/templates/dashboard.json 대시보드: 패널 (SQL + 차트 종류) 모음, dash check 로 검사\n새 문서: cp ~/templates/plan.md <폴더>/plan.md 하고 채워요',
          },
        ],
      },
      {
        title: '빈칸이 남은 계획서',
        files: { 'plan.md': PLAN_BLANK },
        steps: [
          {
            cmd: 'doccheck plan.md',
            out: 'plan.md:9  [목표] 목표에 숫자가 없어요. "빠르게" 대신 "매일 9시 전", "2시간 → 0분" 처럼 끝났는지 잴 수 있게 써요.\nplan.md:13  [범위] 하지 않는 것도 적어요. 안 적으면 일이 끝없이 늘어나요.\nplan.md:17  [일정] 일정 표는 단계를 2개 이상, 칸마다 기간 (날짜) 과 담당을 채워요. 담당이 비면 아무도 안 해요.\nplan.md:23  [위험과 대응] 위험마다 대응을 붙여요 ("위험 → 대응"). 대응 없는 위험은 걱정일 뿐이에요.\n고칠 곳 4개',
          },
        ],
      },
    ],
    cautions: [
      '검토 통과는 형식만 본 거예요. 내용이 맞는지는 사람 리뷰가 봐요.',
      '목표에 숫자가 없으면 끝났는지 잴 수 없어요. "빠르게" 대신 "9시 전", "30분 안".',
    ],
    chapters: ['doc-plan'],
    seeAlso: ['mmdc', 'dash'],
  },
  {
    id: 'mmdc',
    name: 'mmdc',
    summary: 'Mermaid 글을 그림 (.svg) 으로, 문법 검사도',
    syntax: ['mmdc -i 그림.mmd -o 그림.svg'],
    body: '흐름도 · 구조도 · 시퀀스 다이어그램을 글 (Mermaid) 로 써 두면 Git 에서 코드처럼 리뷰할 수 있어요. GitHub · Notion 은 글을 바로 그림으로 보여 주고, 문서에 넣을 그림 파일은 mermaid-cli 의 `mmdc` 로 만들어요. 문법이 틀리면 줄 번호와 함께 알려 줘요.',
    options: [
      ['-i, --input', 'Mermaid 파일 (.mmd)'],
      ['-o, --output', '그림 파일 (.svg)'],
      ['flowchart TD · LR', '흐름도 · 구조도 (위→아래 · 왼→오른)'],
      ['sequenceDiagram', '시퀀스 다이어그램 (누가 누구를 부르는지 순서대로)'],
    ],
    examples: [
      {
        title: '흐름도 그리기',
        files: { 'flow.mmd': FLOW },
        steps: [
          {
            cmd: 'mmdc -i flow.mmd -o flow.svg',
            out: 'Generating single mermaid chart\n 저장: flow.svg (상자 5개 · 화살표 4개)',
          },
          { cmd: 'ls', out: 'commute-app/  data/  flow.mmd  flow.svg  logs/  notes.txt  templates/' },
        ],
      },
      {
        title: '문법 오류',
        files: { 'broken.mmd': BROKEN },
        steps: [
          {
            cmd: 'mmdc -i broken.mmd -o broken.svg',
            out: 'Error: Parse error on line 2: 화살표 뒤에 이어질 상자가 없어요.',
          },
        ],
      },
    ],
    cautions: ['글을 고치면 그림도 다시 만들어요. 문서의 그림과 Git 의 글이 다르면 리뷰가 헷갈려요.'],
    chapters: ['doc-diagram'],
    seeAlso: ['doccheck', 'dash'],
  },
  {
    id: 'dash',
    name: 'dash',
    summary: '대시보드 (dashboard.json) 패널을 실행해 값 · 경고 보기',
    syntax: ['dash show 대시보드.json', 'dash check 대시보드.json'],
    body: 'Grafana 같은 대시보드는 패널 (제목 + 차트 종류 + SQL) 을 모은 JSON 이에요. `dash` 는 패널마다 SQL 을 그 파일이 있는 폴더에서 DuckDB 로 실행해요. `show` 는 값을 글로, `check` 는 쿼리 오류와 차트 고르기 (숫자 하나는 stat, 날짜엔 선, 분류엔 막대) 를 검사해요.',
    options: [
      ['show', '패널 값과 기준선 경고를 글로'],
      ['check', '쿼리 오류 · 차트 종류 검사'],
      ['threshold', '기준선 {"value": 5, "above": true}: 넘으면 경고 (above false: 밑이면)'],
    ],
    examples: [
      {
        title: '실패율 패널',
        files: { 'runs.csv': RUNS, 'dashboard.json': DASH },
        steps: [
          { cmd: 'dash show dashboard.json', out: '배치 현황 (패널 1개)\n■ 실패율 (stat)\n  25%   기준 5%  넘음' },
          { cmd: 'dash check dashboard.json', out: '검사 통과: 패널 1개 (dashboard.json)' },
        ],
      },
      {
        title: '날짜를 막대로 그리면',
        files: { 'runs.csv': RUNS, 'dashboard.json': DASH_WRONG },
        steps: [
          {
            cmd: 'dash check dashboard.json',
            out: '■ 일별 실행 수 (barchart): 날짜에 따른 변화는 시간 흐름 선 (timeseries) 이 맞아요. 막대는 분류끼리 비교할 때.\n고칠 패널 1개',
          },
        ],
      },
    ],
    cautions: ['대표가 보는 숫자는 SQL 로 다시 뽑을 수 있어야 해요. 손으로 고친 숫자는 다음 주에 틀려요.'],
    chapters: ['doc-dashboard'],
    seeAlso: ['doccheck', 'duck-group'],
  },
]
