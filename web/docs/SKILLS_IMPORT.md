# Public skills import

The directory contains 141 imported skills in addition to Kuchi’s five core skills. The source of truth is `agent/skills/catalog.json`; `sources.lock.json` pins revisions and `import-report.json` records each decision.

| Source | Pinned commit | Imported skills |
| --- | --- | ---: |
| [AbubakrChan/product-launch-motion](https://github.com/AbubakrChan/product-launch-motion) | `edbfb105382f21507bad895d8b5f6e0faa67487c` | 1 |
| [shadcn-labs/snapcn](https://github.com/shadcn-labs/snapcn) | `b5fb3ba23065074820dacd9278b7ea51e57ac1a9` | 7 |
| [Remocn/remocn](https://github.com/Remocn/remocn) | `dcb684f238c6217c7e6e6e96195d1b25def9a998` | 5 |
| [nexu-io/openmotion](https://github.com/nexu-io/openmotion) | `e71c2b6c21e99085bcd6e338b6f3af7a5b37a18c` | 113 |
| [motionvideohq/motionvideo.xyz](https://github.com/motionvideohq/motionvideo.xyz) | `d3ade9bed7caba74f224e227a59dcdfa894d032f` | 2 |
| [remotion-dev/skills](https://github.com/remotion-dev/skills) | `95b307d6c8b2de01548b5c8f8a1e396c18c83bbd` | 0 |
| [anthropics/skills](https://github.com/anthropics/skills) | `c82f95bc9d46711013adb11f692bcd915f559ce0` | 10 |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | `18e8440f8e9eebe072fe1617bf19af957e942a97` | 3 |

## License and content decisions

- Product Launch Motion includes the current skill and its authored references, LICENSE and NOTICE. Example films, screenshots and the legacy example still are excluded under its NOTICE.
- MotionVideo includes its public service entry skill and cinematic-shot skill. The paid nine-skill Pro pack and Pro prompts are excluded.
- Snapcn includes its seven public workflow skills. Remocn includes its five public plugin skills.
- OpenMotion includes its Apache-2.0 creative recipes and production skills under library/skills and skills. Each keeps its upstream tool prerequisites. Recipes describe workflows and may depend on OpenMotion’s services.
- Anthropic skills are checked against their own LICENSE.txt. Ten relevant Apache-2.0 creative/development workflows are included.
- Vercel skills with an explicit MIT frontmatter declaration are included with source attribution and the full MIT grant.
- Official Remotion skills have no verified MIT or Apache-2.0 grant at the pinned revision. They remain linked from the Skills page and are recorded as excluded from redistribution.
- Supporting authored text and source files are preserved. Binary media and font assets are excluded from this skill import. Dependencies retain their own licenses and are installed separately by the user’s agent.

## Update and review

Run `npm run skills:import` in web/ to reproduce the pinned import. Pass `-- --refresh` to inspect current upstream revisions. Review source and license changes before publishing. Run `npm run skills:discover` for a popularity-ranked public GitHub candidate report; it does not import candidates. Personal visitors add inspected public skills to their own browser and can submit a GitHub issue for public review.

## Excluded candidates

- remotion-dev/skills/skills/remotion-best-practices/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-captions/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-create/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-docs/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-elements/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-interactivity/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-license/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-maps/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-markup/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-multimedia/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-render/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-saas/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-studio/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- remotion-dev/skills/skills/remotion-upgrade/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
- vercel-labs/agent-skills/skills/web-design-guidelines/SKILL.md — No verified MIT or Apache-2.0 grant for this skill.
