import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/auth';
import { ensureDbInitialized, getPool, type UserRow } from '@/lib/db';

export async function POST(request: Request) {
  try {
    await ensureDbInitialized();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 },
      );
    }

    const userId =
      typeof body === 'object' &&
      body !== null &&
      'userId' in body &&
      typeof (body as { userId?: unknown }).userId === 'string'
        ? (body as { userId: string }).userId.trim()
        : '';

    if (!userId) {
      return NextResponse.json(
        { error: 'userId is required.' },
        { status: 400 },
      );
    }

    const pool = getPool();
    const result = await pool.query<UserRow>(
      'SELECT id, name, email, avatar_color FROM users WHERE id = $1',
      [userId],
    );
    const currentUser = result.rows[0];

    if (!currentUser) {
      return NextResponse.json(
        { error: 'User not found.' },
        { status: 404 },
      );
    }

    const response = NextResponse.json({ currentUser });
    response.cookies.set(AUTH_COOKIE_NAME, currentUser.id, {
      path: '/',
      sameSite: 'lax',
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch (error) {
    console.error('POST /api/auth/switch failed:', error);
    return NextResponse.json(
      { error: 'Failed to switch user.' },
      { status: 500 },
    );
  }
}
