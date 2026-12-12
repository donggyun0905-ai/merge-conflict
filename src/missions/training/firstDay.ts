import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ACCOUNT_ID, TEMP_PASSWORD, readGroupware, resetGroupware } from '../../groupware/groupware'
import type { MissionDef } from '../types'

/**
 * 0일차 오리엔테이션 · 첫날 행정 (docs/GAPS_PLAN.md G-2a, 나은비): before any terminal or Git, what every
 * new hire does on the first morning. Sign in to the groupware with the temporary password from the
 * welcome mail and set your own, read the security pledge item by item and sign it, then connect to
 * the company network over VPN. The groupware app and the `gw` · `vpn` commands share one state file.
 */
export const EDU_PASSWORD = 'Dativus#2026go'

const state = (ws: Workspace) => readGroupware(ws.disk)

export const firstDay: MissionDef = {
  id: 'edu-first-day',
  title: '0일차 오리엔테이션: 그룹웨어 · 첫날 행정',
  summary:
    '그룹웨어에 임시 비밀번호로 로그인해 내 비밀번호로 바꾸고, 정보보안 서약을 항목마다 읽고 서명한 뒤, 사내망 VPN 에 연결한다.',
  rank: '인턴',
  skill: '보안 · Linux',
  service: '입사 교육',
  from: 'angel',
  chapter: 'security-login',
  names: [ACCOUNT_ID],
  parSeconds: 240,
  parCommands: 6,

  async setup(disk: Disk) {
    await resetGroupware(disk)
  },

  steps: [
    {
      id: 'password',
      label: '임시 비밀번호를 내 비밀번호로 바꾸기',
      hint: `입사 안내 메일의 임시 비밀번호 \`${TEMP_PASSWORD}\` 로 \`echo '${TEMP_PASSWORD}' | gw login -u ${ACCOUNT_ID} --password-stdin\`, 그다음 \`echo '새비밀번호' | gw passwd --stdin\`. 새 비밀번호는 10자 이상, 영문 · 숫자 · 특수문자를 다 넣어요.`,
      gui: `바탕화면 **그룹웨어** 앱 → 사번 \`${ACCOUNT_ID}\` 와 임시 비밀번호로 \`로그인\` → "비밀번호 바꾸기" 칸에 새 비밀번호를 두 번 쓰고 \`바꾸기\`.`,
      check: async (ws) => !!(await state(ws)).passwordHash,
      stuck: async (ws) => {
        const s = await state(ws)
        if (s.failures >= 5)
          return '계정이 잠겼어요. 그룹웨어 앱의 `잠금 해제 요청` 이나 `gw unlock` 으로 나은비 매니저에게 부탁해요.'
        if (s.signedIn)
          return '로그인은 됐어요. 이제 새 비밀번호: 10자 이상, 영문 · 숫자 · 특수문자 모두, 사번이나 1234 같은 건 빼고요.'
        return null
      },
    },
    {
      id: 'pledge',
      label: '정보보안 서약을 읽고 서명하기',
      hint: '`gw pledge` 로 항목을 보고, `gw pledge read data` 처럼 다섯 항목을 하나씩 읽은 뒤 `gw pledge sign`.',
      gui: '그룹웨어 → `정보보안 서약` 탭 → 항목마다 펼쳐 읽고 체크 → 맨 아래 `서명하기`.',
      check: async (ws) => !!(await state(ws)).pledgeAgreedAt,
      stuck: async (ws) => {
        const s = await state(ws)
        return s.pledgeChecked.length && s.pledgeChecked.length < 5
          ? `아직 ${5 - s.pledgeChecked.length}개 항목을 안 읽었어요. \`gw pledge\` 에서 [ ] 인 항목을 읽어요.`
          : null
      },
    },
    {
      id: 'vpn',
      label: '사내망 VPN 연결하기',
      hint: `비밀번호는 명령줄에 쓰지 않고 파이프로: \`echo '내비밀번호' | vpn connect -u ${ACCOUNT_ID} --password-stdin\`, 확인은 \`vpn status\`.`,
      gui: '그룹웨어 → `VPN` 탭 → 새 비밀번호를 넣고 `연결`. 초록 불 대신 "연결됨 · 사내 IP" 가 보이면 끝이에요.',
      check: async (ws) => (await state(ws)).vpn.connected,
      stuck: async (ws) =>
        (await state(ws)).pledgeAgreedAt ? null : 'VPN 권한은 정보보안 서약에 서명해야 열려요. 서약부터 해요.',
    },
  ],

  solution: [
    {
      title: '임시 비밀번호로 로그인하고 바꾸기',
      commands: [
        `echo '${TEMP_PASSWORD}' | gw login -u ${ACCOUNT_ID} --password-stdin`,
        `echo '${EDU_PASSWORD}' | gw passwd --stdin`,
      ],
      text: '임시 비밀번호는 메일로 왔으니 남이 봤을 수도 있어요. 처음 로그인하자마자 바꾸는 게 규칙이에요. 회사는 비밀번호를 그대로 저장하지 않고 해시로만 남겨요.',
    },
    {
      title: '정보보안 서약 읽고 서명',
      commands: [
        'gw pledge',
        'gw pledge read data',
        'gw pledge read account',
        'gw pledge read privacy',
        'gw pledge read report',
        'gw pledge read after',
        'gw pledge sign',
      ],
      text: '회사 자료 반출 금지, 계정 공유 금지, 개인정보는 필요한 만큼만, 사고는 바로 알리기, 퇴사 뒤에도 비밀 유지. 서명해야 사내망 권한이 열려요.',
    },
    {
      title: 'VPN 연결',
      commands: [`echo '${EDU_PASSWORD}' | vpn connect -u ${ACCOUNT_ID} --password-stdin`, 'vpn status'],
      text: '`-p 비밀번호` 처럼 명령줄에 쓰면 셸 기록 (history) 에 남아서 `--password-stdin` 으로 넘겨요. `docker login` 도 같은 방법을 써요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '0일차 오리엔테이션이에요! 오늘은 연습하는 날이라 틀려도 괜찮아요. 첫날 행정은 보안팀 {{bora}} 님이 알려 줄 거예요. 인사팀 입사 안내 메일에 사번과 임시 비밀번호가 있어요.',
      },
      {
        from: 'bora',
        text: '반가워요, 보안 담당이에요. 바탕화면 **그룹웨어** 로 세 가지만 해요: 임시 비밀번호 바꾸기 · 정보보안 서약 서명 · VPN 연결. 터미널이 편하면 `gw help` 도 돼요.',
      },
    ],
    steps: {
      password: [
        { from: 'bora', text: '비밀번호 바꿨네요. 이 비밀번호는 누구에게도, 팀장님에게도 알려 주면 안 돼요.' },
      ],
      pledge: [{ from: 'bora', text: '서약 끝! 이제 VPN 권한이 열렸어요. 집에서 일할 때도 이걸로 회사에 들어와요.' }],
    },
    complete: [
      {
        from: 'bora',
        text: '첫날 행정 끝이에요. 사번 · 내 비밀번호 · VPN, 이 세 가지가 있어야 회사 시스템을 쓸 수 있어요. 수상한 메일이 오면 바로 저한테요.',
      },
    ],
  },
}
