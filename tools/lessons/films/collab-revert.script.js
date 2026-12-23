// 교육 영상 "이미 push 한 커밋 되돌리기": 말 (자막). 그림은 collab-revert.js.
// 커밋 이름은 업무 `revert-test-server` (src/missions/revertTestServer.ts) 와 같아요.
export default {
  id: 'collab-revert',
  title: '이미 push 한 커밋 되돌리기',
  teacher: 'yuna',
  lines: [
    {
      id: 'oops',
      text: '테스트 서버 주소가 커밋에 섞여서, 이미 push 까지 됐어요.',
      say: '테스트 서버 주소가 커밋에 섞여서, 이미 푸시까지 됐어요.',
      gap: 0.5,
    },
    { id: 'erase', text: '그 커밋을 지워 버리면 될 것 같죠? 그런데 팀원이 벌써 받아 갔어요.', gap: 0.5 },
    { id: 'broken', text: '내 기록에서만 지우면, 팀원의 기록과 어긋나요.', gap: 0.7 },
    {
      id: 'revert',
      text: '그래서 git revert 를 써요. 지우는 대신, 반대로 바꾸는 커밋을 하나 더 쌓아요.',
      say: '그래서 깃 리버트를 써요. 지우는 대신, 반대로 바꾸는 커밋을 하나 더 쌓아요.',
      gap: 0.6,
    },
    { id: 'minus', text: '넣었던 줄은 빼고, 뺐던 줄은 다시 넣는 거예요.', gap: 0.7 },
    { id: 'keep', text: '그 뒤에 쌓인 버스 알림 커밋은, 그대로 남아 있어요.', gap: 0.6 },
    {
      id: 'share',
      text: 'push 하면, 팀원은 평소처럼 받기만 하면 돼요.',
      say: '푸시하면, 팀원은 평소처럼 받기만 하면 돼요.',
      gap: 0.6,
    },
    { id: 'reason', text: '누가 왜 되돌렸는지도 기록에 남으니까, 이유를 커밋 메시지에 꼭 적어 주세요.', gap: 0.7 },
    {
      id: 'end',
      text: '아직 나만 갖고 있으면 지워도 되고, 이미 나눴으면 revert 예요.',
      say: '아직 나만 갖고 있으면 지워도 되고, 이미 나눴으면 리버트예요.',
      gap: 1.8,
    },
  ],
}
