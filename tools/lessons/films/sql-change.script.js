// 교육 영상 "바꾸기: INSERT · UPDATE · DELETE": 말 (자막). 그림은 sql-change.js.
export default {
  id: 'sql-change',
  title: '바꾸기: INSERT · UPDATE · DELETE',
  teacher: 'sungho',
  lines: [
    {
      id: 'ask',
      text: '한 명만 VIP 로 바꾸려 했는데, 전 회원이 VIP 가 됐어요. 뭐가 빠졌을까요?',
      say: '한 명만 브이아이피로 바꾸려 했는데, 전 회원이 브이아이피가 됐어요. 뭐가 빠졌을까요?',
      gap: 0.7,
    },
    {
      id: 'insert',
      text: '표를 바꾸는 말은 셋이에요. INSERT 는 새 줄을 넣고요.',
      say: '표를 바꾸는 말은 셋이에요. 인서트는 새 줄을 넣고요.',
      gap: 0.7,
    },
    {
      id: 'update',
      text: 'UPDATE 는 있는 줄을 고치고, DELETE 는 줄을 지워요.',
      say: '업데이트는 있는 줄을 고치고, 딜리트는 줄을 지워요.',
      gap: 0.7,
    },
    {
      id: 'all',
      text: '그런데 WHERE 를 빼먹으면요? 어느 줄인지 안 적었으니, 전부 바꿔 버려요. 에러도 안 나요.',
      say: '그런데 웨어를 빼먹으면요? 어느 줄인지 안 적었으니, 전부 바꿔 버려요. 에러도 안 나요.',
      gap: 0.7,
    },
    {
      id: 'first',
      text: '그래서 저는 SELECT 부터 해요. 같은 WHERE 로 세어 보고, 한 줄이 맞는지 봐요.',
      say: '그래서 저는 셀렉트부터 해요. 같은 웨어로 세어 보고, 한 줄이 맞는지 봐요.',
      gap: 0.7,
    },
    {
      id: 'tx',
      text: '운영 DB 라면 BEGIN 으로 열고 바꿔요. 숫자가 이상하면 ROLLBACK. 없던 일이 돼요.',
      say: '운영 디비라면 비긴으로 열고 바꿔요. 숫자가 이상하면 롤백. 없던 일이 돼요.',
      gap: 0.7,
    },
    {
      id: 'key',
      text: '같은 줄이 두 번 들어가는 게 걱정이면, UNIQUE 를 걸어 두세요. 표가 직접 막아 줘요.',
      say: '같은 줄이 두 번 들어가는 게 걱정이면, 유니크를 걸어 두세요. 표가 직접 막아 줘요.',
      gap: 0.7,
    },
    {
      id: 'end',
      text: '바꾸기 전에 SELECT 로 세어 보고, 운영에서는 BEGIN 부터예요.',
      say: '바꾸기 전에 셀렉트로 세어 보고, 운영에서는 비긴부터예요.',
      gap: 1.8,
    },
  ],
}
