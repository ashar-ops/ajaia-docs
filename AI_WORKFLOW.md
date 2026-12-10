# AI Workflow — How Ajaia Docs Was Built

## Tools Used

- **Gemini:** Used upfront for scope decomposition, risk identification (Vercel ephemeral disk vs. Neon PostgreSQL, Next.js 16 async route `params` and `cacheComponents: true` rules), phased prompt design, and verification checklists.
- **Antigravity (IDE Coding Agent + Browser Subagent):** Used for structured 4-phase execution—Phase 1 (database, pure logic, API routes, Vitest tests), Phase 2 (Tiptap editor & dashboard UI), Phase 3 (Radix-backed `shadcn/ui` upgrade & mobile/tablet responsiveness), Phase 4 (docs & screenshots)—plus automated browser verification at desktop and mobile viewports.

---

## Where AI Materially Sped Up Work

- **Backend, Schema & Unit Tests (~25 min):** Scaffolded `src/lib/db.ts` (idempotent initialization + demo seed), `src/lib/auth.ts`, `src/lib/permissions.ts`, `src/lib/file-import.ts`, all 7 REST API route files (10 endpoints), and 15 Vitest unit tests cleanly on the first pass.
- **UI Primitive Refactoring:** Migrated custom modal/dropdown/toast markup to Radix-backed `shadcn/ui` components (`Dialog`, `DropdownMenu`, `AlertDialog`, `Select`, `Tabs`, `Tooltip`, `Sonner`, `Card`, `Badge`, `Avatar`, `Alert`, `Skeleton`, `Separator`, `Input`, `Button`, `Label`) while preserving Tiptap editor state, autosave epoch guards, and permissions logic.
- **Automated E2E & Responsive Verification:** Executed all 7 reviewer walkthrough checks (seed persistence, rich-text formatting + hard reload, invalid + `.md` import, Editor sharing, Viewer read-only enforcement, `403` isolation, and share revocation/deletion) plus `1280x800` desktop and `390x844` mobile overflow checks in headless Chromium.

---

## What AI-Generated Output I Changed, Rejected, or Caught

1. **Scope Control (Rejected One-Shot Generation):** Rejected generating the entire app in one prompt; enforced strict 3-phase implementation (backend/tests → editor UI → shadcn/ui & responsiveness) so database, API, and UI bugs stayed isolated.
2. **Vitest 5 Peer Dependency Conflict:** Caught `npm test` failing at startup because `vitest@5.1.2` required `vite` (`optional: false`) and `@types/node` `^22.0.0 || >=24.0.0` while Next.js scaffolded `@types/node@^20`. Installed `vite` and upgraded `@types/node` cleanly, then re-verified `npm test` and `next build`.
3. **Next.js 16 `cacheComponents: true` Constraint:** Caught `next build` failing on `/documents/[id]` because `useParams()` inside `DocumentEditor` ran outside a `<Suspense>` boundary. Wrapped `<DocumentEditor />` in `<Suspense>` in `src/app/documents/[id]/page.tsx` so Partial Prerendering and production builds pass cleanly.
4. **React 19 ESLint `react-hooks/set-state-in-effect`:** Caught ESLint flagging synchronous `setLoading(true)` inside effect-invoked callbacks in `Dashboard.tsx` and `DocumentEditor.tsx`; refactored fetches into inner async functions with `AbortController` and `reloadToken` retries so `npm run lint` passes with zero errors/warnings.
5. **Tailwind v4 Preflight vs. Tiptap:** Explicitly required and verified scoped `.ajaia-editor .ProseMirror` CSS rules in `src/app/globals.css` because Tailwind v4's preflight strips default `h1`/`h2`/`h3`, `ul`/`ol`, and `p` styles.
6. **`next-themes` Coupling & Mobile Crowding:** Replaced Phase 2 custom modals/dropdowns with `shadcn/ui` primitives for keyboard/focus accessibility, stripped unused `next-themes` from `src/components/ui/sonner.tsx` in favor of `theme="light"`, and adjusted the editor top bar + horizontally scrollable toolbar so `390px` mobile screens have zero horizontal overflow.

---

## How I Verified Correctness, UX, and Reliability

- **Static & Unit Gates (run after every phase):**
  - `npx tsc --noEmit` — `0` TypeScript errors
  - `npm run lint` — `0` ESLint errors or warnings
  - `npm test` — `2` test files, `15` passing Vitest tests (`permissions.test.ts` + `file-import.test.ts` covering role boundaries, `.txt`/`.md` parsing, XSS sanitization, invalid extensions, empty files, and `>5 MB` rejection)
  - `npm run build` — clean Next.js 16 Turbopack production build
- **Automated Browser Walkthrough (`http://localhost:3000`):** Verified all 7 user flows end-to-end plus desktop (`1280x800`) and mobile (`390x844`) responsive checks with zero console errors and zero unexpected 4xx/5xx responses.
- **Production Smoke Test:** Verified the live Vercel + Neon deployment (`https://ajaia-docs-rho-henna.vercel.app/`) in a fresh incognito session.
