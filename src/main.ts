import './polyfills'
import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import './game/save' // restore or start the game as early as possible
import { openTitle } from './game/title'

openTitle()
createApp(App).mount('#app')
