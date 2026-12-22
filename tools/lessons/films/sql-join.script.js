// 교육 영상 "두 테이블 잇기: JOIN": 말 (자막). 그림은 sql-join.js.
// 줄은 회사 DB (src/sql/seed.ts) 와 업무 `orphan-reports-join` 의 진짜 줄이에요: 9002번은 탈퇴한 회원.
export default {
  id: 'sql-join',
  title: '두 테이블 잇기: JOIN',
  teacher: 'sungho',
  lines: [
    { id: 'need', text: '제보를 회원 등급별로 세고 싶은데요, 제보 표에는 등급이 없어요.', gap: 0.5 },
    { id: 'other', text: '등급은 회원 표에 있어요.', gap: 0.5 },
    {
      id: 'key',
      text: '두 표를 이어 주는 건 회원 번호예요. 제보의 member_id, 회원의 id.',
      say: '두 표를 이어 주는 건 회원 번호예요. 제보의 멤버 아이디, 회원의 아이디.',
      gap: 0.6,
    },
    {
      id: 'join',
      text: 'JOIN 은 번호가 같은 줄끼리 짝을 지어서, 옆으로 붙여 줘요.',
      say: '조인은 번호가 같은 줄끼리 짝을 지어서, 옆으로 붙여 줘요.',
      gap: 0.8,
    },
    { id: 'grade', text: '이제 제보마다 등급이 보이죠.', gap: 0.6 },
    { id: 'count', text: '그런데, 제보는 네 줄이었는데 결과는 세 줄이에요.', gap: 0.5 },
    {
      id: 'lost',
      text: '9002번은 탈퇴한 회원이라 짝이 없어요. JOIN 은 짝이 없는 줄을 버려요.',
      say: '구천이번은 탈퇴한 회원이라 짝이 없어요. 조인은 짝이 없는 줄을 버려요.',
      gap: 0.7,
    },
    {
      id: 'left',
      text: 'LEFT JOIN 으로 바꾸면, 왼쪽 표의 줄은 하나도 버리지 않아요.',
      say: '레프트 조인으로 바꾸면, 왼쪽 표의 줄은 하나도 버리지 않아요.',
      gap: 0.4,
    },
    {
      id: 'null',
      text: '짝이 없는 오른쪽 칸은 NULL, 값이 없다는 표시로 채워요.',
      say: '짝이 없는 오른쪽 칸은 널, 값이 없다는 표시로 채워요.',
      gap: 0.6,
    },
    {
      id: 'where',
      text: '여기서 오른쪽이 NULL 인 줄만 고르면,',
      say: '여기서 오른쪽이 널인 줄만 고르면,',
      gap: 0.4,
    },
    { id: 'only', text: '주인 없는 제보만 남아요.', gap: 0.9 },
    {
      id: 'choose',
      text: '짝이 있는 줄만 필요하면 JOIN, 왼쪽 줄을 다 지켜야 하면 LEFT JOIN.',
      say: '짝이 있는 줄만 필요하면 조인, 왼쪽 줄을 다 지켜야 하면 레프트 조인.',
      gap: 0.6,
    },
    { id: 'end', text: '결과가 생각보다 적으면, 짝이 없는 줄부터 찾아보세요.', gap: 1.8 },
  ],
}
