# Mainsail AI Guidelines

Mainsail is a Vue 2.7 + TypeScript web interface for Klipper 3D printer firmware, using Vuetify 2, Vuex 3, and Vite.

> **CRITICAL:** Use **Vue Class Components** with decorators (`@Component`, `@Prop`, `@Watch`).
> Do NOT use Vue 3 `<script setup>` or Options API syntax.

## Commands

- `npm run serve` - Dev server (port 8080)
- `npm run build` - Production build
- `npm run lint:fix` - Fix linting
- `npm run format` - Format code
- `npm run test:unit` - Unit tests (Vitest)
- `npm run test:ui` - E2E tests (Cypress)

**On this BioKalico deployment, nginx serves `dist/` directly (no dev server, no hot reload) - after
editing any source file here, run `npm run build` before the change is visible on the printer. No
hard refresh needed: open dashboards poll for a new build every ~60s and self-update (silent reload
when the printer is disconnected, otherwise a plain `confirm()` asking to reload now - Cancel just
defers it to the next disconnect or manual reload; see `src/components/TheServiceWorker.vue`,
registerType `prompt`). A manual reload always picks up the latest build immediately.**

**Before calling any source edit here done, also run `npm run test:unit` (the full suite, not just a
file you expect is related), `npx eslint --max-warnings 0 .` and `npm run format:check`. These are the
checks this repo's own CI runs on every PR (`.github/workflows/ci.yml` and `pr-checks.yml`); note that
`npm run lint` only covers `src`, while CI also lints `tests`. A store action's error handling in
particular can look correct by inspection while silently mismatching the shape or wording of what the
server actually sends; write a test that exercises the real failure case, not just the happy path.**

## Guidelines

| Topic                             | File                                                         |
| --------------------------------- | ------------------------------------------------------------ |
| Project structure & store modules | [agent_docs/ARCHITECTURE.md](agent_docs/ARCHITECTURE.md)     |
| Vue Class Components & TypeScript | [agent_docs/VUE_TYPESCRIPT.md](agent_docs/VUE_TYPESCRIPT.md) |
| Formatting, naming, patterns      | [agent_docs/CODE_STYLE.md](agent_docs/CODE_STYLE.md)         |
| Vuetify, icons, i18n              | [agent_docs/UI_I18N.md](agent_docs/UI_I18N.md)               |
| Code review checklist             | [agent_docs/CODE_REVIEW.md](agent_docs/CODE_REVIEW.md)       |
| Git workflow & PRs                | [agent_docs/CONTRIBUTING.md](agent_docs/CONTRIBUTING.md)     |
