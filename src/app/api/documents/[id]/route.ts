import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import {
  ensureDbInitialized,
  getDocumentShares,
  getPool,
  type DocumentRow,
  type UserRow,
} from '@/lib/db';
import { sanitizeHtml } from '@/lib/file-import';
import {
  canDelete,
  canEdit,
  canView,
  getAccessRole,
  type AccessRole,
  type ShareRole,
} from '@/lib/permissions';

interface LoadedDocumentRow extends DocumentRow {
  owner_name: string;
  owner_email: string;
  owner_avatar_color: string;
  share_role: ShareRole | null;
}

interface DocumentContext {
  document: DocumentRow;
  owner: UserRow;
  accessRole: AccessRole;
}

async function loadDocumentContext(
  documentId: string,
  currentUserId: string,
): Promise<DocumentContext | null> {
  const pool = getPool();
  const result = await pool.query<LoadedDocumentRow>(
    `SELECT
       d.id,
       d.title,
       d.content,
       d.owner_id,
       d.source_filename,
       d.created_at,
       d.updated_at,
       u.name AS owner_name,
       u.email AS owner_email,
       u.avatar_color AS owner_avatar_color,
       ds.role AS share_role
     FROM documents d
     INNER JOIN users u ON u.id = d.owner_id
     LEFT JOIN document_shares ds
       ON ds.document_id = d.id AND ds.user_id = $2
     WHERE d.id = $1`,
    [documentId, currentUserId],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    document: {
      id: row.id,
      title: row.title,
      content: row.content,
      owner_id: row.owner_id,
      source_filename: row.source_filename,
      created_at: row.created_at,
      updated_at: row.updated_at,
    },
    owner: {
      id: row.owner_id,
      name: row.owner_name,
      email: row.owner_email,
      avatar_color: row.owner_avatar_color,
    },
    accessRole: getAccessRole(row.owner_id, currentUserId, row.share_role),
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureDbInitialized();
    const { id } = await context.params;
    const currentUser = await getCurrentUser();
    const docContext = await loadDocumentContext(id, currentUser.id);

    if (!docContext) {
      return NextResponse.json(
        { error: 'Document not found.' },
        { status: 404 },
      );
    }

    if (!canView(docContext.accessRole)) {
      return NextResponse.json(
        { error: 'You do not have permission to view this document.' },
        { status: 403 },
      );
    }

    const shares = await getDocumentShares(id);

    return NextResponse.json({
      document: docContext.document,
      owner: docContext.owner,
      accessRole: docContext.accessRole,
      shares,
    });
  } catch (error) {
    console.error('GET /api/documents/[id] failed:', error);
    return NextResponse.json(
      { error: 'Failed to load document.' },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureDbInitialized();
    const { id } = await context.params;
    const currentUser = await getCurrentUser();
    const docContext = await loadDocumentContext(id, currentUser.id);

    if (!docContext) {
      return NextResponse.json(
        { error: 'Document not found.' },
        { status: 404 },
      );
    }

    if (!canEdit(docContext.accessRole)) {
      return NextResponse.json(
        { error: 'You do not have permission to edit this document.' },
        { status: 403 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 },
      );
    }

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Request body must be a JSON object.' },
        { status: 400 },
      );
    }

    const payload = body as { title?: unknown; content?: unknown };
    const hasTitle = payload.title !== undefined;
    const hasContent = payload.content !== undefined;

    if (!hasTitle && !hasContent) {
      return NextResponse.json(
        { error: 'At least one of title or content must be provided.' },
        { status: 400 },
      );
    }

    let nextTitle = docContext.document.title;
    if (hasTitle) {
      if (typeof payload.title !== 'string' || payload.title.trim().length === 0) {
        return NextResponse.json(
          { error: 'title must be a non-empty string.' },
          { status: 400 },
        );
      }
      nextTitle = payload.title.trim();
    }

    let nextContent = docContext.document.content;
    if (hasContent) {
      if (typeof payload.content !== 'string') {
        return NextResponse.json(
          { error: 'content must be a string.' },
          { status: 400 },
        );
      }
      nextContent = sanitizeHtml(payload.content);
    }

    const pool = getPool();
    const result = await pool.query<DocumentRow>(
      `UPDATE documents
       SET title = $2,
           content = $3,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, title, content, owner_id, source_filename, created_at, updated_at`,
      [id, nextTitle, nextContent, ],
    );

    return NextResponse.json({ document: result.rows[0] });
  } catch (error) {
    console.error('PATCH /api/documents/[id] failed:', error);
    return NextResponse.json(
      { error: 'Failed to update document.' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureDbInitialized();
    const { id } = await context.params;
    const currentUser = await getCurrentUser();
    const docContext = await loadDocumentContext(id, currentUser.id);

    if (!docContext) {
      return NextResponse.json(
        { error: 'Document not found.' },
        { status: 404 },
      );
    }

    if (!canDelete(docContext.accessRole)) {
      return NextResponse.json(
        { error: 'Only the document owner can delete this document.' },
        { status: 403 },
      );
    }

    const pool = getPool();
    await pool.query('DELETE FROM documents WHERE id = $1', [id]);

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error('DELETE /api/documents/[id] failed:', error);
    return NextResponse.json(
      { error: 'Failed to delete document.' },
      { status: 500 },
    );
  }
}
