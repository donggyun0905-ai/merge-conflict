<script setup lang="ts">
import { cast, companyName } from '../../data/blackCast'
import { wornTitle } from '../../game/titles'
import PlayerAvatar from '../PlayerAvatar.vue'
import LogoMark from '../LogoMark.vue'
import { watch } from 'vue'
import DesktopScreen from './DesktopScreen.vue'
import { desktop, openApp } from '../../os/windows'
import { roomToRead, store } from '../../game/store'
import { currentMission } from '../../game/work'
import { rankById } from '../../data/ranks'
import { PLAYER } from '../../terminal/account'

const props = defineProps<{ visible: boolean }>()
const emit = defineEmits<{ standUp: [] }>()

// First time the PC is used this visit: show the boot sequence.
watch(
  () => props.visible,
  (visible) => {
    if (visible && !desktop.booted) setTimeout(() => (desktop.booted = true), 1600)
  },
  { immediate: true },
)

function logIn() {
  desktop.loggedIn = true
  // Apps that start with the PC, like a real work laptop.
  openApp('portal')
  // The one who handed out today's work first.
  desktop.messengerRoom = roomToRead(currentMission.value?.from) ?? desktop.messengerRoom
  openApp('messenger')
}
</script>

<template>
  <div class="computer">
    <Transition name="fade" mode="out-in">
      <div v-if="!desktop.booted" key="boot" class="boot">
        <LogoMark :size="72" />
        <p>{{ cast.black ? 'Helltivus' : 'Dativus' }} OS</p>
        <div class="boot-bar"><div /></div>
      </div>

      <div v-else-if="!desktop.loggedIn" key="login" class="login">
        <div class="login-card">
          <span class="login-avatar"><PlayerAvatar :size="84" /></span>
          <strong>{{ store.profile.name ?? `${rankById[store.career.rank].name} 개발자` }}</strong>
          <span v-if="store.profile.name" class="login-rank">{{ rankById[store.career.rank].name }}</span>
          <span v-if="wornTitle()" class="login-title">「{{ wornTitle()!.name }}」</span>
          <span class="login-mail">{{ PLAYER.email }}</span>
          <button @click="logIn">로그인</button>
          <span class="login-hint">(주){{ companyName() }} 사내 PC</span>
        </div>
        <button class="login-leave" @click="emit('standUp')">{{ store.home.at ? '← 노트북 덮기' : '← 자리로' }}</button>
      </div>

      <DesktopScreen v-else key="desktop" :active="visible" @stand-up="emit('standUp')" />
    </Transition>
  </div>
</template>

<style scoped>
.computer {
  height: 100%;
  background: #0e1217;
}
.computer > * {
  height: 100%;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.boot {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  background: #0e1217;
  color: #e8eef4;
}
.boot-mark {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: 20px;
  background: #ffffff;
  color: #121417;
  font-size: 34px;
  font-weight: 800;
}
.boot p {
  margin: 0;
  letter-spacing: 4px;
  font-size: 14px;
  color: #8fcdf0;
}
.boot-bar {
  width: 180px;
  height: 4px;
  border-radius: 999px;
  background: #233040;
  overflow: hidden;
}
.boot-bar div {
  height: 100%;
  background: #8fcdf0;
  animation: load 1.5s ease-out forwards;
}
@keyframes load {
  from {
    width: 0;
  }
  to {
    width: 100%;
  }
}

.login {
  position: relative;
  display: grid;
  place-items: center;
  background:
    radial-gradient(900px 500px at 50% 120%, rgba(47, 143, 208, 0.45), transparent 60%),
    linear-gradient(160deg, #cfe9fb 0%, #9fd2f3 100%);
}
.login-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 32px 44px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.7);
  backdrop-filter: blur(16px);
  box-shadow: 0 18px 48px rgba(17, 20, 24, 0.15);
}
.login-avatar {
  display: grid;
  place-items: center;
  width: 84px;
  height: 84px;
  margin-bottom: 8px;
  border-radius: 50%;
  background: #ffffff;
  font-size: 40px;
}
.login-card strong {
  font-size: 18px;
}
.login-mail {
  font-size: 13px;
  color: var(--muted);
}
.login-title {
  color: var(--sky-strong);
  font-size: 13px;
  font-weight: 700;
}
.login-rank {
  margin-top: -4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--sky-strong);
}
.login-card button {
  margin-top: 14px;
  padding: 10px 40px;
  border: 0;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.login-card button:hover {
  background: #2b3036;
}
.login-hint {
  margin-top: 10px;
  font-size: 12px;
  color: var(--faint);
}
.login-leave {
  position: absolute;
  left: 20px;
  top: 20px;
  padding: 8px 12px;
  border: 0;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.6);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

/* 지옥회사's PC, in the colours of its wallpaper (DesktopScreen.vue hellSky). */
:global(html.hell .computer .login) {
  background:
    radial-gradient(900px 480px at 78% 112%, #d3123f 0%, transparent 65%),
    linear-gradient(165deg, #14060b 0%, #4a0a1b 100%);
}
:global(html.hell .computer .login-card) {
  background: rgba(255, 244, 246, 0.94);
}
:global(html.hell .computer .boot p) {
  color: #ff8fa3;
}
:global(html.hell .computer .boot-bar div) {
  background: #ff4d6d;
}
</style>
