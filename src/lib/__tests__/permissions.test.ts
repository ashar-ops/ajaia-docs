import { describe, expect, it } from 'vitest';
import {
  canDelete,
  canEdit,
  canManageShares,
  canView,
  getAccessRole,
  type AccessRole,
} from '@/lib/permissions';

describe('permissions', () => {
  describe('getAccessRole', () => {
    it('returns owner when currentUserId matches docOwnerId', () => {
      expect(getAccessRole('user_alice', 'user_alice')).toBe('owner');
      expect(getAccessRole('user_alice', 'user_alice', null)).toBe('owner');
      expect(getAccessRole('user_alice', 'user_alice', 'viewer')).toBe('owner');
    });

    it('returns editor or viewer when user has a valid shareRole', () => {
      expect(getAccessRole('user_alice', 'user_bob', 'editor')).toBe('editor');
      expect(getAccessRole('user_alice', 'user_maya', 'viewer')).toBe('viewer');
    });

    it('returns none when user has no share or empty userId', () => {
      expect(getAccessRole('user_alice', 'user_bob')).toBe('none');
      expect(getAccessRole('user_alice', 'user_bob', null)).toBe('none');
      expect(getAccessRole('user_alice', '')).toBe('none');
      expect(getAccessRole('', '')).toBe('none');
    });
  });

  describe('role capability guards', () => {
    const cases: Array<{
      role: AccessRole;
      view: boolean;
      edit: boolean;
      manageShares: boolean;
      del: boolean;
    }> = [
      { role: 'owner', view: true, edit: true, manageShares: true, del: true },
      { role: 'editor', view: true, edit: true, manageShares: false, del: false },
      { role: 'viewer', view: true, edit: false, manageShares: false, del: false },
      { role: 'none', view: false, edit: false, manageShares: false, del: false },
    ];

    it.each(cases)(
      'enforces capabilities for role "$role"',
      ({ role, view, edit, manageShares, del }) => {
        expect(canView(role)).toBe(view);
        expect(canEdit(role)).toBe(edit);
        expect(canManageShares(role)).toBe(manageShares);
        expect(canDelete(role)).toBe(del);
      },
    );
  });
});
