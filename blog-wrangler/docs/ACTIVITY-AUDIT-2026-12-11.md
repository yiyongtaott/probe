# Activity audit: 2026-12-11

## Scope and evidence

The audited window is `[2026-12-11 00:00:00, 2026-12-12 00:00:00)` in Asia/Shanghai, or `[1796918400000, 1797004800000)` in Unix milliseconds. The live public activity API was compared with a read-only D1 export of overlapping rows for `notebook`, `phone`, and `desktop`.

The export contains 2,594 raw rows: 1,584 notebook rows and 1,010 phone rows. The existing timestamp validation rejects 20 rows before clipping; title filters reject another 12 rows. There are no screen-state observations in this window or preceding observations available to establish the initial state. No production records were changed or deleted.

`tests/audit-day.mjs` replays the exported rows through the current Worker statistics handler and independently measures the union and intersection of the retained intervals. The local inputs are `tests/audit-2026-12-11-rows.json` and `tests/audit-2026-12-11-states.json`; the output is `tests/audit-2026-12-11-summary.json`. These are local diagnostic artifacts containing browsing data, not frontend assets.

## Reconciled totals

| Measurement | Duration |
| --- | --- |
| Notebook | 10:19:32.428 |
| Phone | 20:18:48.791 |
| Desktop | No records |
| Sum of device durations | 30:38:21.219 |
| Union of retained device intervals | 23:53:38, rounded down to seconds |
| Time with both devices reporting activity | 06:44:43, rounded down to seconds |

The chart displays summed device time, not a person's elapsed usage time. It correctly formats that total as `30h38m`. Neither individual device exceeds 24 hours. Cross-device overlap explains the arithmetic, but does not establish that the phone was actually used throughout its reported intervals.

## Long phone records requiring caution

Times below are Beijing time. Durations are truncated to whole seconds; rows reflect stored sessions, which may have been merged by historical ingestion code.

| Row ID | Title | Start | End | Counted duration |
| --- | --- | --- | --- | --- |
| 296056 | QQ - 猫娘！ 聊天信息 | 02:56:57 | 04:00:07 | 01:03:10 |
| 296383 | 全局搜索 | 06:09:43 | 06:41:43 | 00:31:59 |
| 296558 | Edge | 07:15:06 | 07:45:15 | 00:30:09 |
| 296559 | Edge | 07:45:15 | 08:15:40 | 00:30:24 |
| 296589 | QQ - Tulpa系统的小茶馆 | 08:22:59 | 16:10:00 | 07:47:00 |
| 296916 | QQ - 更多操作 | 17:16:15 | 17:47:13 | 00:30:58 |
| 297061 | 设置 | 18:04:56 | 18:30:56 | 00:25:59 |
| 297209 | 信息 | 18:30:56 | 19:47:08 | 01:16:12 |
| 297401 | 哔哩哔哩 - 合集 · 第37集 帮我把鞋脱了 | 20:03:38 | 20:54:28 | 00:50:49 |
| 297612 | 信息 | 20:54:57 | 21:36:18 | 00:41:20 |
| 298118 | 邮件 | 21:38:45 | 23:27:08 | 01:48:23 |

The uninterrupted QQ session is especially suspicious. Its timestamps pass structural validation, so the server currently includes it. Missing historical screen-off observations prevent determining how much of this interval was actual foreground use. The source of inflation cannot be uniquely attributed to the installed client or historical server merging using these stored rows alone. Arbitrarily capping every long session would also discard legitimate long use, so this investigation does not rewrite those records or assert a corrected true usage total.

## Visitor identity finding

The current frontend calls `/api/visitor/init` using `fl_visitor_token` from local storage. When this credential is absent, `src/visitors.js` creates a new random visitor profile. The current path does not call the older `generateFingerprint` helper. A new private browsing storage session therefore creates another recent-visitor row; the screenshot is consistent with this mechanism. Renaming or changing VPN while retaining the credential does preserve identity.

The earlier requirement for fingerprint-assisted deduplication was not preserved in the new visitor implementation. The old helper also includes changing network characteristics and truncates the canvas output, so restoring its previous call verbatim would not establish accurate identity. Browser fingerprint matches can assist display grouping but must not grant account access or control of another visitor's profile. Historical profiles created without fingerprint data cannot reliably be retrospectively merged from a shared IP alone.
