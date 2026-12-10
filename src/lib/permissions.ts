export type ShareRole = 'editor' | 'viewer';
export type AccessRole = 'owner' | ShareRole | 'none';

/**
 * Resolves the effective access role for a user on a document.
 */
export function getAccessRole(
  docOwnerId: string,
  currentUserId: string,
  shareRole?: ShareRole | null,
): AccessRole {
  if (!currentUserId) {
    return 'none';
  }
  if (docOwnerId === currentUserId) {
    return 'owner';
  }
  if (shareRole === 'editor' || shareRole === 'viewer') {
    return shareRole;
  }
  return 'none';
}

export function canView(role: AccessRole): boolean {
  return role === 'owner' || role === 'editor' || role === 'viewer';
}

export function canEdit(role: AccessRole): boolean {
  return role === 'owner' || role === 'editor';
}

export function canManageShares(role: AccessRole): boolean {
  return role === 'owner';
}

export function canDelete(role: AccessRole): boolean {
  return role === 'owner';
}
