import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { docTemplates } from './check'
import { DASHBOARD_TEMPLATE } from './dashboard'

/** Where the company's document templates live on every PC (like a shared Confluence space). */
export const TEMPLATE_DIR = `${HOME}/templates`

export const templatePath = (file: string) => `${TEMPLATE_DIR}/${file}`

/** Mermaid starters (흐름도 · 구조도 · 시퀀스), next to the document templates. */
export const diagramTemplates = [
  {
    kind: 'flow',
    title: '흐름도',
    file: 'flowchart.mmd',
    when: '일이 일어나는 순서와 갈림길 (배치 · 업무 절차)',
    text: `flowchart TD
  %% 흐름도: 위에서 아래로. ([ ]) 시작 · 끝, [ ] 할 일, { } 갈림길, [( )] 저장소
  start([시작]) --> step1[할 일]
  step1 --> q{확인할 것?}
  q -->|예| done([끝])
  q -->|아니오| step1
`,
  },
  {
    kind: 'arch',
    title: '구조도',
    file: 'architecture.mmd',
    when: '시스템이 어떤 서버 · 저장소로 되어 있고 데이터가 어디로 흐르는지',
    text: `flowchart LR
  %% 구조도: 왼쪽에서 오른쪽으로. subgraph 로 영역 (서비스 · 데이터) 을 묶어요
  user([사용자]) --> app[앱 서버]
  subgraph data [데이터]
    db[(DB)]
  end
  app --> db
`,
  },
  {
    kind: 'seq',
    title: '시퀀스 다이어그램',
    file: 'sequence.mmd',
    when: '누가 누구에게 어떤 순서로 요청 · 응답하는지 (API 호출)',
    text: `sequenceDiagram
  %% ->> 요청, -->> 응답 (점선)
  actor U as 사용자
  participant App as 앱
  U->>App: 요청
  App-->>U: 응답
`,
  },
] as const

/** Put the document templates in ~/templates (missing ones only: a player's edits stay). */
export async function installTemplates(disk: Disk) {
  await disk.mkdirp(TEMPLATE_DIR)
  for (const t of [...docTemplates, ...diagramTemplates, { file: 'dashboard.json', text: DASHBOARD_TEMPLATE }])
    if (!(await disk.exists(templatePath(t.file)))) await disk.writeText(templatePath(t.file), t.text)
}
