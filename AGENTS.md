# RetroSpace — development instructions

Work on retrospace-studio for Studio Edition; keep retrospace-v1 unchanged until approved. Preserve color gradients on columns and cards. Preserve existing behavior, user-approved compact UI, eight themes and orbital brand. React/Vite SPA, Fastify/SQLite backend; no Next.js migration. Do not deploy or alter production data merely to test.

## Skills and upstream references
Read relevant upstream rules when working on the corresponding area:
- UI/UX Pro Max: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/main/.claude/skills/ui-ux-pro-max
- Vercel React Best Practices: https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices
- Playwright CLI: https://github.com/microsoft/playwright-cli/tree/main/skills/playwright-cli

Optional installation in a local development checkout (review upstream code and version first; never on production VPS):
```sh
npx skills add nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max -a codex
npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices -a codex
npx skills add microsoft/playwright-cli --skill playwright-cli -a codex
```
These commands are setup instructions, not proof of installation. If a skill is unavailable, apply the project checklist below and disclose that limitation.

## UI and UX
- Preserve approved layout and CSS theme tokens; use matching SVG controls, emoji only as reaction content. Label icon-only controls, maintain visible focus, contrast and keyboard interaction.
- Compact visual controls should retain usable touch targets; aim for 44 CSS px where feasible without sacrificing board density. Check touch and desktop mode at narrow and wide viewport sizes, including foldable widths. Board horizontal scrolling may be intentional; avoid accidental page overflow.
- Avoid hover-only actions. Support reduced motion. Animate transforms/opacity, use stable layout measurements and avoid restarting animations on unchanged websocket snapshots.
- For new pages consult the skill design-system workflow; for targeted fixes use domain-specific guidance. Preserve existing design choices unless change is requested.

## React
- Avoid unnecessary renders and duplicated requests; use stable keys, immutable updates, primitive effect dependencies and cleanup for listeners, sockets and timers.
- Isolate frequent timer updates from expensive board/card rendering where practical. Derive values during render; measure before adding memoization.
- Avoid sequential independent network calls; load heavy optional functionality only when necessary. Use Vite-compatible approaches, not Next.js-specific APIs.
- Keep server-side authorization authoritative; never expose hidden cards or votes.

## Validation
- Run npm ci, npm test and npm run build in a development environment; inspect CI results.
- Where Playwright is available, exercise a disposable local instance with test accounts and database. Use accessible role/label locators and assertions rather than fixed sleeps.
- Regression checks: login/invitations, owner versus facilitator permissions, hidden cards, timer start/pause/resume/stop across two sessions, reaction popup, sorting without jitter, favicon and logo, mobile/touch and desktop layouts, all eight themes.
- Check browser console/network errors, capture screenshots for visual changes, and use isolated browser contexts for multiple participants.
- Never commit test credentials, production session state, or private screenshots.
- Report which tests actually ran and passed, failures, unavailable tools and unverified behavior. Do not claim browser validation based on code review alone.

## Studio design
Use restrained 4–7px corners, semantic theme tokens, thin borders, subtle column/card gradients, compact toolbar and accessible controls. Preserve board functionality; local favorites, density and view preference must not alter shared board state. Presence is scoped to the current authorized board and anonymized when anonymous mode is enabled.
