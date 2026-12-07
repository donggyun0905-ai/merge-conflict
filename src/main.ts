import './polyfills'
import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import './game/save' // restore or start the game as early as possible
import { openTitle } from './game/title'
import { setupCrashReporting } from './game/crash'
import { setupDeviceNotice } from './game/device'
import { setupPwa } from './game/pwa'
import { setupSound } from './game/sound'
import { setupMusic } from './game/music'
import { setupAmbience } from './game/ambience'
import { setupDiscipline } from './game/discipline'
import { installFxRules } from './game/fx'
import { loadRemoteProblems } from './game/problems'
import { startNews } from './game/news'

const app = createApp(App)
setupCrashReporting(app)
setupPwa()
openTitle()
setupDeviceNotice()
setupSound()
setupMusic()
setupAmbience()
setupDiscipline()
installFxRules()
void loadRemoteProblems()
void startNews()
app.mount('#app')
