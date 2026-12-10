# Ajaia Docs

A lightweight collaborative document editor built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Radix-backed shadcn/ui**, **Tiptap**, and **PostgreSQL**.

- **Live Deployment:** https://ajaia-docs-rho-henna.vercel.app/

---

## Demo Accounts (No Signup Required)

Ajaia Docs boots with three pre-seeded demo users and starter documents. Use the **Demo Account Switcher** in the top-right navbar to switch users in 1 click—no login form or password required:

| User ID | Name | Email | What to Test |
| :--- | :--- | :--- | :--- |
| `user_alice` | **Alice Chen** *(default)* | `alice@ajaia.ai` | Owns *Q4 Product Roadmap* & *Weekly Engineering Sync*; Viewer on Bob's *AI Workflow Evaluation Rubric* |
| `user_bob` | **Bob Patel** | `bob@ajaia.ai` | Owns *AI Workflow Evaluation Rubric*; Editor on *Q4 Product Roadmap* |
| `user_maya` | **Maya Lin** | `maya@ajaia.ai` | Viewer (read-only) on *Q4 Product Roadmap*; receives HTTP `403` on unshared documents |

Switching accounts sets the `ajaia_user_id` HTTP-only cookie (`POST /api/auth/switch`) and immediately refreshes the active dashboard or document view—live-transitioning between **Owner**, **Editor**, **Viewer (Read-only)**, and **403 Access Denied**.

---

## Core Features Implemented

- **Rich-Text Document Editor (Tiptap v3)**
  - Formatting toolbar: **Normal**, **H1**, **H2**, **H3**, **Bold**, **Italic**, **Underline**, **Bullet List**, **Numbered List**, **Undo**, and **Redo**.
  - Scoped `.ajaia-editor .ProseMirror` typography in `src/app/globals.css` restoring clear headings, paragraph spacing, and list markers under Tailwind CSS v4.
  - Inline editable document title, `1200ms` debounced autosave + explicit **Save** button, save status indicator (`Saved`, `Unsaved changes`, `Saving…`, `Save failed`), live word/character count, and client-side **Export `.md`** download.
- **File Upload & Import**
  - Supported formats: **`.txt`**, **`.md`**, and **`.docx`** — **Max file size: `5 MB`** (`5 * 1024 * 1024` bytes).
  - Drag-and-drop / file-picker modal with client-side extension, empty-file, and size validation before upload, plus server-side validation (`400` / `413`).
  - `.txt` entity-escaped into paragraphs, `.md` compiled via `marked`, `.docx` converted via `mammoth`, and all imported/updated HTML sanitized via multi-pass `sanitizeHtml()` to strip dangerous tags (`<script>`, `<iframe>`, `<style>`, `<object>`, `<embed>`, `<applet>`, `<form>`), inline `on*` event handlers, and `javascript:` / `vbscript:` / `data:text/html` URLs.
- **Sharing & Server-Side Access Control**
  - Roles: **Owner** (view, edit, share/revoke, delete), **Editor** (view, edit), and **Viewer** (read-only banner, non-editable canvas).
  - Dashboard separates **My Documents** and **Shared with Me** with search filtering, share count badges, and imported filename pills.
  - Every API route enforces authorization server-side via `src/lib/permissions.ts` (`403` for unauthorized reads/edits/share management/deletes).
- **PostgreSQL Persistence & Auto-Seeding**
  - Connection pooling via `pg` cached on `globalThis` with automatic SSL for Neon / non-local hosts.
  - Idempotent cold-start schema creation and starter seeding in `ensureDbInitialized()` (`src/lib/db.ts`)—only seeds starter documents if `documents` is empty so edits and deletes persist.
- **Responsive shadcn/ui (Radix) Interface**
  - Built with Radix-backed `shadcn/ui` primitives (`Dialog`, `DropdownMenu`, `AlertDialog`, `Select`, `Tabs`, `Tooltip`, `Card`, `Badge`, `Input`, `Avatar`, `Alert`, `Skeleton`, `Separator`, `Sonner`) and verified across desktop (`1280x800`) and mobile (`390x844`) viewports.

---

## Local Setup & Run Instructions

### Prerequisites
- **Node.js 20+** (built and tested with Node `v26.13.0`)
- A **PostgreSQL** database URL (local Postgres or [Neon](https://neon.tech))

### Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local and set DATABASE_URL to your PostgreSQL / Neon connection string

# 3. Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The schema and starter data are created automatically on the first request.

### Verification Commands

```bash
npm test              # Runs Vitest unit tests (2 files, 15 tests)
npx tsc --noEmit      # TypeScript type check
npm run lint          # ESLint check
npm run build         # Production Next.js 16 build
```

---

## Scope & Next Steps

- **Working End-to-End:** Document CRUD, Tiptap rich-text formatting & autosave, `.txt`/`.md`/`.docx` import with XSS sanitization, owner/editor/viewer sharing + revocation, server-side `403` enforcement, 1-click demo user switching, `.md` export, and desktop/mobile responsive UI.
- **Intentionally Scoped Out:** Full OAuth/password authentication, WebSocket/CRDT simultaneous live cursors, document version history, and inline comment threads.
- **Next 2–4 Hours:** Add Yjs + Hocuspocus real-time presence/co-editing, document version snapshots & restore, inline comments, full auth (NextAuth/Clerk), and Playwright CI integration tests.

---

## Project Structure

```text
ajaia-docs/
├── .env.example
├── ARCHITECTURE.md
├── AI_WORKFLOW.md
├── SUBMISSION.md
├── WALKTHROUGH_VIDEO_URL.txt
├── screenshots/
│   ├── 01-dashboard-desktop.png
│   ├── 02-editor-desktop.png
│   ├── 03-share-modal.png
│   └── 04-mobile-editor.png
└── src/
    ├── app/
    │   ├── globals.css
    │   ├── layout.tsx
    │   ├── page.tsx
    │   ├── documents/[id]/page.tsx
    │   └── api/
    │       ├── auth/switch/route.ts
    │       ├── users/route.ts
    │       └── documents/
    │           ├── route.ts
    │           ├── import/route.ts
    │           └── [id]/
    │               ├── route.ts
    │               └── shares/
    │                   ├── route.ts
    │                   └── [userId]/route.ts
    ├── components/
    │   ├── Dashboard.tsx
    │   ├── DocumentEditor.tsx
    │   ├── ImportModal.tsx
    │   ├── Navbar.tsx
    │   ├── ShareModal.tsx
    │   ├── ToastProvider.tsx
    │   ├── UserProvider.tsx
    │   └── ui/                         # 16 Radix-backed shadcn/ui primitives
    └── lib/
        ├── auth.ts                     # Cookie-backed getCurrentUser() helper
        ├── client-types.ts             # Client DTOs, formatting, htmlToMarkdown()
        ├── db.ts                       # globalThis pg Pool & ensureDbInitialized()
        ├── file-import.ts              # Pure .txt/.md/.docx parser & sanitizeHtml()
        ├── permissions.ts              # Pure RBAC role resolution & guards
        ├── utils.ts
        └── __tests__/
            ├── file-import.test.ts     # 8 unit tests
            └── permissions.test.ts     # 7 unit tests
```
