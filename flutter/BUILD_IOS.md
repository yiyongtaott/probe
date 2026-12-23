# iOS Build and Background Fetch

[Project overview](README.md)

## Repository implementation

`ios/Runner/AppDelegate.swift` registers legacy Background Fetch and forwards `backgroundFetch` over the `ultralightprobe/ios` MethodChannel. The handler in `lib/main_full.dart` calls `ReporterService.onWake()`. The native bridge retries while the Flutter controller or Dart handler is starting.

`Info.plist` enables `UIBackgroundModes = fetch`. The current design omits `BGTaskSchedulerPermittedIdentifiers`. The local Workmanager fork advertises Android only, keeping its iOS pod out of the dependency graph; the repository's iOS configuration targets iOS 12. Do not add the upstream iOS Workmanager implementation without reviewing deployment targets and scheduling behavior.

Background execution is system scheduled and has a limited execution budget. Do not promise a fixed reporting interval or Android-style continuous operation. The app reports its own iOS status; it has no Android accessibility equivalent for other apps' window titles. Validate background behavior on a physical device.

## Build on macOS

Use macOS with Xcode, its command-line tools, CocoaPods, and a working Flutter iOS toolchain. Windows is not the build host for this target. Run from `flutter/`:

```bash
flutter doctor
flutter pub get
open ios/Runner.xcworkspace
```

In Xcode, select the signing team and an appropriate bundle identifier, connect the target iPhone, and run the full app with `lib/main_full.dart` as the Flutter target. For command-line builds:

```bash
# Signed release archive; requires configured signing.
flutter build ipa --release -t lib/main_full.dart --dart-define=device=phone

# Compilation check only; the unsigned output is not an installable release.
flutter build ios --release -t lib/main_full.dart --dart-define=device=phone --no-codesign
```

IPA output is under `build/ios/ipa/`. Use the intended signing/distribution method to install it. Replace `phone` with a distinct device ID when this iPhone should have its own dashboard entry; the compile-time definition overrides the platform default.

## Validate changes

Check both a normal launch and a native background-fetch callback, confirm the Dart channel handler runs, and inspect the selected device entry on the dashboard. Compilation alone does not establish background scheduling or deployed reporting behavior. A future move to BGTaskScheduler requires a deliberate review of the native bridge, Info.plist, minimum iOS target, and Dart entry point together.
