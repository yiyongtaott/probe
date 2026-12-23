# Workspace Directory

This workspace contains four related projects. Start with the project named in the task and read its README before opening implementation files.

| Directory | Purpose | Project documentation |
| --- | --- | --- |
| `c/` | Native Windows activity reporter; sends window sessions and device status to the Worker. | [C reporter](../c/README.md) |
| `blog-wrangler/` | Cloudflare Worker API, D1 storage, and Vue monitoring dashboard. | [Worker and dashboard](../blog-wrangler/README.md) |
| `flutter/` | Probe client with background reporting and an on-demand WebView dashboard; includes Android, iOS, and desktop integration. | [Flutter Probe](../flutter/README.md) |
| `flutter-topic/` | Android topic application using local browsing materials, conversation records, and optional AI providers. | [Tulpa Topic](../flutter-topic/README.md) |

## Relationships

`c/` and `flutter/` report to `blog-wrangler/`. The Flutter full app also displays the Worker dashboard in a WebView. The Windows Flutter runner integrates native probe code. `flutter-topic/` shares accessibility concepts with Probe but has its own package, local database, and AI configuration; it does not use the Probe report API.

## Reference checkout

`reference-world-execute-web/` is a separate checkout of [FrostNovaOrg/world-execute-web](https://github.com/FrostNovaOrg/world-execute-web), downloaded to study continuous code-generated animation for the dashboard's game entrance. It is not a workspace application or deployment dependency. Project implementation and validation remain in `blog-wrangler/`.

## Choose the scope

| Task | Start here | Read another project when |
| --- | --- | --- |
| Windows window capture, idle detection, offline queue | `c/` | The report contract or server interpretation changes. |
| API, history, dashboard, AI summaries, D1, SEO | `blog-wrangler/` | A client payload or embedded dashboard behavior must change. |
| Probe Android accessibility, screen state, background service, iOS packaging | `flutter/` | Server behavior or Windows native integration is involved. |
| Topics, materials, conversations, role profiles, topic-app permissions | `flutter-topic/` | A change deliberately applies to both accessibility implementations. |

Work within the selected project by default. Build and validate that project; expand checks to affected consumers for shared API or integration changes. A task on one app does not imply rebuilding, installing, or deploying the other projects.

## Documentation conventions

- Keep workspace navigation here and detailed instructions inside the owning project.
- Write maintained Markdown in English. Preserve literal source identifiers and runtime labels when needed.
- Keep setup, architecture, and historical verification distinct. A past deployment or APK hash does not establish the current deployed state.
- Update the relevant project document with behavior changes. Avoid duplicating build and installation procedures across documents.
- Preserve existing user changes and generated artifacts unless the task specifically calls for changing them.

The former combined handoff has been consolidated into the four project READMEs and their linked guides. The Flutter development guide retains the useful dated verification reference.
