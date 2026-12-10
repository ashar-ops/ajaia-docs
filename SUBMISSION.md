# Ajaia Docs — Submission Index

- **Live Deployment URL:** https://ajaia-docs-rho-henna.vercel.app/
- **Walkthrough Video URL:** https://youtu.be/5ScF1NfE6AM *(also stored in `WALKTHROUGH_VIDEO_URL.txt`)*

---

## Seeded Demo Accounts (No Signup Required)

Switch users anytime via the **Demo Account Switcher** in the top-right navbar:

| User ID | Name | Email | Default Access in Starter Seed |
| :--- | :--- | :--- | :--- |
| `user_alice` | **Alice Chen** *(default)* | `alice@ajaia.ai` | Owner of *Q4 Product Roadmap* & *Weekly Engineering Sync*; Viewer on *AI Workflow Evaluation Rubric* |
| `user_bob` | **Bob Patel** | `bob@ajaia.ai` | Owner of *AI Workflow Evaluation Rubric*; Editor on *Q4 Product Roadmap* |
| `user_maya` | **Maya Lin** | `maya@ajaia.ai` | Viewer on *Q4 Product Roadmap*; no access (`403`) to unshared docs |

---

## Included Deliverables

- `source-code/` — Full Next.js 16 + TypeScript + PostgreSQL source repository
- `README.md` — Project overview, demo accounts, features, local setup, and project structure
- `ARCHITECTURE.md` — System architecture, PostgreSQL schema, RBAC/XSS security boundaries, and engineering tradeoffs
- `AI_WORKFLOW.md` — Tools used, speedups, caught issues/refinements, and verification process
- `SUBMISSION.md` — This submission summary and deliverable index
- `WALKTHROUGH_VIDEO_URL.txt` — Walkthrough video link placeholder
- `screenshots/`
  - `01-dashboard-desktop.png` — Desktop dashboard (`My Documents` & `Shared with Me`)
  - `02-editor-desktop.png` — Desktop Tiptap rich-text editor & toolbar
  - `03-share-modal.png` — Owner Share dialog with role management
  - `04-mobile-editor.png` — Responsive mobile (`390x844`) editor layout

---

## End-to-End Summary

- **Working End-to-End:**
  - PostgreSQL (Neon) persistence with idempotent cold-start schema creation and starter seeding.
  - Rich-text editing in Tiptap (Normal, H1–H3, Bold, Italic, Underline, Bullet/Numbered Lists, Undo/Redo, inline title rename, `1200ms` debounced autosave + explicit Save, word/character count, `.md` export).
  - Document import (`.txt`, `.md`, `.docx`, 5 MB max) with client + server validation and multi-pass HTML XSS sanitization.
  - Owner/Editor/Viewer sharing, revocation, live permission updates on account switch, and server-side `403` enforcement.
  - Responsive Radix-backed `shadcn/ui` interface verified on desktop (`1280x800`) and mobile (`390x844`), backed by 15 passing Vitest unit tests.
- **Intentional Scope Cuts:** Password/OAuth signup flow (replaced with 1-click demo switcher for frictionless review), simultaneous CRDT/WebSocket live cursors, version history, and inline comments.
- **Next 2–4 Hours:** Yjs + Hocuspocus real-time co-editing & presence, document version snapshots/restore, inline comments, full NextAuth/Clerk auth, and Playwright CI integration tests.
