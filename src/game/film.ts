import { reactive } from 'vue'
import { focusedApp } from '../os/windows'
import { store } from './store'

/** The lesson film (components/LessonVideo.vue) playing right now, if any. */
export const film = reactive({ playing: false })

/** Game time waits while the player watches a film, but not while it plays behind another window. */
export const watchingFilm = () => film.playing && (store.view !== 'computer' || focusedApp.value === 'wiki')
