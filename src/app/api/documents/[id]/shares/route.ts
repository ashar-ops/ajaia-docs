import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import {
  ensureDbInitialized,
  getDocumentShares,
  getPool,
  type UserRow,
} from '@/lib/db';
import { canManageShares, getAccessRole } from '@/lib/permissions';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureDbInitialized();
    const { id } = await context.params;
    const currentUser = await getCurrentUser();
    const pool = getPool();

    const docResult = await pool.query<{ id: string; owner_id: string }>(
      'SELECT id, owner_id FROM documents WHERE id = $1',
      [id],
    );
    const doc = docResult.rows[0];

    if (!doc) {
      return NextResponse.json(
        { error: 'Document not found.' },
        { status: 404 },
      );
    }

    const accessRole = getAccessRole(doc.owner_id, currentUser.id);
    if (!canManageShares(accessRole)) {
      return NextResponse.json(
        { error: 'Only the document owner can manage shares.' },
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

    const payload = body as {
      userId?: unknown;
      email?: unknown;
      role?: unknown;
    };

    if (payload.role !== 'editor' && payload.role !== 'viewer') {
      return NextResponse.json(
        { error: "role must be 'editor' or 'viewer'." },
        { status: 400 },
      );
    }

    const targetUserId =
      typeof payload.userId === 'string' ? payload.userId.trim() : '';
    const targetEmail =
      typeof payload.email === 'string' ? payload.email.trim() : '';

    if (!targetUserId && !targetEmail) {
      return NextResponse.json(
        { error: 'Either userId or email is required.' },
        { status: 400 },
      );
    }

    const userResult = targetUserId
      ? await pool.query<UserRow>(
          'SELECT id, name, email, avatar_color FROM users WHERE id = $1',
          [targetUserId],
        )
      : await pool.query<UserRow>(
          'SELECT id, name, email, avatar_color FROM users WHERE LOWER(email) = LOWER($1)',
          [targetEmail],
        );

    const targetUser = userResult.rows[0];
    if (!targetUser) {
      return NextResponse.json(
        { error: 'Target user not found.' },
        { status: 404 },
      );
    }

    if (targetUser.id === doc.owner_id || targetUser.id === currentUser.id) {
      return NextResponse.json(
        { error: 'Cannot share a document with its owner.' },
        { status: 400 },
      );
    }

    const shareId = `share_${randomUUID().replace(/-/g, '')}`;
    await pool.query(
      `INSERT INTO document_shares (id, document_id, user_id, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (document_id, user_id)
       DO UPDATE SET role = EXCLUDED.role`,
      [shareId, id, targetUser.id, payload.role],
    );

    const shares = await getDocumentShares(id);
    return NextResponse.json({ shares });
  } catch (error) {
    console.error('POST /api/documents/[id]/shares failed:', error);
    return NextResponse.json(
      { error: 'Failed to update document shares.' },
      { status: 500 },
    );
  }
}
