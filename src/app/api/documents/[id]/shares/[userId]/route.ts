import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureDbInitialized, getDocumentShares, getPool } from '@/lib/db';
import { canManageShares, getAccessRole } from '@/lib/permissions';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; userId: string }> },
) {
  try {
    await ensureDbInitialized();
    const { id, userId } = await context.params;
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
        { error: 'Only the document owner can revoke shares.' },
        { status: 403 },
      );
    }

    const deleteResult = await pool.query<{ id: string }>(
      `DELETE FROM document_shares
       WHERE document_id = $1 AND user_id = $2
       RETURNING id`,
      [id, userId],
    );

    if ((deleteResult.rowCount ?? 0) === 0) {
      return NextResponse.json(
        { error: 'Share record not found.' },
        { status: 404 },
      );
    }

    const shares = await getDocumentShares(id);
    return NextResponse.json({ shares });
  } catch (error) {
    console.error('DELETE /api/documents/[id]/shares/[userId] failed:', error);
    return NextResponse.json(
      { error: 'Failed to revoke share.' },
      { status: 500 },
    );
  }
}
