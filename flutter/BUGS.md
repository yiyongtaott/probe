# Closed Legacy Dashboard Issues

[Project overview](README.md)

This is a historical record, not an active backlog. The full app now loads the shared Worker dashboard in a WebView.

| Former issue | Resolution |
| --- | --- |
| Incorrect Flutter chat field names | Dashboard chat is maintained in the shared Vue frontend. |
| Missing Cloudflare AI provider option | Provider controls belong to the shared dashboard. |
| Placeholder native AI summary page | Replaced by the shared dashboard interface. |
| Missing AI usage display | Usage display belongs to the shared dashboard. |
| External model-list retrieval | Model selection belongs to the shared dashboard. |

The full app keeps reporting separate from the on-demand WebView and disposes the WebView when leaving the foreground. Earlier memory estimates were not measurements repeated for the current build and are not performance guarantees. Report new native issues against the reporter, platform service, or WebView lifecycle; report dashboard feature issues against `blog-wrangler/`.
