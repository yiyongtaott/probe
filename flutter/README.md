# Flutter Probe Client

A background activity reporter with an on-demand WebView for the [Cloudflare dashboard](../blog-wrangler/README.md). Android uses accessibility and native screen-state capture; iOS uses a native background-fetch bridge. The Windows runner also integrates native probe code.

## Entry points

| File | Purpose |
| --- | --- |
| `lib/main_full.dart` | Full Probe app: background reporter and dashboard WebView. |
| `lib/main_reporter.dart` | Reporter-focused app entry. |
| `lib/main.dart` | Original Flutter counter demo; not the monitoring app. |

Always select the intended entry point. Plain `flutter run` or `flutter build apk` uses the demo.

## Android development

Requires Flutter/Dart (SDK constraint `^3.7.2`), Android SDK, and JDK 17. Run from this directory:

```powershell
flutter pub get
flutter run -t lib/main_full.dart --dart-define=device=phone
flutter build apk --release -t lib/main_full.dart --dart-define=device=phone
```

Release output: `build/app/outputs/flutter-apk/app-release.apk`. `probe-phone.apk` is an existing manually copied artifact, not the build output location. Do not infer its version from the filename.

`--dart-define=device=<id>` overrides device identity; Android and iOS default to `phone`. Kotlin screen-off reporting uses `BuildConfig.DEVICE_ID`, injected from the build definition, and must match Dart identity.

Enable the Probe accessibility service, usage access where required, background operation, and notifications using system settings. Validate on the target device; vendor background restrictions can affect service survival. ADB installation can require an on-device confirmation on realme/ColorOS.

## Layout and behavior

| Path | Responsibility |
| --- | --- |
| `lib/shared/background/reporter_service.dart` | Session loop, file events, keepalive, and offline cache. |
| `lib/shared/utils/device_info.dart` | Device identity, foreground state, and cached vitals. |
| `lib/shared/api/` | Report and dashboard API clients, server selection. |
| `android/app/src/main/kotlin/com/example/probe_app/` | Accessibility, screen state, application, and platform bridge. |
| `ios/Runner/AppDelegate.swift` | Native background fetch forwarded to Dart. |
| `third_party/workmanager/` | Local Android-only Workmanager fork. |

The full app creates the WebView when requested and disposes it when leaving the foreground. Dashboard features belong to `blog-wrangler/frontend/`; maintain one shared dashboard implementation.

The configured primary server is `https://flandretiamat.dpdns.org`. `server_selector.dart` can fall back to its configured HTTP ip6.arpa address. Native Android screen-off pings use the primary HTTPS host directly. Review both paths if changing server configuration.

## Further reading

- [Reporting, Android troubleshooting, validation, and historical handoff](docs/DEVELOPMENT.md)
- [iOS build and background-fetch guide](BUILD_IOS.md)
- [Closed legacy UI issues](BUGS.md)
- [Workspace directory](../要求/README.md)
