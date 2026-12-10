import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import {
  ensureDbInitialized,
  getPool,
  type DocumentListItem,
  type DocumentRow,
} from '@/lib/db';
import { sanitizeHtml } from '@/lib/file-import';

export async function GET() {
  try {
    await ensureDbInitialized();
    const currentUser = await getCurrentUser();
    const pool = getPool();

    const ownedResult = await pool.query<DocumentListItem>(
      `SELECT
         d.id,
         d.title,
         d.owner_id,
         u.name AS owner_name,
         u.email AS owner_email,
         'owner'::text AS access_role,
         COALESCE(sc.share_count, 0)::int AS share_count,
         d.source_filename,
         d.created_at,
         d.updated_at
       FROM documents d
       INNER JOIN users u ON u.id = d.owner_id
       LEFT JOIN (
         SELECT document_id, COUNT(*)::int AS share_count
         FROM document_shares
         GROUP BY document_id
       ) sc ON sc.document_id = d.id
       WHERE d.owner_id = $1
       ORDER BY d.updated_at DESC`,
      [currentUser.id],
    );

    const sharedResult = await pool.query<DocumentListItem>(
      `SELECT
         d.id,
         d.title,
         d.owner_id,
         u.name AS owner_name,
         u.email AS owner_email,
         ds.role AS access_role,
         COALESCE(sc.share_count, 0)::int AS share_count,
         d.source_filename,
         d.created_at,
         d.updated_at
       FROM document_shares ds
       INNER JOIN documents d ON d.id = ds.document_id
       INNER JOIN users u ON u.id = d.owner_id
       LEFT JOIN (
         SELECT document_id, COUNT(*)::int AS share_count
         FROM document_shares
         GROUP BY document_id
       ) sc ON sc.document_id = d.id
       WHERE ds.user_id = $1
       ORDER BY d.updated_at DESC`,
      [currentUser.id],
    );

    return NextResponse.json({
      owned: ownedResult.rows,
      shared: sharedResult.rows,
    });
  } catch (error) {
    console.error('GET /api/documents failed:', error);
    return NextResponse.json(
      { error: 'Failed to list documents.' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureDbInitialized();
    const currentUser = await getCurrentUser();

    let rawBody: Record<string, unknown> = {};
    const text = await request.text();
    if (text.trim().length > 0) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        return NextResponse.json(
          { error: 'Invalid JSON request body.' },
          { status: 400 },
        );
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return NextResponse.json(
          { error: 'Request body must be a JSON object.' },
          { status: 400 },
        );
      }
      rawBody = parsed as Record<string, unknown>;
    }

    if (rawBody.title !== undefined && typeof rawBody.title !== 'string') {
      return NextResponse.json(
        { error: 'title must be a string.' },
        { status: 400 },
      );
    }

    if (rawBody.content !== undefined && typeof rawBody.content !== 'string') {
      return NextResponse.json(
        { error: 'content must be a string.' },
        { status: 400 },
      );
    }

    const trimmedTitle =
      typeof rawBody.title === 'string' ? rawBody.title.trim() : '';
    const title = trimmedTitle.length > 0 ? trimmedTitle : 'Untitled Document';
    const content =
      typeof rawBody.content === 'string' ? sanitizeHtml(rawBody.content) : '';
    const id = `doc_${randomUUID().replace(/-/g, '')}`;

    const pool = getPool();
    const result = await pool.query<DocumentRow>(
      `INSERT INTO documents (id, title, content, owner_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, title, content, owner_id, source_filename, created_at, updated_at`,
      [id, title, content, currentUser.id],
    );

    return NextResponse.json({ document: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error('POST /api/documents failed:', error);
    return NextResponse.json(
      { error: 'Failed to create document.' },
      { status: 500 },
    );
  }
}
