# SEO Maintenance

[Project overview](README.md)

This replaces the earlier SEO implementation request. The checked-in frontend already includes metadata and static discovery files; do not treat the original task list as unimplemented work.

## Source locations

| File | Maintained content |
| --- | --- |
| `frontend/index.html` | Language, title, description, canonical URL, Open Graph, Twitter Card, JSON-LD, favicon, and initial HTML. |
| `frontend/public/robots.txt` | Crawler instructions. |
| `frontend/public/sitemap.xml` | Sitemap URLs. |
| `frontend/public/og-image.jpg` | 1200 x 630 social preview generated from the default dark artwork. |

Metadata currently uses `https://flandretiamat.dpdns.org/`. Keep canonical, social, structured-data, and sitemap URLs aligned when the public domain changes. The page language and content should describe the actual deployed product; the English documentation policy does not require translating the product UI.

## Maintenance checks

1. Read the existing initial HTML before changing it. Keep meaningful static content and semantic structure compatible with Vue mounting.
2. Keep titles and descriptions descriptive and accurate, with no placeholder text or keyword stuffing.
3. Keep structured data consistent with visible site content and ownership.
4. Preserve public indexing intent and update robots/sitemap references together.
5. Build with `npm run build` in `frontend/`, then inspect generated HTML and static files in `frontend/dist/`.
6. When deployment verification is requested, inspect HTTP responses for `/`, `/robots.txt`, and `/sitemap.xml` and confirm normal SPA/API behavior.

Regenerate the social image after changing the default dark artwork or the
visible site title with `npm run og` from `frontend/`. The generator uses the
installed Chromium/Edge through Playwright; set `PROBE_CHANNEL=msedge` to use
Edge. The generated JPEG is committed, so a normal frontend build does not
require a browser.

Maintain the existing Vue SPA, APIs, caching, and Cloudflare deployment model. Search indexing and deployed responses are external observations and are not established by the presence of these source files.
