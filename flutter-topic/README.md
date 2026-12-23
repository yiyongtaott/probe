# Tulpa Topic Engine

An Android-focused Flutter application that turns browsing titles into material pools and discussion prompts. It also stores conversations, roles, facts, and role profiles. AI helps organize materials and generate prompts; it is not intended to impersonate a Tulpa or invent a personality.

This app has its own Android package (`com.example.tulpa_topic`), SQLite database, accessibility service, and AI settings. It shares capture concepts with the [Probe client](../flutter/README.md), but does not depend on the Probe Worker report API.

## Workflow

1. Android accessibility captures allowed application titles and their source.
2. Local filters and attention tracking collect useful materials.
3. Ranking and optional AI processing produce discussion prompts.
4. Notifications offer a discussion entry point.
5. User-authored conversations and related records remain available locally.

The UI includes materials, suggestions, conversations, settings, and a debug page. Role/profile features have their own models, engine, and UI. See the [architecture and product guide](docs/ARCHITECTURE.md) for boundaries and implementation details.

## Quick start

Requires Flutter/Dart (SDK constraint `^3.7.2`), JDK 17, Android SDK, and an Android device for accessibility validation. Run from this directory:

```powershell
flutter pub get
flutter run
flutter build apk --release
```

This project's application entry point is `lib/main.dart`. APK output is `build/app/outputs/flutter-apk/app-release.apk`.

Enable the TulpaTopic accessibility service and notifications in Android settings. Configure the capture whitelist in the debug page and an optional AI provider in settings. Review the [installation and device guide](docs/INSTALLATION.md) for ADB, realme/ColorOS confirmations, and permission checks.

## Development map

| Path | Responsibility |
| --- | --- |
| `lib/main.dart`, `lib/ui/` | Application startup and pages. |
| `lib/shared/engine/` | Material ranking, topic generation, attention tracking, and role profiles. |
| `lib/shared/ai/` | Provider adapters, prompts, and generation diagnostics. |
| `lib/shared/storage/database.dart` | Local SQLite schema, migrations, and CRUD. |
| `lib/shared/services/` | Background orchestration, notifications, AI configuration. |
| `lib/shared/utils/` | Foreground capture bridge, filtering, and logging. |
| `android/app/src/main/kotlin/com/example/tulpa_topic/` | Accessibility, keep-alive, boot/restart receivers, and MethodChannel. |

## Validate changes

```powershell
flutter analyze
flutter test
```

Inspect the tests to understand their coverage. Accessibility extraction, notifications, cross-process whitelist updates, and background survival need device checks. Use the debug page to inspect foreground state, raw capture data, material count, configured whitelist, notifications, and AI connection diagnostics. Validate only this app unless the task deliberately changes shared behavior in Probe as well.

## Documentation

- [Product boundaries, architecture, and data](docs/ARCHITECTURE.md)
- [Build, installation, permissions, and device troubleshooting](docs/INSTALLATION.md)
- [Workspace directory](../要求/README.md)
