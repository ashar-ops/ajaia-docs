# Architecture Note — Ajaia Docs

## 1. System Overview

Ajaia Docs is a full-stack **Next.js 16 App Router** application deployed on Vercel with **PostgreSQL (Neon)** persistence:

- **Frontend (`src/components/`, `src/app/`):** React 19 Client Components built on Radix-backed **shadcn/ui** primitives (`Dialog`, `DropdownMenu`, `AlertDialog`, `Select`, `Tabs`, `Tooltip`, `Card`, `Badge`, `Input`, `Avatar`, `Alert`, `Skeleton`, `Separator`, `Sonner`) and **Tiptap v3** (`StarterKit` + `Underline`) with `immediatelyRender: false` and `<Suspense>` around `useParams()` for Next.js 16 `cacheComponents: true` compatibility.
- **API Layer (`src/app/api/`):** 7 Next.js Route Handler files exposing 10 REST endpoints (`GET /api/users`, `POST /api/auth/switch`, `GET/POST /api/documents`, `POST /api/documents/import`, `GET/PATCH/DELETE /api/documents/[id]`, `POST /api/documents/[id]/shares`, `DELETE /api/documents/[id]/shares/[userId]`).
- **Database Layer (`src/lib/db.ts`):** Direct `pg.Pool` singleton cached on `globalThis.__ajaiaPgPool` (preventing connection exhaustion across dev HMR and serverless warm starts), with automatic SSL (`rejectUnauthorized: false`) when `DATABASE_URL` targets Neon, sets `sslmode=require`, or uses a non-local hostname.

---

## 2. Data Model

Three PostgreSQL tables managed idempotently at cold start via `ensureDbInitialized()` (memoized via a module-level promise that resets on failure so transient errors can retry):

1. **`users`**
   - `id TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `email TEXT UNIQUE NOT NULL`, `avatar_color TEXT NOT NULL`
   - Seeded with 3 demo accounts (`user_alice`, `user_bob`, `user_maya`) using `ON CONFLICT (id) DO NOTHING`.
2. **`documents`**
   - `id TEXT PRIMARY KEY`, `title TEXT NOT NULL`, `content TEXT NOT NULL DEFAULT ''`, `owner_id TEXT NOT NULL REFERENCES users(id)`, `source_filename TEXT`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - Indexed on `owner_id`. Starter documents are inserted only when `SELECT COUNT(*)::int FROM documents` is `0`, preserving user edits and deletions across restarts.
3. **`document_shares`**
   - `id TEXT PRIMARY KEY`, `document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE`, `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `role TEXT NOT NULL CHECK (role IN ('editor', 'viewer'))`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `UNIQUE(document_id, user_id)`
   - Indexed on `document_id` and `user_id`. Cascading deletes automatically clean up share rows when a document is deleted.

---

## 3. Authorization & Security Boundaries

- **Pure Server-Enforced RBAC (`src/lib/permissions.ts`):**
  - `getAccessRole(docOwnerId, currentUserId, shareRole)` resolves `'owner' | 'editor' | 'viewer' | 'none'`.
  - Capability guards: `canView` (`owner | editor | viewer`), `canEdit` (`owner | editor`), `canManageShares` (`owner`), and `canDelete` (`owner`).
  - Client UI hides restricted actions (e.g., Viewer read-only mode, no Share/Delete buttons for non-owners), **and** every Route Handler independently resolves the current user from the HTTP-only `ajaia_user_id` cookie (`src/lib/auth.ts`) and enforces `403` / `404` / `400` server-side.
- **Multi-Pass HTML Sanitization & File Validation (`src/lib/file-import.ts`):**
  - `parseUploadedFile()` enforces `.txt`, `.md`, and `.docx` extensions (`400`), non-empty payloads (`400`), and the `5 MB` size cap (`413`) before parsing with UTF-8 escaping, `marked` (`async: false`), or `mammoth`.
  - `sanitizeHtml()` runs up to 5 fixed-point passes (neutralizing nested tags like `<scr<script>ipt>`) to strip dangerous elements (`script`, `iframe`, `style`, `object`, `embed`, `applet`, `form`, `link`, `meta`, `base`), inline `on*` / `srcdoc` attributes, and entity-encoded or whitespace-obfuscated `javascript:`, `vbscript:`, and `data:text/html` URLs. It runs on both file imports (`POST /api/documents/import`) and content saves (`POST /api/documents`, `PATCH /api/documents/[id]`).

---

## 4. Key Product & Engineering Tradeoffs

| Decision | Tradeoff & Rationale |
| :--- | :--- |
| **Cookie-backed 1-click seeded account switcher** vs. full OAuth/passwords | Eliminates reviewer friction when testing Owner / Editor / Viewer / `403` flows while still exercising real server-side cookie resolution and database-backed RBAC on every request. |
| **Debounced autosave (`1200ms`) + PostgreSQL** vs. CRDT/WebSocket co-editing | Prioritizes reliable persistence, clean Tiptap formatting, and zero sync corruption within a 4-hour build window. Epoch/abort guards prevent stale saves when switching users or documents. |
| **Direct `pg` driver** vs. Prisma/ORM | Avoids Prisma binary/cold-start packaging issues on Vercel serverless functions and keeps schema init + SQL joins transparent. |
| **Pure framework-free domain modules (`permissions.ts`, `file-import.ts`)** | Separates business rules and XSS sanitization from Next.js `cookies()` / `pg`, enabling fast, zero-DB Vitest unit testing on the highest-risk logic. |
| **File import into editable HTML documents (`.txt`, `.md`, `.docx`, 5 MB max)** vs. blob storage | Fits the core authoring workflow directly without provisioning external S3/R2 buckets or background document workers. |

---

## 5. What I Would Build Next (2–4 Hours)

1. **Real-Time Collaboration:** Presence cursors and conflict-free live editing via Yjs + Hocuspocus.
2. **Document History & Comments:** Periodic version snapshots with one-click restore, plus anchored inline comments.
3. **Production Auth & CI Tests:** Replace the demo cookie switcher with NextAuth/Clerk and add Playwright E2E tests against an ephemeral Postgres instance in CI.
