import { request } from './requests'
import { ref } from 'vue'
import { gameMap } from './theme'
import { API_BASE, BABY_DEVICE_ID } from '../utils/helpers'

const authUser = ref(gameMap ? '' : localStorage.getItem('fl_auth_user') || 'FlandreTiamat')
const authPass = ref('')
const authToken = ref(gameMap ? '' : localStorage.getItem('fl_auth_token') || '')
const authName = ref(gameMap ? '' : localStorage.getItem('fl_auth_name') || '')
const authDevice = ref(gameMap ? '' : localStorage.getItem('fl_auth_device') || '')
const authLoading = ref(false)
const restoring = ref(false)
const authStatus = ref('')

// ── 模块级共享：其他 composable / 组件直接使用，避免重复定义 ──
export function authHeaders() {
  return authToken.value ? { Authorization: 'Bearer ' + authToken.value } : {}
}

export function isLoggedIn() {
  return !!authToken.value
}

export function authState() {
  return { authToken, authName, authDevice }
}

export function useAuth() {
  function applyDevice(device) {
    const name = (device && (device.name || device.id)) || BABY_DEVICE_ID
    authDevice.value = name
    localStorage.setItem('fl_auth_device', name)
  }

  function applyAiProfile(profile, aiComposable) {
    if (!profile || !aiComposable) return
    aiComposable.applyConfig(profile)
  }

  async function restoreLogin(aiComposable) {
    const token = authToken.value
    if (!token) return
    restoring.value = true
    try {
      const res = await request(API_BASE + '/api/user/ai-config', { headers: authHeaders() })
      if (!res.ok && res.status !== 401) return
      if (!res.ok) throw new Error('登录已过期')
      const data = await res.json()
      if (token !== authToken.value) return
      authName.value = data.username || ''
      localStorage.setItem('fl_auth_name', authName.value)
      if (data.device) applyDevice(data.device)
      if (aiComposable) applyAiProfile(data.profile, aiComposable)
      authStatus.value = '已恢复账号配置'
    } catch (e) {
      if (token !== authToken.value || e.message !== '登录已过期') return
      authToken.value = ''
      authName.value = ''
      authDevice.value = ''
      localStorage.removeItem('fl_auth_token')
      localStorage.removeItem('fl_auth_name')
      localStorage.removeItem('fl_auth_device')
      authStatus.value = '登录已过期'
    } finally {
      restoring.value = false
    }
  }

  async function login(aiComposable) {
    if (authLoading.value) return
    authLoading.value = true
    authStatus.value = ''
    try {
      const res = await request(API_BASE + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: authUser.value, password: authPass.value }),
      })
      const data = await res.json()
      if (!res.ok) {
        authStatus.value = res.status === 401 ? '账号或密码有误' : '暂时无法登录，请稍后再试。'
        return
      }
      authToken.value = data.token
      authName.value = data.username
      authPass.value = ''
      localStorage.setItem('fl_auth_token', authToken.value)
      localStorage.setItem('fl_auth_user', authUser.value)
      localStorage.setItem('fl_auth_name', authName.value)
      if (data.device) applyDevice(data.device)
      if (aiComposable) applyAiProfile(data.profile, aiComposable)
      authStatus.value = '已加载账号配置'
    } catch {
      authStatus.value = '暂时无法登录，请稍后再试。'
    } finally {
      authLoading.value = false
    }
  }

  async function logout() {
    try {
      void request(API_BASE + '/api/auth/logout', { method: 'POST', headers: authHeaders() }).catch(() => {})
    } catch (e) { /* ignore */ }
    authToken.value = ''
    authName.value = ''
    authDevice.value = ''
    localStorage.removeItem('fl_auth_token')
    localStorage.removeItem('fl_auth_name')
    localStorage.removeItem('fl_auth_device')
    authStatus.value = '已退出，将使用本机配置'
  }

  return {
    authUser,
    authPass,
    authToken,
    authName,
    authDevice,
    authLoading,
    restoring,
    authStatus,
    authHeaders,
    applyAiProfile,
    restoreLogin,
    login,
    logout,
  }
}
