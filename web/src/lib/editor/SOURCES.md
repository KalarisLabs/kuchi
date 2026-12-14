# Editor source attribution

The timeline model, component library / preview / property panel arrangement, clip background and font overrides, and reorder behavior adapt the MIT-covered Snapcn editor at commit `b5fb3ba23065074820dacd9278b7ea51e57ac1a9`.

- Upstream editor — https://github.com/shadcn-labs/snapcn/tree/b5fb3ba23065074820dacd9278b7ea51e57ac1a9/components/video-editor
- Timeline ruler and zoom math in `timeline-zoom.ts` — upstream `lib/video-editor/timeline-zoom.ts`
- `moveItem` in `project.mjs` — upstream `lib/video-editor/reorder.ts`
- Scene source in `components/editor/source/` — Kuchi's existing MIT adaptations of Snapcn's TextReveal, TextBuild, TextSwell, and TextHighlight components. Imports use Kuchi's locally loaded fonts for preview/export consistency.

Copyright (c) 2026 Sri Nath (snap-cn). The full MIT text is included in `web/THIRD_PARTY_LICENSES`.

Kuchi's project schema, IndexedDB media storage, browser export integration, and editor layout/styles are Kuchi adaptations. Remotion libraries retain their own licenses. Browser MP4 rendering sends licensing telemetry to Remotion, as disclosed in the export dialog. Projects and uploaded media stay in the browser.

Editor compatibility is explicit. Installable catalog source is served as data. Only the reviewed component implementations listed in `project.mjs` execute inside the editor. No arbitrary source from project JSON is evaluated.
