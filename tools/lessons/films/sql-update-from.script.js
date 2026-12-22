// 교육 영상 "이력으로 되돌리기: UPDATE FROM": 말 (자막). 그림은 sql-update-from.js.
export default {
  id: 'sql-update-from',
  title: '이력으로 되돌리기: UPDATE FROM',
  teacher: 'sungho',
  lines: [
    { id: 'ask', text: '누가 회원 등급을 잘못 바꿨어요. 원래 등급은 사람마다 다른데, 하나씩 고쳐야 할까요?', gap: 0.7 },
    { id: 'audit', text: '다행히 이력 표가 있어요. 누가, 언제, 무엇을 무엇으로 바꿨는지 다 적혀 있죠.', gap: 0.7 },
    {
      id: 'from',
      text: 'UPDATE 에 FROM 을 붙이면, 옆 표를 보면서 고칠 수 있어요.',
      say: '업데이트에 프롬을 붙이면, 옆 표를 보면서 고칠 수 있어요.',
      gap: 0.7,
    },
    { id: 'join', text: '회원 번호가 같은 줄끼리 짝을 짓고, 이력에 적힌 옛 등급을 옮겨 담아요.', gap: 0.7 },
    {
      id: 'trap',
      text: '여기 함정이 있어요. 이 회원은 이력이 두 줄이에요. 어느 값이 들어갈지, 아무도 몰라요.',
      gap: 0.7,
    },
    {
      id: 'only',
      text: '그래서 이번 사고의 줄만 골라요. 바꾼 사람과 시각으로 거르면, 한 명에 한 줄이 돼요.',
      gap: 0.7,
    },
    {
      id: 'check',
      text: '고치기 전에 SELECT 로 옛 값과 지금 값을 나란히 봐요. 맞으면, 그때 UPDATE 예요.',
      say: '고치기 전에 셀렉트로 옛 값과 지금 값을 나란히 봐요. 맞으면, 그때 업데이트예요.',
      gap: 0.7,
    },
    { id: 'end', text: '이력 표와 짝을 짓고, 한 명에 한 줄로 좁히기. 그러면 되돌릴 수 있어요.', gap: 1.8 },
  ],
}
