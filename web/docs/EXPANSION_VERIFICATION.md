# Kuchi expansion verification — 12 December 2026

Implemented on `codex/kuchi-expansion`, based on `a9f42e4`. No deployment was performed.

## Delivered

- 1,570 registry items: 185 existing, 66 Snapcn, 940 Remocn, 379 OpenMotion. The public browser excludes shared libraries and one existing preview-less item, leaving 1,504 browseable components. Provenance, pinned revisions, licenses, dependencies and source files travel in the registry. See [component import report](component-import-report.md) for exclusions and source counts.
- 141 imported skills plus five Kuchi skills. All four requested repositories are represented; Product Launch Motion and selected Anthropic/Vercel skills are included. Only verified MIT/Apache-2.0 sources are redistributed. MotionVideo Pro material, restricted sample movies and entries requiring separately licensed media are excluded.
- Featured/Browse/My Skills, individual indexable pages, GitHub inspection and review before local saving, update checks, collection import/export and a prefilled public-submission issue link. Nothing submits an issue automatically. Imported instructions are displayed, never executed by the importer.
- Browser editor with four validated text scenes and an image scene. Timeline editing, trims, durations, props, fonts, colors, undo/redo, project presets, local IndexedDB projects/media, portable JSON, audio and real MP4 export. The broader catalog remains installable separately. Export requires the displayed Remotion license and telemetry acknowledgement; an optional public license key is supported.
- MCP Apps component/video previews, paginated skills search, component provenance filters, valid editor project documents, current SDK compatibility and cache metadata. Discovery output and source caches are bounded. Large upstream skill content is fetched on demand and checked against pinned digests.
- Skills, Editor and Sponsors navigation; sponsor tiers; explicitly labeled hourly demo count. Removed the homepage connected-agents/visit sentence and changed the CTA to Browse components.
- Preserved native scrolling, movie-wall drift, ambient clips, SEO canonicals, original connection paths and Cloudflare route ownership. Source text endpoints have sandbox/nosniff headers; static asset caches remain separate from page caches.

## Checks

- Production Astro build: zero errors, 37.98 seconds in the isolated checkout and 41.89 seconds in the original checkout. A first original-checkout attempt ran out of disk space; temporary task artifacts were removed before the successful rerun.
- Web tests: 63 passing. MCP tests: 88 passing. Existing reference frontend tests: two passing.
- Native Chrome: real public GitHub discovery, skill preview/save/reload, collection export/remove/import, submission-link generation, raw text headers and mobile layout passed.
- Editor: actual H.264 MP4/AAC audio download; all four text scenes and the image scene exported; local media restored after reload/JSON round-trip; cancellation and retry passed. Production export independently checked with ffprobe.
- Catalog: 947 imported Remotion dependency graphs compile; filtering, paging, source-only fallbacks and full 1.44MB source-file loading verified.
- Movie wall: 264 posters loaded, an ambient video had decoded frames and advanced playback, and `tg-drift` remained active.
- All 1,826 prerendered HTML pages checked for local generated asset references; no missing paths. Asset count 4,342; largest static asset 1.95MB.
- Cloudflare MCP dry run succeeded without deployment: 3,171.77KiB upload / 649.49KiB gzip. Imported skill content digests checked against every source file.
- Scope guard passes. Unrelated generated daily-stat changes are excluded. Authored diffs pass whitespace checks with the repository's CRLF convention; vendored license/source formatting is retained.

## Size comparison

Bytes, raw / gzip. The baseline is the optimized Kuchi build before this feature expansion, not the original unoptimized website. Gzip sizes are local estimates, not measured CDN transfer sizes.

| Artifact | Before expansion | After expansion |
| --- | ---: | ---: |
| Homepage HTML | 175,830 / 26,899 | 177,174 / 27,171 |
| Components HTML | 683,489 / 59,339 | 208,229 / 30,141 |
| Skills HTML | 66,568 / 17,214 | 324,926 / 45,869 |
| Editor HTML | New page | 23,005 / 6,670 |
| Sponsors HTML | New page | 47,864 / 14,315 |
| All emitted CSS | 177,887 / 35,992 | 186,158 / 38,799 |
| All emitted JS | 808,708 / 284,002 | 3,779,909 / 1,134,690 |

The complete emitted JS total includes optional browser rendering/codecs. Those are loaded when exporting from the editor, and are not linked by the homepage. This expansion adds functionality rather than claiming a site-wide speedup. Components HTML decreased through initial paging and on-demand source loading. The hero's image/video assets were preserved.

## Dependency audit

The installed web dependency tree currently reports ten advisories (five moderate, four high, one critical); MCP tooling reports four (three high, one critical). All affected package versions are unchanged from the starting lockfiles: cross-spawn, ws, Wrangler/Miniflare, Astro/Cloudflare tooling and selector tooling. These are existing findings rather than new renderer/MCP Apps dependencies. A separate toolchain security update remains outstanding; no forced major downgrade or unrelated upgrade was applied.

## Files

[Exact changed-file list](expansion-files.txt) includes authored modules, vendored source, licenses and generated skill metadata/plugin copies. Key areas: `web/src/components/editor`, `web/src/lib/editor`, Skills directory/inspector/storage/routes, component catalog/registry/controller/detail routes, site navigation and sponsors, `agent-service/expansion.mjs`, `agent-service/upstream-skills.mjs`, MCP Apps, import scripts and tests.
