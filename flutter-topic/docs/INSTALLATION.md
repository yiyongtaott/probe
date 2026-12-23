# Android Build, Installation, and Device Checks

[Project overview](../README.md)

## Toolchain and build

Use the installed Flutter SDK, JDK 17, and Android SDK. The previous workstation used:

- JDK: `D:\aMyDrivesF\JAVA\IntelliJ IDEA 2019.2.3\jdk-17.0.12`
- Android SDK: `D:\aMyDrivesF\app\Android\Sdk`
- ADB: `D:\aMyDrivesF\app\Android\Sdk\platform-tools\adb.exe`

Check paths before reuse. If needed, configure the existing JDK in PowerShell:

```powershell
$env:JAVA_HOME = 'D:\aMyDrivesF\JAVA\IntelliJ IDEA 2019.2.3\jdk-17.0.12'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$env:GRADLE_OPTS = '-Xmx4096m -Dorg.gradle.jvmargs=-Xmx4096m'
```

From `flutter-topic/`:

```powershell
flutter doctor
flutter pub get
flutter build apk --release
```

Output: `build/app/outputs/flutter-apk/app-release.apk`. This guide replaces the duplicated installation steps in the former README and `????.md`.

## Select the device

```powershell
adb devices
```

For Android wireless debugging, use the pairing and connection endpoints shown by the device. Their ports may differ and can change:

```powershell
adb pair '<pairing-host>:<pairing-port>'
adb connect '<device-host>:<connection-port>'
```

Enter the device-displayed pairing code when prompted. An alternative USB-initiated workflow is `adb tcpip 5555`, then `adb connect '<device-ip>:5555'` on the same reachable network. Do not mix the fixed TCP port from that workflow with a previously recorded wireless-debugging port.

When several devices are connected, add `-s <serial>` to every subsequent ADB command. Historical addresses such as `192.168.10.4:39997` are not reusable device configuration.

## Install and confirm

From the project directory:

```powershell
adb install -r .\build\app\outputs\flutter-apk\app-release.apk
```

On realme/ColorOS, watch the phone for an installation confirmation. Approve it on the device while installation is pending. Previous tests observed a prompt after roughly fourteen seconds, but timing and layout vary. Do not blindly tap historical screen coordinates or assume a stalled command means compilation failed.

For automation that must keep the shell available while the phone prompt is handled, start a hidden helper and collect its result:

```powershell
$topicApk = (Resolve-Path '.\build\app\outputs\flutter-apk\app-release.apk').Path
$topicAdb = (Get-Command adb).Source
$topicInstall = Start-Process -FilePath $topicAdb `
  -ArgumentList @('install', '-r', $topicApk) `
  -WindowStyle Hidden -PassThru
# Confirm the installation prompt on the phone, then collect completion.
$topicInstall.WaitForExit()
$topicInstall.ExitCode
```

Use an execution tool's asynchronous process polling when available. Avoid placing a UI-confirmation action after a blocking install in the same command. Do not use `-d` by default; downgrading is a separate troubleshooting decision.

## Permissions

Open the app and use Android settings to enable notifications, the TulpaTopic accessibility service, and background/battery exemptions appropriate to the device. Sideloaded apps may require allowing restricted settings from the app's system information page. Enable overlay access only when the relevant feature needs it.

Prefer the system accessibility UI, which preserves other enabled services. The old command that overwrote `enabled_accessibility_services` with only this app could disable other apps' services and has been removed from the standard setup.

Read-only checks:

```powershell
adb shell pm list packages com.example.tulpa_topic
adb shell settings get secure enabled_accessibility_services
adb shell dumpsys accessibility
adb shell dumpsys activity services com.example.tulpa_topic
adb shell appops get com.example.tulpa_topic
adb shell dumpsys package com.example.tulpa_topic
```

An Android 13+ notification grant may be useful for a selected test device:

```powershell
adb shell pm grant com.example.tulpa_topic android.permission.POST_NOTIFICATIONS
```

App-op support and OEM controls vary. A successful command does not replace checking actual notification delivery or service survival.

## Functional checks and logs

Use the app's debug page to inspect accessibility state, the current title, material counts, the dynamic whitelist, AI connectivity, and test notifications. Switch between an allowed app, its text input, a non-allowed app, and the launcher. Confirm only intended titles enter the material pool. Check topic generation separately from the native fixed app-exit notification.

```powershell
adb logcat -d -v time -s TulpaAccessibility
adb shell input keyevent KEYCODE_HOME
adb shell uiautomator dump /sdcard/window.xml
adb exec-out cat /sdcard/window.xml
```

Dart logging uses `AppLog`; Kotlin uses the `TulpaAccessibility` tag. Internal capture and whitelist files live in the app's private `files/` directory. Prefer the debug page; `adb shell run-as com.example.tulpa_topic` is available only for debuggable builds. Unprivileged ADB cannot normally read release app data under `/data/user/0/`.
