# Topic Engine Architecture and Product Boundaries

[Project overview](../README.md)

## Product boundaries

Discussion material should reflect the user's actual browsing interests. AI may summarize titles, cluster materials, generate discussion openings, and organize facts supported by user records. It should not impersonate a Tulpa, reply on its behalf, infer an unsupported personality, or fabricate preferences or biography.

The early design described an unlabelled continuous conversation. Current source also supports chat roles, role-linked messages, and role profiles. Treat those implemented structures as part of the app rather than removing them to match the old design. Profile organization should remain grounded in recorded material and user-provided information.

## Capture and privacy

The Android service collects a title, application source, and timestamp. Capture is intended to exclude page bodies, images, videos, input contents, and private chat bodies. Preserve editable/password-field filtering. Apps outside the configured text-capture whitelist should expose only their application label; system UI and configured input-method packages are ignored.

Default title-capture apps include QQ, Bilibili, Zhihu, Weibo, Toutiao, and WeChat. The debug page can change the whitelist. Check the actual Kotlin defaults and user configuration when diagnosing a device rather than assuming defaults are active.

Whitelist state lives in `tulpa_whitelist.json` in internal app storage, avoiding cross-process SharedPreferences synchronization. Flutter updates it through the platform bridge; Kotlin watches changes with `FileObserver` and reloads the configured set. The accessibility output file is `tulpa_accessibility_window.json`. Keep filenames and JSON expectations aligned across Dart and Kotlin.

Storage is local, but configured AI providers receive the request content needed for the selected feature. Local database storage does not mean AI processing is entirely offline. Ollama can use a locally configured endpoint.

## Engines and notifications

- `topic_engine.dart` ranks materials and generates discussion prompts.
- `attention_tracker.dart` observes app transitions and detects a release window after at least five minutes in configured immersive apps. Foreground watching includes a ten-second fallback poll.
- `background_service.dart` orchestrates collection and topic work.
- `notification_service.dart` owns Flutter notification handling; notification selection can start a conversation from the stored suggestion.
- `profile_engine.dart` organizes role-linked conversation material and profile operations.

There is also a native app-exit notification path in `TulpaAccessibilityService.kt`, with a thirty-second throttle and a fixed placeholder notification. Distinguish this path from AI-generated topic notifications when debugging; a native exit notification does not prove topic generation ran.

Material filtering, ranking, day handling, and cleanup belong to the engine/storage code. The earlier product goal was a daily, refreshed material pool; inspect implementation before assuming every older record is automatically deleted at midnight.

## AI configuration

Provider adapters and model configuration support OpenAI-compatible services (including OpenRouter/custom endpoints), Anthropic, Gemini, and Ollama. Settings persist provider, base URL, API key, and model. Ollama does not require an API key. Topic generation depends on a usable provider configuration; material collection and local records remain separate concerns.

Maintain prompts in `topic_prompt_config.dart` and use `topic_generation_debug.dart` and the debug UI when investigating request/response problems. Keep product boundaries intact when changing providers or prompts.

## Native lifecycle

`TulpaAccessibilityService`, `TulpaKeepAliveService`, `TulpaBootReceiver`, `TulpaRestartReceiver`, `MainActivity`, and `TulpaApplication` implement capture, foreground keep-alive, restart handling, platform methods, and notification setup. The keep-alive/accessibility process is distinct from the Flutter UI. Vendor power restrictions can still affect survival; foreground services and restart receivers are not a universal guarantee.

## Data model

`LocalDatabase` opens `tulpa_topic.db`; the checked-in schema version is 4. Tables include:

| Tables | Responsibility |
| --- | --- |
| `material_pool` | Captured title/source/time, topic, weight, and day grouping. |
| `topic_suggestions`, `daily_topics` | Generated discussion openings and daily topic data. |
| `conversations`, `conversation_messages` | Sessions and recorded messages. |
| `chat_roles`, `role_profiles` | Roles and their saved profiles. |
| `facts` | Facts linked to source records. |

Update creation and upgrade paths together for schema changes, and validate existing database upgrades as well as a fresh install. Do not delete user data merely to avoid migration work.

## Coding conventions

Use the configured `flutter_lints`, relative Dart imports, immutable model fields and `const` constructors where practical, and typed asynchronous returns. Keep Kotlin constants grouped appropriately and preserve Dart/private-member conventions already used in each file. Keep project documents in English and exact runtime identifiers intact.
