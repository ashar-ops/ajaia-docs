import { Pool } from 'pg';
import type { AccessRole, ShareRole } from './permissions';

export interface UserRow {
  id: string;
  name: string;
  email: string;
  avatar_color: string;
}

export interface DocumentRow {
  id: string;
  title: string;
  content: string;
  owner_id: string;
  source_filename: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface DocumentShareWithUser {
  id: string;
  document_id: string;
  user_id: string;
  role: ShareRole;
  created_at: Date | string;
  user_name: string;
  user_email: string;
  avatar_color: string;
}

export interface DocumentListItem {
  id: string;
  title: string;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  access_role: AccessRole;
  share_count: number;
  source_filename: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

declare global {
  var __ajaiaPgPool: Pool | undefined;
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function shouldUseSsl(connectionString: string): boolean {
  if (
    connectionString.includes('neon.tech') ||
    connectionString.includes('sslmode=require')
  ) {
    return true;
  }

  try {
    const parsed = new URL(connectionString);
    return !LOCAL_HOSTNAMES.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function getPool(): Pool {
  if (globalThis.__ajaiaPgPool) {
    return globalThis.__ajaiaPgPool;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is not set.');
  }

  const pool = new Pool({
    connectionString,
    ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : undefined,
  });

  globalThis.__ajaiaPgPool = pool;
  return pool;
}

let initPromise: Promise<void> | null = null;

const DEMO_USERS: ReadonlyArray<UserRow> = [
  {
    id: 'user_alice',
    name: 'Alice Chen',
    email: 'alice@ajaia.ai',
    avatar_color: '#2563eb',
  },
  {
    id: 'user_bob',
    name: 'Bob Patel',
    email: 'bob@ajaia.ai',
    avatar_color: '#059669',
  },
  {
    id: 'user_maya',
    name: 'Maya Lin',
    email: 'maya@ajaia.ai',
    avatar_color: '#7c3aed',
  },
];

const STARTER_DOCUMENTS = [
  {
    id: 'doc_q4_roadmap',
    title: 'Q4 Product Roadmap',
    owner_id: 'user_alice',
    source_filename: null,
    content: [
      '<h1>Q4 Product Roadmap</h1>',
      '<p>Our primary focus for Q4 is delivering a fast, reliable collaborative editing experience with <strong>role-based sharing</strong> and <em>seamless document import</em>.</p>',
      '<h2>Key Milestones</h2>',
      '<ul>',
      '<li><strong>October:</strong> Launch rich-text Tiptap editor with autosave and clean typography.</li>',
      '<li><strong>November:</strong> Ship <em>.docx</em>, <em>.md</em>, and <em>.txt</em> import with strict HTML sanitization.</li>',
      '<li><strong>December:</strong> Roll out owner, editor, and viewer permission controls across teams.</li>',
      '</ul>',
    ].join('\n'),
  },
  {
    id: 'doc_eng_sync',
    title: 'Weekly Engineering Sync',
    owner_id: 'user_alice',
    source_filename: null,
    content: [
      '<h1>Weekly Engineering Sync</h1>',
      '<p>Action items and architecture notes from this week&rsquo;s platform engineering review.</p>',
      '<h2>Agenda &amp; Next Steps</h2>',
      '<ol>',
      '<li>Finalize PostgreSQL connection pooling strategy for serverless cold starts.</li>',
      '<li>Review Vitest coverage for file parsing and permission boundary checks.</li>',
      '<li>Benchmark end-to-end API latency on document save and share mutations.</li>',
      '</ol>',
    ].join('\n'),
  },
  {
    id: 'doc_ai_rubric',
    title: 'AI Workflow Evaluation Rubric',
    owner_id: 'user_bob',
    source_filename: null,
    content: [
      '<h1>AI Workflow Evaluation Rubric</h1>',
      '<p>Standardized scoring criteria for evaluating multi-step agentic document workflows.</p>',
      '<h2>Evaluation Dimensions</h2>',
      '<ul>',
      '<li><strong>Accuracy:</strong> Outputs match ground-truth specs without hallucinated claims.</li>',
      '<li><strong>Safety:</strong> User-supplied content is sanitized before persistence or rendering.</li>',
      '<li><strong>Latency:</strong> P95 workflow completion remains within SLA targets.</li>',
      '</ul>',
    ].join('\n'),
  },
] as const;

const STARTER_SHARES = [
  {
    id: 'share_roadmap_bob',
    document_id: 'doc_q4_roadmap',
    user_id: 'user_bob',
    role: 'editor',
  },
  {
    id: 'share_roadmap_maya',
    document_id: 'doc_q4_roadmap',
    user_id: 'user_maya',
    role: 'viewer',
  },
  {
    id: 'share_rubric_alice',
    document_id: 'doc_ai_rubric',
    user_id: 'user_alice',
    role: 'viewer',
  },
] as const;

async function initializeDatabase(): Promise<void> {
  const pool = getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      avatar_color TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      owner_id TEXT NOT NULL REFERENCES users(id),
      source_filename TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS document_shares (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(document_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_documents_owner_id ON documents(owner_id);
    CREATE INDEX IF NOT EXISTS idx_document_shares_document_id ON document_shares(document_id);
    CREATE INDEX IF NOT EXISTS idx_document_shares_user_id ON document_shares(user_id);
  `);

  for (const user of DEMO_USERS) {
    await pool.query(
      `INSERT INTO users (id, name, email, avatar_color)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [user.id, user.name, user.email, user.avatar_color],
    );
  }

  const countResult = await pool.query<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM documents',
  );
  const existingCount = countResult.rows[0]?.count ?? 0;

  if (existingCount === 0) {
    for (let index = 0; index < STARTER_DOCUMENTS.length; index++) {
      const doc = STARTER_DOCUMENTS[index];
      // Stagger updated_at slightly so default sort order is deterministic
      await pool.query(
        `INSERT INTO documents (id, title, content, owner_id, source_filename, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW() - ($6::int * INTERVAL '1 hour'), NOW() - ($6::int * INTERVAL '1 hour'))
         ON CONFLICT (id) DO NOTHING`,
        [doc.id, doc.title, doc.content, doc.owner_id, doc.source_filename, index],
      );
    }

    for (const share of STARTER_SHARES) {
      await pool.query(
        `INSERT INTO document_shares (id, document_id, user_id, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (document_id, user_id) DO NOTHING`,
        [share.id, share.document_id, share.user_id, share.role],
      );
    }
  }
}

/**
 * Ensures the PostgreSQL schema and initial demo seed exist.
 * Memoized once per process cold start; resets on failure so transient errors can retry.
 */
export function ensureDbInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = initializeDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

/**
 * Fetches all share records for a document, joined with collaborator user details.
 */
export async function getDocumentShares(
  documentId: string,
): Promise<DocumentShareWithUser[]> {
  const pool = getPool();
  const result = await pool.query<DocumentShareWithUser>(
    `SELECT
       ds.id,
       ds.document_id,
       ds.user_id,
       ds.role,
       ds.created_at,
       u.name AS user_name,
       u.email AS user_email,
       u.avatar_color
     FROM document_shares ds
     INNER JOIN users u ON u.id = ds.user_id
     WHERE ds.document_id = $1
     ORDER BY u.name ASC`,
    [documentId],
  );
  return result.rows;
}
