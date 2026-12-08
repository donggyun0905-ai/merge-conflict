import type { ActorId, SceneDef, SceneStep } from '../../game/scene'
import type { CutsceneEntry } from './index'

/**
 * 숨은 업적 (STAGE8_PLAN.md 8-8): a short scene when a secret achievement is earned (game/titles.ts
 * queues `secret-<achievement>`). Two to four lines, at the desk: a wry look back, never a lesson.
 */

const say = (who: ActorId, text: string, mood?: 'smile' | 'sigh' | 'angry' | 'surprised'): SceneStep =>
  mood ? { say: who, text, mood } : { say: who, text }

const secret = (id: string, title: string, steps: SceneStep[]): CutsceneEntry => ({
  id: `secret-${id}`,
  group: 'company',
  title: `숨은 업적 · ${title}`,
  place: 'desk',
  make: (): SceneDef => ({ id: `secret-${id}`, title, steps: [{ place: 'desk' }, ...steps] }),
})

export const secretCutscenes: CutsceneEntry[] = [
  secret('incident-failed', '밤새 막은 건 남이었다', [
    say('player', '모니터에 "복구 완료" 가 떴다. 내가 친 명령은 아니었다.', 'sigh'),
    say('player', '다음엔 내가 막는다. 런북부터 다시 읽자.'),
  ]),
  secret('devil-0', '눈 밖에 났다', [
    { enter: 'devil', at: 'right', mood: 'angry' },
    say('devil', '…', 'angry'),
    say('player', '실장님이 아무 말도 안 하고 지나갔다. 그게 제일 무섭다.', 'sigh'),
  ]),
  secret('oops-db', '운영 DB 를 날려 봤다', [
    say('player', '테이블 행 수가 0 이 됐다. 손이 떨린다.', 'surprised'),
    say('player', '백업이 있었다. 이번엔.'),
  ]),
  secret('oops-secret', '키가 새어 나갔다', [
    say('player', '커밋 기록에 API 키가 그대로 있다.', 'surprised'),
    say('player', '키를 바꾸는 데 10분, 마음을 진정시키는 데 한 시간.', 'sigh'),
  ]),
  secret('oops-letter', '시말서', [
    say('player', '시말서 한 장. 쓰고 나니 무엇을 놓쳤는지는 분명해졌다.', 'sigh'),
    say('player', '…다시는 쓰고 싶지 않다.'),
  ]),
  secret('oops-regular', '실장실 단골', [
    { enter: 'angel', at: 'right', mood: 'sigh' },
    say('angel', '또 실장실 다녀왔어요? 이제 비서분이 얼굴을 알겠어요.', 'sigh'),
    say('player', '…커피는 제가 살게요.'),
  ]),
  secret('oops-insider', '타이밍이 수상한데요', [
    { enter: 'bora', at: 'right' },
    say('bora', '어제 장애 한창일 때 다티부스 주식 파셨죠. 보안팀에서 그런 건 다 봐요.'),
    say('player', '그, 그냥 점심값이 필요해서…', 'surprised'),
    say('bora', '농담이에요. 이번엔요. 다음부턴 공지 나간 뒤에 파세요.', 'smile'),
  ]),
]
