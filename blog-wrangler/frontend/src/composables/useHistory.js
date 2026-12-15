import { request, pageCache } from './requests'
import { computed, ref, watch } from 'vue'
import { API_BASE, fmtHistoryDuration, BABY_DEVICE_ID, DEFAULT_PUBLIC_DEVICES } from '../utils/helpers'
import { authHeaders } from './useAuth'
import { gameMap } from './theme'

// 已登录（本地已有 token）时默认把私有设备（宝宝手机）一并选中
function defaultHistoryDevices() {
  const base = [...DEFAULT_PUBLIC_DEVICES]
  if (!gameMap && localStorage.getItem('fl_auth_token')) base.push(BABY_DEVICE_ID)
  return base
}

const historyPanelOpen = ref(true)
const historyDevices = ref(defaultHistoryDevices())
const historyRange = ref('604800000')
const historyRows = ref([])
const historyLoading = ref(false)
const historyPageSize = ref(gameMap ? 20 : 80)
const historyCursor = ref(null)
const historyNextCursor = ref(null)
const historyCursorStack = ref([])
const historyPage = ref(1)
const historyDone = ref(true)
const historyQueryStart = ref(0)
const historyQueryEnd = ref(0)

const pages = pageCache()
const applied = ref('')
const historyError = ref('')
const filters = computed(() => [[...historyDevices.value].sort().join(','), historyRange.value, historyPageSize.value].join('|'))
const changed = computed(() => !!applied.value && filters.value !== applied.value)
let generation = 0

// A slow response for a previous filter must not replace the newly selected page.
watch(filters, () => {
  ++generation
  historyLoading.value = false
  historyError.value = ''
  historyRows.value = []
  historyNextCursor.value = null
  historyCursorStack.value = []
  historyPage.value = 1
}, {flush:'sync'})

export function useHistory() {
  function clearHistory() {
    ++generation
    pages.clear()
    historyRows.value = historyCursorStack.value = []
    historyNextCursor.value = historyCursor.value = null
    applied.value = historyError.value = ''
    historyLoading.value = false
  }

  async function loadHistory(direction = 0) {
    if (historyLoading.value || !historyDevices.value.length || (direction && changed.value)) return
    const current = ++generation, key = filters.value
    const cursor = direction > 0 ? historyNextCursor.value : direction < 0 ? historyCursorStack.value.at(-1) : null
    const end = direction ? historyQueryEnd.value : Date.now()
    const params = new URLSearchParams({
      device: [...historyDevices.value].sort().join(','),
      start: end - Number(historyRange.value), end, pageSize: historyPageSize.value
    })
    if (cursor) {
      params.set('cursorTs', cursor.ts)
      params.set('cursorId', cursor.id)
    }
    historyLoading.value = true
    historyError.value = ''
    try {
      const data = await pages.get(!cursor ? key : params.toString(), async () => {
        const res = await request(API_BASE + '/api/history?' + params, { headers: authHeaders() })
        if (!res.ok) throw new Error('历史加载失败')
        return { ...await res.json(), cutoff: end, start: Number(params.get('start')) }
      })
      if (generation !== current) return
      applied.value = key
      historyQueryEnd.value = data.cutoff
      historyQueryStart.value = data.start
      if (!direction) historyCursorStack.value = []
      else if (direction > 0) historyCursorStack.value.push(historyCursor.value)
      else historyCursorStack.value.pop()
      historyPage.value = historyCursorStack.value.length + 1
      historyCursor.value = cursor
      historyRows.value = data.history || []
      historyDone.value = !!data.done
      historyNextCursor.value = data.nextTs ? { ts: data.nextTs, id: data.nextId || 0 } : null
    } catch (e) {
      if (generation === current) historyError.value = e.message
    } finally {
      if (generation === current) historyLoading.value = false
    }
  }

  return {
    historyPanelOpen, changed, clearHistory, historyError, filters,
    historyDevices,
    historyRange,
    historyRows,
    historyLoading,
    historyPageSize,
    historyCursor,
    historyNextCursor,
    historyCursorStack,
    historyPage,
    historyDone,
    historyQueryStart,
    historyQueryEnd,
    loadHistory,
    fmtHistoryDuration,
  }
}
