<template>
  <article class="wiki">
    <p class="crumb">사내 위키 › 개발 교과서 › Git</p>
    <h1>Git 기초 — 신입 필독</h1>

    <h2>1. Git은 왜 쓰나요?</h2>
    <p>
      코드의 변경 기록을 저장하고, 여러 사람이 같은 코드를 동시에 고칠 수 있게 해주는 도구예요. "누가, 언제, 왜
      바꿨는지"가 커밋 단위로 남아요.
    </p>

    <h2>2. 변경이 올라가는 길</h2>
    <pre>작업 폴더 ──git add──▶ 스테이징 ──git commit──▶ 내 저장소 ──git push──▶ 원격 저장소</pre>
    <ul>
      <li><b>작업 폴더</b>: 지금 내가 고치고 있는 파일</li>
      <li><b>스테이징</b>: 다음 커밋에 넣을 변경을 골라 담아두는 곳</li>
      <li><b>커밋</b>: 담아둔 변경을 메시지와 함께 기록으로 저장</li>
      <li><b>push</b>: 내 커밋을 회사 원격 저장소로 올리기</li>
    </ul>

    <h2>3. 자주 쓰는 명령어</h2>
    <table>
      <tbody>
        <tr>
          <td><code>git status</code></td>
          <td>지금 무엇이 바뀌었는지 확인</td>
        </tr>
        <tr>
          <td><code>git diff</code></td>
          <td>바뀐 내용을 줄 단위로 비교</td>
        </tr>
        <tr>
          <td><code>git add &lt;파일&gt;</code></td>
          <td>변경을 스테이징에 담기 (<code>.</code>은 전부)</td>
        </tr>
        <tr>
          <td><code>git commit -m "메시지"</code></td>
          <td>스테이징된 변경을 커밋</td>
        </tr>
        <tr>
          <td><code>git log --oneline</code></td>
          <td>커밋 기록을 한 줄씩 보기</td>
        </tr>
        <tr>
          <td><code>git switch -c &lt;브랜치&gt;</code></td>
          <td>새 브랜치를 만들고 이동</td>
        </tr>
        <tr>
          <td><code>git push origin &lt;브랜치&gt;</code></td>
          <td>브랜치를 원격 저장소에 올리기</td>
        </tr>
      </tbody>
    </table>

    <h2>4. 우리 회사 규칙</h2>
    <ul>
      <li><b>main 브랜치에 직접 push 금지.</b> 항상 브랜치를 만들어 PR로 올려요.</li>
      <li>브랜치 이름: 버그 수정은 <code>fix/내용</code>, 기능 추가는 <code>feat/내용</code></li>
      <li>커밋 메시지: <code>fix: 미세먼지 등급 기준 수정</code> 처럼 <b>종류: 내용</b></li>
    </ul>

    <h2>5. 버그를 고치는 기본 순서</h2>
    <ol>
      <li><code>git switch -c fix/버그이름</code> 으로 작업 브랜치 만들기</li>
      <li>코드 수정 후 저장</li>
      <li><code>git status</code>, <code>git diff</code> 로 확인</li>
      <li><code>git add</code> → <code>git commit -m "fix: ..."</code></li>
      <li><code>git push origin fix/버그이름</code> 후 PR 요청</li>
    </ol>
  </article>
</template>

<style scoped>
.wiki {
  max-width: 760px;
  margin: 0 auto;
  padding: 12px 24px 48px;
  line-height: 1.7;
  font-size: 15px;
}
.crumb {
  color: var(--muted);
  font-size: 13px;
  margin: 0;
}
h1 {
  font-size: 24px;
  margin: 6px 0 20px;
}
h2 {
  font-size: 17px;
  margin: 28px 0 8px;
  color: var(--text);
  text-transform: none;
  letter-spacing: 0;
}
pre {
  padding: 12px 14px;
  background: var(--surface-2);
  border-radius: 8px;
  font-family: var(--mono);
  font-size: 13px;
  overflow-x: auto;
}
code {
  font-family: var(--mono);
  color: var(--code);
  font-size: 0.92em;
}
table {
  border-collapse: collapse;
  width: 100%;
}
td {
  padding: 6px 10px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
}
td:first-child {
  white-space: nowrap;
}
ul,
ol {
  padding-left: 22px;
}
</style>
