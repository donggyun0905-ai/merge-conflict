// 교육 영상 "커밋 하나만 옮겨 오기": 말 (자막). 그림은 collab-cherry-pick.js.
// 브랜치와 커밋 이름은 업무 `cherry-pick-hotfix` (src/missions/cherryPickHotfix.ts) 와 같아요.
export default {
  id: 'collab-cherry-pick',
  title: '커밋 하나만 옮겨 오기',
  teacher: 'yuna',
  lines: [
    {
      id: 'today',
      text: '오늘 2.1 버전이 나가요. 화면이 멈추는 버그만 고치면 되는데요.',
      say: '오늘 이 점 일 버전이 나가요. 화면이 멈추는 버그만 고치면 되는데요.',
      gap: 0.5,
    },
    { id: 'mixed', text: '고친 커밋이, 아직 덜 된 날씨 기능과 같은 브랜치에 있어요.', gap: 0.6 },
    {
      id: 'merge',
      text: 'merge 하면 브랜치가 통째로 들어와요. 덜 된 기능까지 딸려 오죠.',
      say: '머지하면 브랜치가 통째로 들어와요. 덜 된 기능까지 딸려 오죠.',
      gap: 0.7,
    },
    {
      id: 'pick',
      text: '필요한 건 커밋 하나예요. 이럴 때 git cherry-pick 을 써요.',
      say: '필요한 건 커밋 하나예요. 이럴 때 깃 체리픽을 써요.',
      gap: 0.6,
    },
    {
      id: 'find',
      text: '먼저 git log 로, 옮길 커밋의 해시를 찾아요.',
      say: '먼저 깃 로그로, 옮길 커밋의 해시를 찾아요.',
      gap: 0.5,
    },
    { id: 'copy', text: '받을 브랜치로 옮겨 간 다음, 그 해시를 골라 와요. 그 커밋이 바꾼 내용만 복사돼요.', gap: 0.7 },
    { id: 'hash', text: '내용은 같지만 새로 만든 커밋이라, 해시는 달라요.', gap: 0.6 },
    { id: 'one', text: '그래서 커밋은 한 가지 일만 담는 게 좋아요. 섞여 있으면 하나만 골라 올 수 없거든요.', gap: 0.7 },
    {
      id: 'end',
      text: '통째로 합칠 때는 merge, 하나만 옮길 때는 cherry-pick 이에요.',
      say: '통째로 합칠 때는 머지, 하나만 옮길 때는 체리픽이에요.',
      gap: 1.8,
    },
  ],
}
