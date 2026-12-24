import { createApp, defineAsyncComponent } from 'vue'
import App from './App.vue'
import './styles/custom.css'
import { gameMap } from './composables/theme'
import { initAppearance } from './composables/appearance'

initAppearance()
if(gameMap) document.documentElement.classList.add('map-loading')
const entry = /^\/scarlet-entry\/?$/.test(location.pathname)
const app = createApp(entry ? defineAsyncComponent(() => import('./components/ScarletEntry.vue')) : App)
app.config.errorHandler = (error, _component, context) => {
  console.error(error, context)
  if (document.getElementById('app-error')) return
  const notice = document.createElement('aside')
  notice.id = 'app-error'
  notice.className = 'notice'
  notice.setAttribute('role', 'alert')
  notice.textContent = '部分内容无法显示，请刷新后再试。'
  const retry = document.createElement('button')
  retry.className = 'text-action'
  retry.textContent = '刷新页面'
  retry.onclick = () => window.location.reload()
  notice.append(retry)
  document.body.prepend(notice)
}

app.mount('#app')
document.documentElement.classList.remove('booting')
