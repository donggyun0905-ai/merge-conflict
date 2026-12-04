import './polyfills'
import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import './game/save' // restore or start the game as early as possible

createApp(App).mount('#app')
