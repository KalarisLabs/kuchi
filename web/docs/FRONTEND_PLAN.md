# Authorized expansion — 12 December 2026

The user approved the Kuchi expansion plan in this chat. This authorizes edits to the
Astro frontend, agent-service, agent skills, plugin skill bundles, import tooling,
third-party license notices, and narrowly scoped tests/configuration needed for
the component catalog, Skills directory, browser editor, MCP Apps and protocol
compatibility, sponsors, and the homepage changes. The historical migration
boundaries below describe the earlier project phase. This expansion supersedes
those boundaries for these deliverables.

Preserve the homepage animated movie wall, native scrolling, established tool names,
connection links, existing discovery endpoints, and the Cloudflare route ownership.
Verify builds and tests locally. Deployment remains a separate user decision.

# Kuchi frontend migration plan

Status (2026-11-13): **S0-S2 done.** Libraries installed; every page and static section is an Astro component; the old
scripts and stylesheet are ported into `web/src`. Not yet done: turning the script-driven parts (connect panel, filters,
cards, dialog) into shadcn/React components (S3-S5), the motion pass (S6), and cutover (S7). Nothing is committed or deployed.
Owner: the UI/UX orchestrator (see `AGENT_ROSTER.md`).
A UX and trust plan is proposed in `UX_TRUST_PLAN.md` (2026-11-14). It is **not approved**: until the user approves
its section 8, the non-goals below stand and no agent builds from it.
Read this whole file before touching anything under `web/`. If this file and your memory disagree, this file wins.
If this file and the code disagree, the code wins: fix this file in the same change.

## 1. Goal and non-goals

**Goal.** Replace the hand-written HTML/CSS/JS gallery (`site/`) with an Astro frontend (`web/`) that uses
shadcn/ui components, Tailwind 4, and a small amount of motion, built to Emil Kowalski's design-engineering rules,
without changing what the site does, says, or measures.

**Non-goals (hard).**
- No backend work. No MCP server, no agent service, no data pipeline, no analytics backend.
- No redesign of copy, catalog, or product behavior. This is a rebuild of the UI layer, with polish.
- No new routes that could shadow backend routes (section 4).

## 2. Hard boundaries (enforced by `npm run check:scope`)

| | Paths |
|---|---|
| **May edit** | `web/src/**` (except the two infra routes below), `web/docs/**`, `web/scripts/check-scope.mjs`, `web/test/**`, `web/components.json`, `web/astro.config.mjs`, `web/tsconfig.json`, `web/package.json` + lockfile (only for packages named in section 5) |
| **Changed once, with reason** | `web/scripts/stage.mjs` no longer stages the old pages, stylesheet and scripts into `public/` (they would collide with the Astro routes). Further changes still need approval |
| **Needs explicit user approval** | `web/wrangler.jsonc` (deploy config), `web/scripts/stage.mjs`, anything in `.github/` |
| **Never edit** | `agent-service/**`, `agent/**`, `plugin/**`, `server.json`, `directory-submission/**`, `site-worker/**`, `site/**`, `data/**`, `scripts/**`, `videos/**`, `previews/**`, `web/src/pages/relay/**`, `web/src/pages/assets/**`, `web/public/**` (generated, wiped on every build) |

`site/` is the **reference** the new UI must match until cutover. `web/src` is now a port of it, so a change in `site/`
does not reach the new frontend by itself: `npm test` in `web/` fails when `site/app.js`, `site/connect.js`, the analytics
modules, `site/index.html` or the legal pages drift, and the change must then be ported. It is also being edited by another session right now
(at planning time `git status` showed uncommitted changes in `site/index.html`, `site/status.html`, and `site-worker/`,
and earlier in `agent-service/`). Never "fix" or revert those. Record the commit you compared against in every slice.

## 3. Verified current state (checked 2026-11-13)

| Fact | Evidence |
|---|---|
| Old gallery: `site/index.html` (10 KB), `style.css` (21 KB), `app.js` (282 lines), `connect.js`, plus `analytics*.mjs`, `daily-stats.mjs`, legal pages | `site/` |
| New app already scaffolded: Astro 7, `@astrojs/cloudflare` 14, Tailwind 4 via `@tailwindcss/vite`, output `server` | `web/package.json`, `web/astro.config.mjs` |
| Pages are Astro: `index`, `privacy`, `terms`, `support`, all prerendered to static HTML (`build.format: 'file'` keeps the old file names, so `/privacy` and `/privacy.html` behave as before) | `web/src/pages/`, `web/astro.config.mjs` |
| Sections are components: `SkipLink`, `SiteHeader`, `Intro`, `AgentConnect`, `Featured`, `Archive`, `FilterBar`, `SourceNotes`, `SiteFooter`, `VideoDialog`, `Toast`; layouts `BaseLayout`, `LegalLayout` | `web/src/components/`, `web/src/layouts/` |
| Behaviour is still the old scripts, ported: `gallery.js` (from `app.js`), `connect.js`, analytics modules (byte-identical). They drive the components through element ids | `web/src/scripts/`, `web/test/scripts.test.mjs` |
| Styles: `site/style.css` ported to `src/styles/legacy.css` with tokens renamed `--k-*`, loaded in a `legacy` cascade layer below Tailwind utilities | `web/src/styles/` |
| `site/status.html` is **not migrated**: it is another session's uncommitted work in progress. It is still staged and served as a static file | `web/scripts/stage.mjs` |
| `web/scripts/stage.mjs` runs Python `scripts/build_site.py` and copies data and static assets into `web/public/`, deleting `web/public/` first. **Side effect:** every build appends today's snapshot to the tracked file `data/daily-stats.json`; do not commit that from a frontend branch | `web/scripts/stage.mjs`, `scripts/build_daily_stats.py:41` |
| `videos.json` and `daily-stats.json` are generated by backend scripts; the UI only consumes them | `scripts/build_site.py`, `site/app.js:246,256` |
| `/relay/*` (PostHog first-party proxy) and `/assets/<n>.mp4` (redirect to R2) are implemented inside `web/` | `web/src/pages/relay/`, `web/src/pages/assets/` |
| Existing frontend test loads `site/app.js` and `site/connect.js` in a VM | `scripts/test_frontend.mjs` |
| The old page links `/shared/site-header.css` and `/shared/site-header.js`. Both return **404 in production**; the masthead is styled in the stylesheet. The Astro pages do not link them | `curl` on 2026-11-13, `site/style.css:266` |

## 4. Deployment safety: the three things that can hurt production

1. **Same Worker name.** `web/wrangler.jsonc` and `site-worker/wrangler.json` both declare the Worker `kuchi-site`
   on route `kuchi.kalarislabs.com/*`. Deploying `web/` therefore *replaces* the old site Worker. That is the intended
   cutover, but it means it happens on whatever deploys `web/`.
2. **`main` may deploy `web/` automatically.** `.github/workflows/deploy.yml` says Cloudflare Workers Builds deploys
   `kuchi-site` from `web/` on every push to `main`. *Not verified in the Cloudflare dashboard, confirm before merging.*
   Rule: **nothing half-migrated reaches `main`.** Work on a branch, merge a slice only when its gates pass and
   it is visually identical or better.
3. **Route precedence protects the backend, but only if we stay out of its paths.** `kuchi-agent` owns
   `/mcp`, `/mcp/health`, `/agent`, `/agent/*`, `/.well-known/openai-apps-challenge` (`agent-service/wrangler.json`).
   More specific routes win over the `/*` catch-all. So `web/` must never create pages or files under those paths.
   The old page links `agent/SKILL.md`; that link must stay a plain relative link served by the MCP Worker.

**Other deployment rules**
- `web/wrangler.jsonc` has `workers_dev: false` and `preview_urls: false`, so there is no preview environment.
  Preview locally (`npm run dev`, `npm run preview`) or ask the user before enabling previews.
- The two Workers deploy independently (separate roots, separate builds). A frontend change must never require an
  `agent-service/` change. If a slice seems to need one, stop and ask.
- Rollback: `wrangler rollback` on `kuchi-site` alone restores the previous frontend. Keep `site/` and `site-worker/`
  in git for one release after cutover so the old site can also be redeployed from source.
- After any deploy, run the read-only smoke check in section 8. It must pass before the slice is called done.
- Because another session shares this working tree, implementation agents should use `isolation: "worktree"`.
- **Agents never run `npm run deploy` or `wrangler deploy`.** `web/package.json` defines `deploy` as
  `npm run build && wrangler deploy`, which ships straight to production. Deploying is the user's call.

## 5. Stack decisions

| Layer | Choice | Notes |
|---|---|---|
| Framework | Astro 7 (installed) | Static-first HTML, islands for interactivity |
| Interactivity | React islands via `@astrojs/react` | Only where state is needed: connect panel, filter bar, dialog |
| Components | shadcn/ui 4, style `base-nova` (Base UI primitives), installed | Added **only through the shadcn CLI** (`npx shadcn@latest add <name>`), never hand-copied from memory. `button` is installed. Generated code is reviewed against section 6 (the stock button shipped `transition-all`; fixed) |
| Styling | Tailwind 4 + CSS variables | shadcn tokens in `src/styles/global.css` map onto the Kuchi palette (`--k-*`). **Preflight is off** so the ported styles keep their look; shadcn elements get the resets they need through a scoped `:where([data-slot])` rule (verified with `button`: all variants render, hydrate and press correctly). Element selectors in `legacy.css` (`a`, `button`, `h1`-`h3`, `p`) still reach inside shadcn components until that file is retired; utilities override them. The shadcn CLI needs the one-line `@import "tailwindcss"` only for `init`, not for `add` |
| Motion | CSS transitions first; **GSAP 3** for choreographed or scroll-linked animation; native browser scrolling | `src/scripts/motion.ts`: GSAP loads only when `loadGsap()` is called, and ScrollTrigger observes native scrolling. Two GSAP animations exist, both scroll-scrubbed and neither on touch screens: the hero parallax (`Intro.astro`, loaded at once on pointer desktops) and the footer parallax (`SiteFooter.astro`, loaded when the browser is idle). The footer wordmark is a canvas of animated ASCII with ordered dithering that gets bolder with the scroll (`src/scripts/ascii-wordmark.ts`, no GSAP, runs only while on screen). Click and swap motion is CSS plus the Web Animations API (`src/styles/polish.css`, `src/scripts/polish.ts`), added without editing the ported scripts. `tw-animate-css` is installed by shadcn |
| Icons | `lucide-react` (shadcn default), existing brand SVGs kept in `site/logos/` | Copy the logos as assets, do not redraw them |

Rules for adding anything: it must appear in this table, the exact version is resolved at install time and then
pinned by the lockfile, and the API is checked against current docs (Context7 or the library's own docs) before use.
Do not install libraries "to try". `web/package.json` requires Node >= 22.23.4.

## 6. Design rules (Emil Kowalski, from the installed `emil-design-eng` skill)

Installed locally at `.claude/skills/emil-design-eng` and `.claude/skills/review-animations`
(gitignored; each machine installs with
`npx skills add emilkowalski/skills --skill emil-design-eng --skill review-animations --agent claude-code`).
Both passed the skills.sh audits at install (Gen Safe, Socket 0 alerts, Snyk Low Risk).

**Decide per interaction, using frequency:**

| Kuchi interaction | Frequency | Motion decision |
|---|---|---|
| Typing in search, changing a filter or sort | Constant | None. At most an instant fade of the grid |
| Prev / next reference in the dialog by keyboard | Constant, keyboard-initiated | **None. Ever** |
| Card hover | Tens/day | Subtle, only inside `@media (hover: hover) and (pointer: fine)` |
| Grid/table toggle | Occasional | Short crossfade, <= 150 ms |
| Open / close video dialog | Occasional | Standard: ~200 ms, scale from 0.95 + opacity, **centered origin** (modal) |
| Copy-prompt toast | Occasional | Slide + fade, ~200 ms, interruptible (transition, not keyframes) |
| Featured video switch | Occasional | Crossfade, ~200 ms, optional 2 px blur to bridge the swap |
| Connect panel "More" expand | Occasional | ~200 ms, transform/opacity only |

**Non-negotiables** (a violation is a review finding):
- UI motion under 300 ms. Buttons 100-160 ms, tooltips 125-200 ms, dropdowns 150-250 ms.
- Easing: `cubic-bezier(0.23, 1, 0.32, 1)` for enter/exit, `cubic-bezier(0.77, 0, 0.175, 1)` for on-screen movement.
  These exist as Tailwind tokens: `ease-out-strong`, `ease-in-out-strong`, `ease-drawer` (`src/styles/global.css`).
  Never `ease-in` on UI. Never `transition: all`.
- GSAP follows the same rules: same curves and durations, `transform`/`opacity` only, wrapped in `gsap.matchMedia()` so
  reduced-motion visitors get no movement.
- Pressable things get `:active { transform: scale(0.97) }`.
- Never animate from `scale(0)`; start at 0.95 with opacity 0.
- Popovers/dropdowns use `transform-origin: var(--transform-origin)`. Modals stay centered.
- Animate `transform` and `opacity` only. No width/height/margin/top/left.
- Prefer CSS transitions over keyframes for anything that can be re-triggered quickly (interruptible).
- `prefers-reduced-motion`: drop movement, keep opacity/color. Hover effects only for real hover devices.
- If removing an animation does not change how the UI feels, remove it.

Reviews of UI code use the skill's required **Before | After | Why** markdown table, one row per issue.

## 7. Quality bar from GreatFrontEnd (what was and was not available)

greatfrontend.com's homepage is an interview-prep product, and most of its content is paid. What was readable was
the free UI-component cheatsheet and playbook excerpts, so these are the practices taken from it, nothing more:

- Semantic elements. Clickable things are `<button>` or `<a>`, never `<div>`/`<span>` with a handler.
- Keyboard-only use works; focus order makes sense; focus is visible.
- Screen-reader support: ARIA roles only where there is no native element, `aria-label` on icon-only buttons,
  `aria-describedby` for errors, real `alt` text.
- Works without colour (not colour-only meaning, e.g. the old page's triangle marker) and without sound.
- Contrast and target size are checked, not assumed.
- No hard-coded labels buried inside components; labels are props. Prefer CSS logical properties.
- Build components that can appear more than once on a page, with no globals and no reliance on global state.
- Test after every feature, not at the end.
- Performance: watch re-renders and layout thrashing.

The existing site already has a skip link, `aria-live` regions, a native `<dialog>`, and labelled controls.
**Losing any of these is a regression and blocks the slice.**

## 8. Gates (every slice must pass all of them)

1. `npm --prefix web run build` succeeds (this also runs `stage`).
2. `npm run check:scope` (in `web/`) passes: the branch touched no "never edit" path.
3. `npm test` (in `web/`, after a build) passes: script boot tests, drift checks against `site/`, structure and copy
   parity of the built pages, link and route checks.
4. `npm run test:frontend` (repo root) still passes; it guards the old `site/` files. New behavior gets tests under `web/test/**`.
5. Data contract: every field the UI reads exists in the real `videos.json` / `daily-stats.json`. Types come from
   the real file, not from memory. `—` is shown for unavailable counts, as today.
6. Analytics parity: the same event names as `site/analytics-events.mjs`; no cookies, no visitor IP
   (see the `/relay` privacy rules); analytics failure must never break rendering (the existing test enforces this).
7. Links parity: `claude://`, `codex://`, Cursor, and VS Code deep links and the MCP URL
   `https://kuchi.kalarislabs.com/mcp` are byte-identical to `site/connect.js` / `site/index.html`.
8. Accessibility: keyboard-only pass, screen-reader labels, axe with zero serious issues, contrast checked.
9. Visual parity: screenshots at 390 px and 1280 px, before vs after, reviewed by the user.
10. Motion review: `review-animations` on the diff returns no blocking findings.
11. Post-deploy smoke (read-only GETs): `/mcp/health` is 200, `/agent` and `/mcp` respond as before,
    `/` is 200, `/assets/<n>.mp4` still 301s to the media domain, `/relay/config` still returns JSON.

## 9. Slices (strangler migration: the old page keeps working until each part is replaced)

| Slice | Scope | Done when |
|---|---|---|
| **S0 Baseline** (done) | Scope guard, `web/test/`. The inventory lives in the tests instead of a document: ids, links, copy and structure are asserted against the reference | Gates pass |
| **S1 Foundations** (done) | `@astrojs/react`, shadcn init, GSAP, Lenis, tokens from `style.css`, motion tokens (section 6) | No visual change; build green |
| **S2 Pages and components** (done) | Every page and static section as Astro components and layouts; scripts and styles ported into `web/src` | Structure and copy parity with the old pages (`npm test`) |
| **S3 Connect** | `connect.js` becomes a React island; shadcn Button/Collapsible | Gate 7 passes; copy button + toast behave as before |
| **S4 Gallery** | Filter bar (Input/Select), grid and table views, video cards, featured picker; reads `videos.json` | Same results for the same filters and sorts, verified against the old page |
| **S5 Dialog** | Reference dialog with prev/next, deep link via hash | Keyboard prev/next has no animation; focus is trapped and restored |
| **S6 Polish** | Motion pass, `review-animations` audit, reduced-motion, performance budget | No blocking findings |
| **S7 Cutover** | Remove the old `app.js` hooks from the page; confirm deploy path with the user; deploy; smoke check | Section 8 passes in production; rollback command tested |

Each slice is one reviewable change. Do not start slice N+1 until slice N is accepted.

## 10. Rules that stop agents inventing things

1. Every claim about the existing site cites `file:line`. No citation, no claim.
2. Check current documentation (Context7 or the library's docs) before using any Astro, shadcn, Tailwind, or Motion
   API. Version drift is the most common cause of invented props.
3. Add shadcn components only with the CLI (`npx shadcn@latest add <name>`), then read what was generated.
4. Do not invent data fields, event names, routes, environment variables, or Cloudflare bindings.
5. Run the build after every change you make, not once at the end. Report failures as they are.
6. Unsure? Add it to `OPEN_QUESTIONS.md` and ask the orchestrator. Do not guess.
7. Do not widen scope. A tempting fix outside the allowlist becomes an open question.
8. Stay out of the existing uncommitted work of other sessions.

## 11. Open questions (resolve before the slice that needs them)

| # | Question | Needed by |
|---|---|---|
| 1 | Resolved: `/shared/site-header.*` return 404 in production and are not linked by the Astro pages | - |
| 2 | Does a push to `main` really deploy `web/` through Workers Builds? Confirm in the Cloudflare dashboard | Before the first merge |
| 3 | Is a preview environment wanted (`preview_urls`), or is local preview enough? | S1 |
| 4 | Render the gallery on the server (better SEO, no flash) or keep the client fetch for parity first? Recommendation: client fetch for S4, server render as a follow-up | S4 |
| 5 | Resolved for now: shadcn tokens are derived from the current palette. Change them in `src/styles/global.css` when the new design arrives | - |
| 6 | `site/status.html` and the footer's Status link are another session's uncommitted work. Migrate the status page to Astro once it is committed? | After it lands |
| 7 | The first React island on a real page: confirm hydration and bundle cost on the built Worker before relying on it | S3 |
