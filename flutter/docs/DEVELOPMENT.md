# Probe Client Development Guide

[Project overview](../README.md)

## Reporting and background execution

`ReporterService` serializes wake processing so timers, manual wakes, and file events do not reorder session boundaries. It watches accessibility and screen-state files for immediate changes; a 120-second timer provides a fallback. Screen-state events bypass the normal debounce.

Android uses `flutter_background_service` as the foreground reporting service. Workmanager is a fallback to start that service, not a second independent report loop: concurrent writers can race on the offline cache. Preserve this division when changing startup or boot behavior.

`OfflineCache` holds up to 200 entries and drops the oldest on overflow. Successful keepalive can flush queued sessions as one JSON array. Single-report HTTP calls use a ten-second timeout; batch sending uses fifteen seconds. LAN/Wi-Fi/battery values use a five-minute slow cache. Keep the [Worker report contract](../../blog-wrangler/docs/DEVELOPMENT.md#report-contract) and [C reporter behavior](../../c/README.md#reporting-behavior) in mind when changing session policy.

## Android accessibility and privacy

Package: `com.example.probe_app`.

- `ProbeAccessibilityService.kt` writes `probe_accessibility_window.json` under the app's internal `files/` directory.
- `ProbeDeviceState.kt` writes `probe_device_state.json` for screen-off and lock state.
- `DeviceInfo.getForegroundApp()` gives screen state priority over stale UsageStats results.
- Page-text extraction is limited to QQ (`com.tencent.mobileqq`) and Bilibili (`tv.danmaku.bili`). Other apps report their application label only.
- Skip editable/password inputs and sensitive input-related nodes. Ignore the configured input-method package.

QQ extraction prefers the upper title region and filters profile cards, avatars, status lines, tabs, and other low-value labels. Bilibili extraction attempts to retain meaningful video titles across comment/keyboard overlays while rejecting comments, input contents, counters, and promotional controls. Check actual accessibility nodes before adding heuristics; do not broaden capture to unrelated apps as a title fix.

## Screen-off and locked state

The exact runtime labels are `????` (screen off) and `????` (locked). They represent current device state and do not become activity-history sessions.

On `ACTION_SCREEN_OFF`, Kotlin sends a native one-shot `keepalive: 1` under a short partial wake lock because Dart networking may suspend immediately. The Worker preserves existing vitals when the ping omits them. Dart also sends status-only updates for system states. Older handoff text saying that screen-off never sends keepalive or appears in history is superseded by this implementation.

## Validation

```powershell
flutter analyze
flutter test
adb devices
adb shell settings get secure enabled_accessibility_services
adb shell dumpsys activity services com.example.probe_app
adb logcat -d -v time -s ProbeAccessibility ProbeDeviceState
```

The existing `test/widget_test.dart` exercises the counter demo in `main.dart`; passing it does not verify `main_full.dart`, background services, accessibility, or network reporting. Use a full-app build and device checks for those changes.

Check foreground title changes, allowed-app capture, non-allowed app labels, editable-input exclusion, lock/screen-off, background service survival, and offline retry as relevant. Compare live device state and completed history on the dashboard. Avoid assuming an old historical title proves the current APK still extracts it.

To inspect visible accessibility nodes:

```powershell
adb shell uiautomator dump /sdcard/window.xml
adb exec-out cat /sdcard/window.xml
```

Internal files are private. Access through `adb shell run-as com.example.probe_app` requires a debuggable installed build; ordinary release builds do not expose `/data/user/0/` through unprivileged ADB.

## Local toolchain reference

The earlier workspace used the following installations; check that they exist before reuse rather than downloading duplicates:

- JDK: `D:\aMyDrivesF\JAVA\IntelliJ IDEA 2019.2.3\jdk-17.0.12`
- Android SDK: `D:\aMyDrivesF\app\Android\Sdk`
- ADB: `D:\aMyDrivesF\app\Android\Sdk\platform-tools\adb.exe`

Set `JAVA_HOME` and add its `bin` to `Path` if Flutter is selecting the wrong JDK. Build commands belong in the project README and iOS guide.

## Historical verification: 2026-06-19

The former combined handoff recorded successful `flutter analyze`, `flutter test`, APK installation, accessibility activation, and foreground-service operation on a realme RMX3708 running Android 13 / realme UI 4.0. These are historical observations, not checks repeated for this documentation change.

It recorded the following APK SHA-256 values in order:

| Revision | SHA-256 |
| --- | --- |
| Earlier build | `DDF809C095AB74469E0E4BB1D98C1FA34F2B4B4F802CBEE5BEDBD8AF23D1F342` |
| Native screen-off fix | `9F81B77BF96410D6677E834A1792739F5A4745693670928E03C5AE8CAD105AC3` |
| Primary-domain change | `8FA7FFADFCDDB50B5604A681D38BC24458BD92F914A3FBAF9BDF0CF9B58D5CB5` |

That handoff also recorded deployment of the Worker dictionary compression/batch ingestion changes and builds of the native reporters. Recheck artifacts, installed package versions, and deployed schema when those facts matter to a new task. `probe-phone1.apk` was identified as a legacy artifact.
