<script setup lang="ts">
import { deviceNotice, leaveToTitle, playOnPhone } from '../game/device'

/** On a phone: the game is made for a PC; continue anyway or go back. */
</script>

<template>
  <div v-if="deviceNotice.open" class="notice" role="dialog" aria-labelledby="phone-title">
    <div class="card">
      <h2 id="phone-title">PC 에서 가장 잘 돼요</h2>
      <p>
        Merge Conflict 는 진짜 터미널에 명령을 치고 코드를 고치는 게임이라 키보드와 넓은 화면이 필요해요. 휴대폰에서는
        글자가 작고 입력이 불편할 수 있어요.
      </p>
      <p class="tip">PC 브라우저에서 같은 주소로 들어오면 돼요. 클라우드 저장을 켜 두면 이어서 할 수 있어요.</p>
      <div class="actions">
        <button class="primary" @click="playOnPhone">그래도 계속하기</button>
        <button @click="leaveToTitle">타이틀로</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.notice {
  position: fixed;
  inset: 0;
  z-index: 95;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(14, 18, 23, 0.78);
}
.card {
  width: min(420px, 100%);
  padding: 22px 22px 20px;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
}
h2 {
  margin: 0 0 10px;
  font-size: 21px;
}
p {
  margin: 0 0 10px;
  font-size: 14.5px;
  line-height: 1.6;
}
.tip {
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 13.5px;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 14px;
}
button {
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
button.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
button:focus-visible {
  outline: 3px solid var(--sky-strong);
  outline-offset: 2px;
}
</style>
