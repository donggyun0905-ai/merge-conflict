/** What a PostgreSQL error means, in Korean (the error itself stays in English, as at work). */
const known: [RegExp, (m: RegExpExecArray) => string][] = [
  [/relation "([^"]+)" does not exist/, (m) => `${m[1]} 라는 표가 없어요. 표 이름을 다시 봐요.`],
  [/relation "([^"]+)" already exists/, (m) => `${m[1]} 는 이미 있는 표예요. 이미 만들었다면 다음으로 넘어가요.`],
  [
    /column "([^"]+)" does not exist/,
    (m) =>
      `${m[1]} 라는 열이 없어요. \`SELECT * FROM 표 LIMIT 5;\` 로 열 이름을 봐요. 글자 값이라면 큰따옴표가 아니라 작은따옴표로 감싸요.`,
  ],
  [/column "([^"]+)" of relation "([^"]+)" does not exist/, (m) => `${m[2]} 표에 ${m[1]} 열이 없어요.`],
  [/column reference "([^"]+)" is ambiguous/, (m) => `${m[1]} 열이 두 표에 다 있어요. \`표.${m[1]}\` 처럼 써요.`],
  [
    /null value in column "([^"]+)"/,
    (m) => `${m[1]} 는 비워 둘 수 없는 열이에요. 넣을 열을 이름으로 적고, 순서와 개수를 맞춰요.`,
  ],
  [/duplicate key value violates unique constraint/, () => '이미 있는 값이에요. 같은 줄을 두 번 넣지 않았는지 봐요.'],
  [/must appear in the GROUP BY clause/, () => 'GROUP BY 에 없는 열은 count · sum 같은 함수로 묶어야 해요.'],
  [/aggregate functions are not allowed in WHERE/, () => '묶은 뒤의 조건은 WHERE 가 아니라 HAVING 에 써요.'],
  [/syntax error at end of input/, () => '문장이 끝나지 않았어요. 괄호나 마지막 부분이 빠졌는지 봐요.'],
  [/syntax error at or near "([^"]+)"/, (m) => `\`${m[1]}\` 근처를 봐요. 바로 앞의 쉼표 · 괄호 · 오타일 때가 많아요.`],
  [/unterminated quoted string/, () => '작은따옴표가 닫히지 않았어요.'],
  [/invalid input syntax for type (\w+)/, (m) => `${m[1]} 열에 넣을 수 없는 값이에요.`],
  [/violates foreign key constraint/, () => '다른 표가 이 값을 쓰고 있거나, 가리키는 값이 그 표에 없어요.'],
  [/current transaction is aborted/, () => '앞 문장이 틀려서 트랜잭션이 멈췄어요. `ROLLBACK;` 부터 해요.'],
]

export function explainSqlError(error: string): string | null {
  for (const [pattern, say] of known) {
    const m = pattern.exec(error)
    if (m) return say(m)
  }
  return null
}
