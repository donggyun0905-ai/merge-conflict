import { createApp } from 'vue'
import AboutPage from './AboutPage.vue'

// The about page is its own small app: it never loads the game.
createApp(AboutPage).mount('#about')
