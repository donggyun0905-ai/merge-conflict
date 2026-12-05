import type { SceneDef } from '../game/scene'

/**
 * Scenes written for the scene engine. These two show what it can do (a scolding in the 실장's
 * office, praise at the desk); the game starts using scenes like them in the accident and
 * praise events. They can be played from the debug panel.
 */
export const scenes: SceneDef[] = [
  {
    id: 'preview-scold',
    title: '실장실 호출 (미리보기)',
    music: 'scold',
    steps: [
      { place: 'desk' },
      { enter: 'player', at: 'center', from: 'left' },
      { enter: 'devil', at: 'right', mood: 'angry' },
      { sound: 'door' },
      { say: 'devil', text: '잠깐 내 방으로 와요. 지금.' },
      { mood: 'player', is: 'surprised' },
      { exit: 'devil', to: 'right' },
      { exit: 'player', to: 'right' },

      { place: 'hallway' },
      { sound: 'footsteps' },
      { enter: 'player', at: 'center', from: 'left', mood: 'sigh' },
      { wait: 300 },
      { exit: 'player', to: 'right' },

      { place: 'bossRoom' },
      { enter: 'devil', at: 'right', from: 'right', mood: 'angry' },
      { turn: 'devil', to: 'left' },
      { enter: 'player', at: 'left', from: 'left', mood: 'sigh' },
      { gesture: 'devil', is: 'slam' },
      { effect: 'shake' },
      { sound: 'desk-slam' },
      { gesture: 'devil', is: 'none' },
      { say: 'devil', text: '운영 DB 회원 테이블을 WHERE 없이 지웠다고요? 지금 앱에 아무도 로그인을 못 해요.' },
      {
        choose: [
          {
            id: 'apologize',
            label: '죄송합니다. 제 실수예요.',
            then: [
              { gesture: 'player', is: 'bow' },
              { say: 'player', text: '죄송합니다. 확인 없이 실행한 제 실수예요.' },
              { gesture: 'player', is: 'none' },
              { say: 'devil', text: '하아… 그래도 숨기지 않은 건 잘했어요.', mood: 'sigh' },
            ],
          },
          {
            id: 'explain',
            label: '원인과 대책을 말씀드릴게요.',
            then: [
              {
                say: 'player',
                text: '조건을 빼먹었어요. 백업에서 되살리고, 다음부터는 BEGIN 으로 감싸서 확인한 뒤 COMMIT 할게요.',
              },
              { gesture: 'devil', is: 'crossArms' },
              { say: 'devil', text: '…복구 계획은 있네요. 오늘 안에 끝내요.', mood: 'neutral' },
            ],
          },
          {
            id: 'excuse',
            label: '테스트 DB 인 줄 알았어요.',
            then: [
              { say: 'player', text: '저… 테스트 DB 인 줄 알았어요.' },
              { gesture: 'devil', is: 'point' },
              { say: 'devil', text: '어디에 붙어 있는지도 모르고 실행했다는 게 더 큰 문제예요.' },
              { gesture: 'devil', is: 'none' },
            ],
          },
        ],
      },
      { say: 'devil', text: '나가 봐요. 다음은 없어요.' },
      { exit: 'player', to: 'left' },
    ],
  },
  {
    id: 'preview-praise',
    title: '팀장 칭찬 (미리보기)',
    steps: [
      { place: 'desk' },
      { enter: 'player', at: 'center', from: 'right' },
      { enter: 'angel', at: 'left', mood: 'smile' },
      { gesture: 'angel', is: 'wave' },
      { say: 'angel', text: '방금 장애, 10분 만에 끝냈다면서요? 로그부터 본 게 정말 좋았어요.' },
      { gesture: 'angel', is: 'none' },
      { mood: 'player', is: 'smile' },
      {
        choose: [
          {
            id: 'team',
            label: '다 같이 한 거예요.',
            then: [
              { say: 'player', text: '태식 님이 서버 접속을 바로 열어 주셔서 가능했어요.' },
              { say: 'angel', text: '그렇게 말해 주는 사람이 팀을 좋게 만들어요.' },
            ],
          },
          {
            id: 'thanks',
            label: '감사합니다!',
            then: [
              { say: 'player', text: '감사합니다! 이번에 정리한 순서를 위키에 남겨 둘게요.' },
              { say: 'angel', text: '좋아요. 다음 사람은 5분이면 끝내겠네요.' },
            ],
          },
        ],
      },
      { exit: 'angel', to: 'left' },
    ],
  },
]

export const sceneById = Object.fromEntries(scenes.map((s) => [s.id, s])) as Record<string, SceneDef>
