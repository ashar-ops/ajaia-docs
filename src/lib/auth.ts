import { cookies } from 'next/headers';
import { ensureDbInitialized, getPool, type UserRow } from './db';

export const AUTH_COOKIE_NAME = 'ajaia_user_id';
export const DEFAULT_USER_ID = 'user_alice';

/**
 * Resolves the active demo user from the `ajaia_user_id` cookie,
 * falling back to `user_alice` if the cookie is missing or invalid.
 */
export async function getCurrentUser(): Promise<UserRow> {
  await ensureDbInitialized();
  const pool = getPool();
  const cookieStore = await cookies();
  const cookieUserId = cookieStore.get(AUTH_COOKIE_NAME)?.value?.trim();

  if (cookieUserId) {
    const result = await pool.query<UserRow>(
      'SELECT id, name, email, avatar_color FROM users WHERE id = $1',
      [cookieUserId],
    );
    if (result.rows[0]) {
      return result.rows[0];
    }
  }

  const fallbackResult = await pool.query<UserRow>(
    'SELECT id, name, email, avatar_color FROM users WHERE id = $1',
    [DEFAULT_USER_ID],
  );
  if (!fallbackResult.rows[0]) {
    throw new Error(`Default user "${DEFAULT_USER_ID}" was not found in database.`);
  }

  return fallbackResult.rows[0];
}
