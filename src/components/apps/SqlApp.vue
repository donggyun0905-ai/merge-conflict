<template>
  <div class="locked">
    <div class="lock">🔒</div>
    <p class="title">DB 접근 권한이 없습니다</p>
    <p>운영 DB 접근은 <b>주니어 승진</b> 후 권한이 부여돼요.</p>
    <p class="sub">권한 요청: 인프라팀 · 승인자 마도진 실장</p>
  </div>
</template>

<style scoped>
.locked {
  display: grid;
  place-content: center;
  gap: 4px;
  padding: 24px;
  text-align: center;
  color: var(--muted);
  font-size: 14px;
}
.locked p {
  margin: 0;
}
.lock {
  font-size: 36px;
  margin-bottom: 6px;
}
.title {
  color: var(--text);
  font-weight: 700;
  font-size: 16px;
}
.sub {
  margin-top: 8px !important;
  font-size: 12px;
  color: var(--faint);
}
</style>
