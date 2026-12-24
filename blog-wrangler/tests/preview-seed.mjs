// Generate synthetic local D1 rows for a reviewable dashboard.
// Usage: node tests/preview-seed.mjs [output.sql]
import { writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const output = process.argv[2]
  ? (isAbsolute(process.argv[2]) ? process.argv[2] : resolve(process.argv[2]))
  : join(root, '.wrangler/preview-seed.sql')
const now = Date.now()
const hour = 3600000
const day = 24 * hour
const esc = value => "'" + String(value).replaceAll("'", "''") + "'"
const val = value => value === null || value === undefined ? 'NULL' : typeof value === 'number' ? String(value) : esc(value)
const lines = []

const devices = [
  ['desktop', 'Visual Studio Code', '203.0.113.10', '192.168.1.10', 'Lake House', '85% · 充电中'],
  ['notebook', 'Studio', '203.0.113.11', '192.168.1.11', 'Lake House', '72%'],
  ['phone', '音乐', '203.0.113.12', '192.168.1.12', 'Lake House', '64%'],
]
lines.push(`INSERT OR REPLACE INTO devices (id,status,last_seen,updated_at,last_ip,lan,wifi,battery) VALUES ${devices.map(([id, status, ip, lan, wifi, battery], index) =>
  `(${[id, status, now - index * 60000, new Date(now).toISOString(), ip, lan, wifi, battery].map(val).join(',')})`).join(',')};`)

const titles = {
  desktop: ['Visual Studio Code', 'Figma', '浏览器'],
  notebook: ['Studio', 'Visual Studio Code', '终端'],
  phone: ['音乐', '播客', '地图'],
}
const activity = []
for (let offset = 0; offset < 7; offset++) {
  for (const [device, list] of Object.entries(titles)) {
    list.forEach((title, index) => {
      const duration = (35 + offset * 5 + index * 17) * 60000
      const recorded = now - offset * day - (index + 1) * 2 * hour - (device === 'phone' ? hour : 0)
      activity.push([device, title, '192.168.1.10', 'Lake House', '80%', recorded, recorded - duration, duration])
    })
  }
}
lines.push(`INSERT INTO activity_history (device_id,window_title,lan,wifi,battery,recorded_at,started_at,duration_ms) VALUES ${activity.map(row => `(${row.map(val).join(',')})`).join(',')};`)

for (let offset = 1; offset <= 6; offset++) {
  const date = new Date(now + 8 * hour - offset * day).toISOString().slice(0, 10)
  const bedtime = Date.parse(date + 'T23:00:00+08:00')
  lines.push(`INSERT OR IGNORE INTO device_states (device_id,at,state,title) VALUES ('phone',${bedtime},'inactive','息屏'),('phone',${bedtime + 8 * hour},'active','音乐');`)
}

const messages = [
  ['旅人', '今晚的月亮真漂亮。', now - 50 * 60000],
  ['云间客', '刚看完今天的报告。', now - 35 * 60000],
  ['星河', '晚上好，今天也辛苦了。', now - 20 * 60000],
  ['小满', '正在整理这周的活动记录。', now - 10 * 60000],
]
lines.push(`INSERT INTO messages (user,content,timestamp,session_id) VALUES ${messages.map(([user, content, timestamp]) => `(${[user, content, timestamp, 'preview'].map(val).join(',')})`).join(',')};`)

const beijingDay = new Date(now + 8 * hour).toISOString().slice(0, 10)
const summary = `**今日活动**\n上午用笔记本整理了项目文档，下午在台式电脑上完成界面调整，晚间用手机听了音乐和播客。\n\n**设备**\n* **台式电脑** 主要用于开发和设计。\n* **笔记本电脑** 主要用于文档和终端。\n* **手机** 主要用于音乐和通勤。`
lines.push(`INSERT OR REPLACE INTO daily_summaries (day,start_ms,end_ms,summary,status,error,updated_at) VALUES (${[beijingDay, now - day, now, summary, 'success', null, now].map(val).join(',')});`)

const visitors = [
  ['preview-1', '旅人', 0, '203.0.113.21'],
  ['preview-2', '云间客', 2, '203.0.113.22'],
  ['preview-3', '星河', 4, '203.0.113.23'],
  ['preview-4', '小满', 6, '203.0.113.24'],
]
for (const [id, name, preset, ip] of visitors) {
  const timing = JSON.stringify({ visitFg: 1800000, visitBg: 300000, fg: 7200000, bg: 1200000, at: now })
  lines.push(`INSERT OR REPLACE INTO visitor_profiles (id,token_hash,name,preset,first_seen,last_seen,last_ip,observed_ms,checkpoint,timing) VALUES (${[
    id, 'preview-token-' + id, name, preset, now - 6 * day, now - preset * 5 * 60000, ip, 9000000 - preset * 500000, 0, timing,
  ].map(val).join(',')});`)
}

const sleepRows = []
for (let offset = 1; offset <= 6; offset++) {
  const wakeDay = new Date(now - offset * day + 8 * hour).toISOString().slice(0, 10)
  const wake = Date.parse(wakeDay + 'T07:00:00+08:00')
  const bedtime = Date.parse(wakeDay + 'T23:00:00+08:00') - day
  sleepRows.push(`('${wakeDay}','phone','desktop,notebook',${bedtime},${wake},${8 * hour},0,'medium','screen-state',1,${now},0)`)
}
lines.push('INSERT OR REPLACE INTO sleep_daily_stats (day,phone_id,computer_set,bedtime,wake_time,duration_ms,switches,confidence,source,algorithm_version,computed_at,dirty) VALUES '
  + sleepRows.join(',') + ';')

writeFileSync(output, lines.join('\n') + '\n')
console.log(`Wrote ${lines.length} SQL statements to ${output}`)
