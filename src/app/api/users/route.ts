import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureDbInitialized, getPool, type UserRow } from '@/lib/db';

export async function GET() {
  try {
    await ensureDbInitialized();
    const currentUser = await getCurrentUser();
    const pool = getPool();
    const result = await pool.query<UserRow>(
      'SELECT id, name, email, avatar_color FROM users ORDER BY name ASC',
    );

    return NextResponse.json({
      currentUser,
      users: result.rows,
    });
  } catch (error) {
    console.error('GET /api/users failed:', error);
    return NextResponse.json(
      { error: 'Failed to load users.' },
      { status: 500 },
    );
  }
}
