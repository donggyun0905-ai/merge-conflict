import type { DiagramDef } from './types'

/** The marker that shows where the shell is, beside a folder box. */
const here = (x: number, y: number) => ({ id: 'here', x, y })

const termMove: DiagramDef = {
  id: 'term-move',
  title: '폴더 나무에서 지금 위치',
  width: 640,
  height: 270,
  nodes: [
    { id: 'home', kind: 'box', x: 250, y: 20, w: 140, h: 36, label: '~ (/home/intern)', tone: 'sky' },
    { id: 'app', kind: 'box', x: 110, y: 110, w: 130, h: 36, label: 'commute-app' },
    { id: 'welcome', kind: 'box', x: 400, y: 110, w: 130, h: 36, label: 'welcome.txt', tone: 'muted' },
    { id: 'src', kind: 'box', x: 30, y: 200, w: 110, h: 36, label: 'src' },
    { id: 'readme', kind: 'box', x: 220, y: 200, w: 110, h: 36, label: 'README.md', tone: 'muted' },
    { id: 'e1', kind: 'edge', from: 'home', to: 'app' },
    { id: 'e2', kind: 'edge', from: 'home', to: 'welcome' },
    { id: 'e3', kind: 'edge', from: 'app', to: 'src' },
    { id: 'e4', kind: 'edge', from: 'app', to: 'readme' },
    { id: 'here', kind: 'box', x: 398, y: 26, w: 52, h: 24, label: '여기', tone: 'dark' },
  ],
  steps: [
    { say: '프롬프트의 `~` 는 내 **홈 폴더**예요. 터미널을 열면 여기서 시작해요.', glow: ['home'] },
    { cmd: 'pwd', say: '`pwd` 는 지금 위치를 처음부터 다 읽어 줘요: `/home/intern`', glow: ['home'] },
    {
      cmd: 'cd commute-app',
      say: '`cd 폴더` 로 한 칸 **안으로** 들어가요. 화살표를 따라 내려가요.',
      move: [here(248, 116)],
      glow: ['app', 'e1'],
    },
    {
      cmd: 'cd src',
      say: '한 번 더 안으로. 지금은 `~/commute-app/src` 예요.',
      move: [here(148, 206)],
      glow: ['src', 'e3'],
    },
    {
      cmd: 'cd ..',
      say: '`..` 은 **한 칸 위** 폴더예요. 화살표를 거꾸로 올라가요.',
      move: [here(248, 116)],
      glow: ['app'],
    },
    {
      cmd: 'pwd',
      say: '`/home/intern/commute-app`. 프롬프트에는 줄여서 `~/commute-app` 으로 보여요.',
      glow: ['app'],
    },
    { cmd: 'cd ~', say: '어디에 있든 `cd ~` 면 **홈으로** 바로 돌아와요.', move: [here(398, 26)], glow: ['home'] },
    {
      cmd: 'ls -a',
      say: '`ls -a` 는 지금 폴더의 내용을, 점으로 시작하는 **숨은 파일까지** 보여 줘요.',
      add: [{ id: 'bashrc', kind: 'box', x: 470, y: 20, w: 110, h: 36, label: '.bashrc', tone: 'muted' }],
      glow: ['app', 'welcome', 'bashrc'],
    },
  ],
}

const termFiles: DiagramDef = {
  id: 'term-files',
  title: '파일이 생기고 옮겨지고 사라지기',
  width: 640,
  height: 270,
  nodes: [
    { id: 'app', kind: 'box', x: 250, y: 20, w: 140, h: 36, label: 'commute-app', tone: 'sky' },
    { id: 'readme', kind: 'box', x: 30, y: 110, w: 120, h: 34, label: 'README.md' },
    { id: 'ignore', kind: 'box', x: 170, y: 110, w: 120, h: 34, label: '.gitignore' },
    { id: 'e-readme', kind: 'edge', from: 'app', to: 'readme' },
    { id: 'e-ignore', kind: 'edge', from: 'app', to: 'ignore' },
  ],
  steps: [
    { say: '`commute-app` 폴더 안에 파일 두 개가 있어요. 명령마다 나무가 바뀌어요.', glow: ['app'] },
    {
      cmd: 'touch memo.txt',
      say: '`touch` 는 **빈 파일**을 만들어요.',
      add: [
        { id: 'memo', kind: 'box', x: 310, y: 110, w: 120, h: 34, label: 'memo.txt' },
        { id: 'e-memo', kind: 'edge', from: 'app', to: 'memo' },
      ],
      glow: ['memo'],
    },
    {
      cmd: 'mkdir notes',
      say: '`mkdir` 는 **새 폴더**를 만들어요.',
      add: [
        { id: 'notes', kind: 'box', x: 470, y: 110, w: 120, h: 34, label: 'notes/', tone: 'sky' },
        { id: 'e-notes', kind: 'edge', from: 'app', to: 'notes' },
      ],
      glow: ['notes'],
    },
    {
      cmd: 'mv memo.txt notes/',
      say: '`mv` 는 파일을 **옮겨요**. 이름을 바꿀 때도 `mv` 예요.',
      remove: ['e-memo'],
      add: [{ id: 'e-memo2', kind: 'edge', from: 'notes', to: 'memo' }],
      move: [{ id: 'memo', x: 380, y: 210 }],
      glow: ['memo', 'notes'],
    },
    {
      cmd: 'cp README.md notes/',
      say: '`cp` 는 **복사**해요. 원본은 그대로 남고 같은 내용이 하나 더 생겨요.',
      add: [
        { id: 'copy', kind: 'box', x: 520, y: 210, w: 110, h: 34, label: 'README.md' },
        { id: 'e-copy', kind: 'edge', from: 'notes', to: 'copy' },
      ],
      glow: ['readme', 'copy'],
    },
    {
      cmd: 'echo "*.log" >> .gitignore',
      say: '`>>` 는 파일 **끝에 덧붙여요**. `>` 였다면 내용을 통째로 덮어써요.',
      relabel: [{ id: 'ignore', label: '.gitignore +1줄' }],
      glow: ['ignore'],
    },
    {
      cmd: 'rm notes/memo.txt',
      say: '`rm` 은 바로 지워요. **휴지통이 없어서** 되살릴 수 없어요.',
      tone: [{ id: 'memo', tone: 'warn' }],
      glow: ['memo'],
    },
    {
      say: '사라졌어요. 지우기 전에 `ls` 로 지울 파일이 맞는지 먼저 봐요.',
      remove: ['memo', 'e-memo2'],
      glow: ['notes'],
    },
  ],
}

export const terminalDiagrams: DiagramDef[] = [termMove, termFiles]
