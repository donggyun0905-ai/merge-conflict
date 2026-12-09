import type { HardMission } from '../types'

/**
 * 공부노트 아카데미 (8-11): class notes for Java, JSP, Python, Dart and Spring. Its README: files
 * that were scattered over one folder, sorted into a folder per subject with a note on each, and
 * MongoDB studied along the way (CRUD, indexes, renaming fields).
 */

// ── 정리: one inbox → a folder per subject ──

const NOTES: { file: string; subject: string; todo?: boolean }[] = [
  { file: '2026-09-10_jsp_forward.md', subject: 'jsp' },
  { file: '2026-09-12_jsp_session.md', subject: 'jsp', todo: true },
  { file: '2026-09-15_jsp_jstl.md', subject: 'jsp' },
  { file: '2026-10-15_dart_layout.md', subject: 'dart' },
  { file: '2026-10-16_dart_input.md', subject: 'dart', todo: true },
  { file: '2026-10-21_python_basic.md', subject: 'python' },
  { file: '2026-10-23_python_mongodb.md', subject: 'python' },
  { file: '2026-10-28_python_numpy.md', subject: 'python', todo: true },
  { file: '2026-10-30_python_flask.md', subject: 'python' },
  { file: '2026-11-03_spring_el.md', subject: 'spring' },
  { file: '2026-11-05_spring_jstl.md', subject: 'spring' },
]
const SUBJECTS = ['dart', 'jsp', 'python', 'spring']
const body = (n: (typeof NOTES)[number]) =>
  `# ${n.file.slice(11, -3).replace('_', ' ')}\n\n구조 파악 → 코드 분석 → 이럴 땐 이렇게\n${n.todo ? '\nTODO: 예제 코드 다시 돌려 보기\n' : ''}`
const COUNTS = SUBJECTS.map((s) => `${s} ${NOTES.filter((n) => n.subject === s).length}`)
const TODOS = NOTES.filter((n) => n.todo).map((n) => `${n.subject}/${n.file}`)

export const notesSort: HardMission = {
  id: 'co-notes-sort',
  company: 'notes',
  title: '한 폴더에 쏟아진 수업 노트',
  rank: 'intern',
  stack: 'linux',
  minMastery: 0,
  from: 'taesik',
  brief:
    '공부노트 아카데미 노트가 inbox/ 한 폴더에 다 들어와 있어요. 파일 이름이 날짜_과목_주제.md 예요. 과목별 폴더(dart · jsp · python · spring)로 옮기고, 과목별 개수와 아직 TODO 가 남은 노트를 answers/ 에 적어 주세요.',
  files: {
    ...Object.fromEntries(NOTES.map((n) => [`inbox/${n.file}`, body(n)])),
    'answers/README.md': '여기에 답 파일을 둬요.\n',
  },
  steps: [
    {
      label: '노트를 과목 이름 폴더로 옮기기 (dart/ · jsp/ · python/ · spring/, inbox/ 에는 하나도 안 남게)',
      check: NOTES.flatMap((n) => [
        { file: `${n.subject}/${n.file}`, equals: body(n) },
        { file: `inbox/${n.file}`, missing: true },
      ]),
      solve: [{ sh: 'mkdir dart jsp python spring' }, ...SUBJECTS.map((s) => ({ sh: `mv inbox/*_${s}_* ${s}/` }))],
    },
    {
      label: '과목별 노트 수 → answers/count.txt (한 줄에 "과목 개수", 예: dart 2)',
      check: [{ lines: { file: 'answers/count.txt', equals: COUNTS } }],
      solve: SUBJECTS.map((s, i) => ({
        sh: `echo "${s} $(ls ${s}/*.md | wc -l)" ${i ? '>>' : '>'} answers/count.txt`,
      })),
    },
    {
      label: 'TODO 가 남은 노트 → answers/todo.txt (한 줄에 하나, 과목/파일이름)',
      check: [{ lines: { file: 'answers/todo.txt', equals: TODOS } }],
      solve: [{ sh: 'grep -l TODO dart/*.md jsp/*.md python/*.md spring/*.md > answers/todo.txt' }],
    },
  ],
  prize: 800_000,
  mastery: 6,
  badge: '노트 사서',
  done: '폴더만 나눠도 찾는 시간이 반이에요. TODO 목록은 다음 수업 준비물로 쓸게요.',
}

// ── Mongo: the notes database ──

interface Doc {
  noteId: number
  subject: string
  title: string
  date: string
  views: number
  draft: boolean
}
const docs: Doc[] = [
  ['jsp', 'forward 와 redirect', 4],
  ['jsp', '내장 객체', 9],
  ['JSP', 'JSTL', 2],
  ['python', 'pandas 기초', 17],
  ['python', 'MongoDB CRUD', 11],
  ['python', '크롤링', 0],
  ['dart', '레이아웃', 5],
  ['dart', '입력 위젯', 0],
  ['Spring', 'EL', 3],
  ['spring', 'JSTL 다시', 0],
].map(([subject, title, views], i) => ({
  noteId: 300 + i,
  subject: subject as string,
  title: title as string,
  date: `2026-${String(9 + Math.floor(i / 4)).padStart(2, '0')}-${String(3 + i * 2).padStart(2, '0')}`,
  views: views as number,
  draft: views === 0 && i !== 5,
}))
const drafts = docs.filter((d) => d.draft)
const kept = docs.filter((d) => !d.draft)
const lower = (d: Doc) => d.subject.toLowerCase()
const m = (q: string) => ({ sh: `mongosh hard --eval '${q}'` })

export const notesMongo: HardMission = {
  id: 'co-notes-mongo',
  company: 'notes',
  title: '노트 검색이 느리고 과목 이름이 제각각',
  rank: 'intern',
  stack: 'mongo',
  minMastery: 0,
  from: 'jaehyun',
  brief:
    '음… 공부노트 아카데미의 노트 목록(hard.notes)이 과목별 최신순으로 보여요. 그런데 과목 이름이 jsp · JSP · Spring 처럼 섞였고, 아무도 안 본 임시 저장 노트가 남아 있어요. 정리하고 인덱스를 걸어 주세요.',
  setup: [{ mongo: { coll: 'notes', docs: docs as unknown as Record<string, unknown>[] } }],
  steps: [
    {
      label: '조회수 0 인 임시 저장(draft: true) 노트 삭제 (조회수 0 이어도 draft 가 아니면 남겨요)',
      check: [
        { mongo: { coll: 'notes', filter: { draft: true }, count: 0 } },
        { mongo: { coll: 'notes', filter: {}, count: kept.length } },
      ],
      solve: [m('db.notes.deleteMany({draft: true, views: 0})')],
    },
    {
      label: '과목 이름을 모두 소문자로 (JSP → jsp, Spring → spring)',
      check: [
        ...['jsp', 'python', 'dart', 'spring'].map((s) => ({
          mongo: { coll: 'notes', filter: { subject: s }, count: kept.filter((d) => lower(d) === s).length },
        })),
      ],
      solve: [
        m('db.notes.updateMany({subject: "JSP"}, {$set: {subject: "jsp"}})'),
        m('db.notes.updateMany({subject: "Spring"}, {$set: {subject: "spring"}})'),
      ],
    },
    {
      label: '"과목별 최신순" 목록용 인덱스 { subject: 1, date: -1 }',
      check: [{ mongoIndex: { coll: 'notes', fields: ['subject', 'date'] } }],
      solve: [m('db.notes.createIndex({subject: 1, date: -1})')],
    },
  ],
  prize: 800_000,
  mastery: 6,
  badge: '노트 색인가',
  done: `안 쓰는 노트 ${drafts.length}개를 치우고, 이름을 맞추고, 인덱스를 걸었어요. 목록이 바로 떠요.`,
}
