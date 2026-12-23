# Workmanager: Local Android-Only Fork

This directory vendors Workmanager 0.7.0 for the Probe app. The local plugin declaration exposes Android only; its iOS implementation is intentionally absent. Android scheduling retains the upstream implementation.

Probe uses this fork to keep the Workmanager iOS pod out of the dependency graph while the app's own native bridge handles iOS background fetch. See the [Probe development guide](../../docs/DEVELOPMENT.md) and [iOS guide](../../BUILD_IOS.md).

## Integration

The host application's `pubspec.yaml` depends on this directory by path. Probe uses Workmanager as an Android service-start fallback, while the foreground service owns continuous reporting. Do not add a second report/cache writer in the Workmanager callback.

Keep the plugin declaration, Dart API, Android implementation, and host startup code aligned when upgrading. Reintroducing an iOS implementation requires reviewing the host's deployment target and native background bridge.

## Provenance

Upstream project: [fluttercommunity/flutter_workmanager](https://github.com/fluttercommunity/flutter_workmanager).

[CHANGELOG.md](CHANGELOG.md) preserves upstream release history, including platform features that are not enabled in this local fork. It is provenance, not a description of the host app's current supported platforms. Preserve the included license and attribution files.
