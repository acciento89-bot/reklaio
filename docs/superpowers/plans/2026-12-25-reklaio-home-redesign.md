# Reklaio Homepage Redesign Implementation Plan

> **For agentic workers:** Implement locally in the isolated branch, test first and finish with independently checked production preview. Steps use checkbox syntax.

**Goal:** Build the approved responsive DE/EN website, including protected workspace, preserving existing app behavior.

**Architecture:** Keep `app/page.tsx` as locale/auth/metadata entry point; introduce shared `components/marketing-home.tsx` for both languages, using existing case data, icons and SEO. Import an isolated `app/marketing-home.css` after existing styles; scope rules to the new public theme and current workspace wrappers.

**Tech Stack:** Next 16, React 19, TypeScript, CSS, node:test HTTP integration.

**Spec:** `docs/superpowers/specs/2026-12-25-reklaio-home-redesign.md`

## Global Constraints

- Use actual `public/reklaio-mark.svg`, no fabricated customer proof or screenshots; clearly label hypothetical example. No changes to backend, mobile, checkout, legal text or external services.
- Anonymous case links remain existing localized registration, logged-in case links use exact slug on existing new-case route; preserve separate login and dashboard. Apple/Google Play are ordinary external links, no third-party badge downloads necessary.
- Preserve consent, language (DE/EN), routes and exact legal-link behavior. No production secrets/DB; port 3108 only.

## Review Focus

- English prefix and German root render correct titles and localized route destinations.
- All four existing case types appear in action-first chooser and detailed checklists. Anonymous visitors directed to registration, not protected route.
- Free vs optional Pro AI, user responsibility and no legal advice remain; actual app links and SEO FAQ unchanged.
- Pricing, authentication, contact, legal/withdrawal forms and existing guide paths all HTTP 200; no external or production POSTs or account modifications.
- Responsive UI, mobile menu and 390 px typography; preserve keyboard focus and no horizontal overflow.

## Task: Public homepage presentation

- [x] Write `tests/marketing-home.test.mjs` as actual HTTP route tests, assert four chooser anchors (`data-case-choice`) and localized hrefs, sample panel, disclaimers, real store URLs, public legal/auth/help/pricing route forms.
- [x] Run against baseline dev server to observe approved new chooser/preview fail (existing legal route regression test passes).
- [x] Implement shared locale-aware `MarketingHome({locale, authenticated})`, directly reusing canonical case type data/icons, preserve original content sections and structured data on DE. Keep route/metadata logic in `app/page.tsx` and EN wrapper.
- [x] Add scoped CSS; mobile disclosure navigation; semantic regions and focus/reduced-motion; validate actual rendered routes and review responsive visual through root's Safari.
- [x] Run full web build/lint, HTTP tests, diff unaffected areas. Commit only scoped files, no push, leave a live localhost production preview and report limits. The full lint baseline retains failures on untouched source; targeted lint on changed files passes.

## Task: Apply full-site coordinated theme

- [x] Extend the HTTP tests to assert the common theme marker on all public pages, localized shared public navigation and real form action routes; protected pages remain gated by authentication. Verify failures on baseline before implementation.
- [x] Add reusable public navigation in `components/marketing-nav.tsx`, integrate with homepage and existing root layout. Use exact public URLs and preserve current page-specific back links. Scope visibility to existing public route wrappers; hide secondary navigation on homepage and authenticated workspace.
- [x] In `app/marketing-home.css`, implement navy base for protected workspace, ivory light typography and panels for all public pages, dark nav/footer, cobalt CTAs, focus styles, accessible contrast, cookie banner and mobile selectors. Preserve all existing form layouts and state hooks. Set document color-scheme dynamically in CSS for public wrappers.
- [x] Verify routes/auth gates and legal forms through actual HTTP; root checks responsive Safari separately. If current Next version's locale rewrite causes redirect loops, preserve language selection via ordinary configured `/en` rewrite after proxy sets locale, tested against actual English routes. No API/business logic changes.

## Verification

- Production build successful; all 9 HTTP regression tests passed.
- 34 authenticated route checks (DE/EN) and a synthetic local login passed. PostgreSQL uses only a separate local UNIX socket, seeded fictional data; external mail, AI and payment keys are absent.
- Rendered public phone audit found no displayed phone or tel links on home, contact, imprint, privacy, terms, withdrawal and help in either language, both production and local preview.
- No production edits or publication. Native Safari visual review is performed separately by the supervising agent.
