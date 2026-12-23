// 교육 영상 "묶어서 세기: GROUP BY · HAVING": 말 (자막). 그림은 sql-group.js.
// 아홉 줄은 회사 DB (src/sql/seed.ts) 의 1 ~ 9번 제보 그대로예요.
export default {
  id: 'sql-group',
  title: '묶어서 세기: GROUP BY · HAVING',
  teacher: 'sungho',
  lines: [
    { id: 'nine', text: '제보가 아홉 줄 있어요. 역마다 몇 건인지 알고 싶은데요.', gap: 0.5 },
    {
      id: 'group',
      text: 'GROUP BY 는, 역 이름이 같은 줄끼리 한 묶음으로 모아요.',
      say: '그룹 바이는, 역 이름이 같은 줄끼리 한 묶음으로 모아요.',
      gap: 0.6,
    },
    {
      id: 'fold',
      text: '그리고 한 묶음이 한 줄이 돼요. count 는 몇 줄인지, avg 는 평균이 얼마인지.',
      say: '그리고 한 묶음이 한 줄이 돼요. 카운트는 몇 줄인지, 에이브이지는 평균이 얼마인지.',
      gap: 0.8,
    },
    { id: 'filter', text: '이제 거르기예요. 거르는 때가 두 번 있어요.', gap: 0.5 },
    {
      id: 'where',
      text: 'WHERE 는 묶기 전에, 줄을 걸러요. 30보다 낮은 제보를 빼면, 잠실은 한 줄만 남죠.',
      say: '웨어는 묶기 전에, 줄을 걸러요. 삼십보다 낮은 제보를 빼면, 잠실은 한 줄만 남죠.',
      gap: 0.6,
    },
    {
      id: 'having',
      text: 'HAVING 은 묶은 다음에, 묶음을 걸러요. 두 건 이상인 역만 남겨 볼게요.',
      say: '해빙은 묶은 다음에, 묶음을 걸러요. 두 건 이상인 역만 남겨 볼게요.',
      gap: 0.5,
    },
    { id: 'three', text: '잠실과 강남이 빠지고, 세 역이 남았어요.', gap: 0.7 },
    {
      id: 'error',
      text: 'WHERE 에 count 를 쓰면 오류가 나요. 그때는 아직 세기 전이니까요.',
      say: '웨어에 카운트를 쓰면 오류가 나요. 그때는 아직 세기 전이니까요.',
      gap: 0.7,
    },
    {
      id: 'end',
      text: '줄을 거르면 WHERE, 묶음을 거르면 HAVING. 이렇게 기억하세요.',
      say: '줄을 거르면 웨어, 묶음을 거르면 해빙. 이렇게 기억하세요.',
      gap: 1.8,
    },
  ],
}
