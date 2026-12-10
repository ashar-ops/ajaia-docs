'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  getInitials,
  type DocumentDetailResponse,
  type DocumentShare,
  type User,
} from '@/lib/client-types';
import type { ShareRole } from '@/lib/permissions';
import { useToast } from './ToastProvider';
import { useUser } from './UserProvider';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  documentTitle: string;
  owner?: User | null;
  initialShares?: DocumentShare[];
  onSharesChanged?: (shares: DocumentShare[]) => void;
}

export function ShareModal({
  isOpen,
  onClose,
  documentId,
  documentTitle,
  owner: propOwner,
  initialShares,
  onSharesChanged,
}: ShareModalProps) {
  const { users, currentUser } = useUser();
  const { showToast } = useToast();

  const [owner, setOwner] = useState<User | null>(propOwner ?? null);
  const [shares, setShares] = useState<DocumentShare[]>(initialShares ?? []);
  const [loading, setLoading] = useState(false);

  const [inputMode, setInputMode] = useState<'select' | 'email'>('select');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [role, setRole] = useState<ShareRole>('editor');

  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineSuccess, setInlineSuccess] = useState<string | null>(null);

  const shareableUsers = useMemo(() => {
    const ownerId = owner?.id ?? currentUser?.id;
    return users.filter((u) => u.id !== ownerId);
  }, [currentUser?.id, owner?.id, users]);

  const handleClose = useCallback(() => {
    if (submitting || busyUserId) return;
    setInlineError(null);
    setInlineSuccess(null);
    onClose();
  }, [busyUserId, onClose, submitting]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    async function syncShareState() {
      setInlineError(null);
      setInlineSuccess(null);

      if (propOwner && initialShares) {
        setOwner(propOwner);
        setShares(initialShares);
        return;
      }

      setLoading(true);
      try {
        const res = await fetch(`/api/documents/${documentId}`, {
          cache: 'no-store',
        });
        const data = (await res.json()) as Partial<DocumentDetailResponse> & {
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.owner || !data.shares) {
          setInlineError(data.error ?? 'Failed to load sharing details.');
          return;
        }
        setOwner(data.owner);
        setShares(data.shares);
      } catch {
        if (!cancelled) {
          setInlineError('Network error while loading sharing settings.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void syncShareState();
    return () => {
      cancelled = true;
    };
  }, [documentId, initialShares, isOpen, propOwner]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        handleClose();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [handleClose, isOpen]);

  const effectiveSelectedUserId = useMemo(() => {
    if (
      selectedUserId &&
      shareableUsers.some((u) => u.id === selectedUserId)
    ) {
      return selectedUserId;
    }
    return shareableUsers[0]?.id ?? '';
  }, [selectedUserId, shareableUsers]);

  const isUpdatingExisting = useMemo(() => {
    if (inputMode === 'select') {
      return shares.some((s) => s.user_id === effectiveSelectedUserId);
    }
    const normalized = emailInput.trim().toLowerCase();
    return normalized
      ? shares.some((s) => s.user_email.toLowerCase() === normalized)
      : false;
  }, [effectiveSelectedUserId, emailInput, inputMode, shares]);

  if (!isOpen) return null;

  async function handleGrantOrUpdate(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;

    const payload: { userId?: string; email?: string; role: ShareRole } = {
      role,
    };

    if (inputMode === 'select') {
      if (!effectiveSelectedUserId) {
        setInlineError('Please select a user.');
        return;
      }
      payload.userId = effectiveSelectedUserId;
    } else {
      const trimmedEmail = emailInput.trim();
      if (!trimmedEmail) {
        setInlineError('Please enter an email address.');
        return;
      }
      payload.email = trimmedEmail;
    }

    setSubmitting(true);
    setInlineError(null);
    setInlineSuccess(null);

    try {
      const res = await fetch(`/api/documents/${documentId}/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        shares?: DocumentShare[];
        error?: string;
      };

      if (!res.ok || !data.shares) {
        setInlineError(data.error ?? 'Failed to update access.');
        return;
      }

      setShares(data.shares);
      onSharesChanged?.(data.shares);
      if (inputMode === 'email') {
        setEmailInput('');
      }
      const actionMsg = isUpdatingExisting
        ? 'Collaborator role updated.'
        : 'Collaborator access granted.';
      setInlineSuccess(actionMsg);
      showToast(actionMsg, 'success');
    } catch {
      setInlineError('Network error while updating shares.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(userId: string, nextRole: ShareRole) {
    setBusyUserId(userId);
    setInlineError(null);
    setInlineSuccess(null);

    try {
      const res = await fetch(`/api/documents/${documentId}/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role: nextRole }),
      });
      const data = (await res.json()) as {
        shares?: DocumentShare[];
        error?: string;
      };

      if (!res.ok || !data.shares) {
        setInlineError(data.error ?? 'Failed to update collaborator role.');
        return;
      }

      setShares(data.shares);
      onSharesChanged?.(data.shares);
      setInlineSuccess('Role updated.');
      showToast('Collaborator role updated', 'success');
    } catch {
      setInlineError('Network error while updating role.');
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRevoke(userId: string, userName: string) {
    setBusyUserId(userId);
    setInlineError(null);
    setInlineSuccess(null);

    try {
      const res = await fetch(`/api/documents/${documentId}/shares/${userId}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as {
        shares?: DocumentShare[];
        error?: string;
      };

      if (!res.ok || !data.shares) {
        setInlineError(data.error ?? 'Failed to revoke access.');
        return;
      }

      setShares(data.shares);
      onSharesChanged?.(data.shares);
      setInlineSuccess(`Revoked access for ${userName}.`);
      showToast(`Revoked access for ${userName}`, 'info');
    } catch {
      setInlineError('Network error while revoking access.');
    } finally {
      setBusyUserId(null);
    }
  }

  const displayOwner = owner ?? currentUser;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/15"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="min-w-0">
            <h2
              id="share-modal-title"
              className="truncate text-base font-semibold text-slate-900"
            >
              Share &ldquo;{documentTitle}&rdquo;
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Manage who can view or edit this document
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close share modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {loading ? (
            <div className="space-y-3">
              <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : (
            <>
              {displayOwner && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: displayOwner.avatar_color }}
                    >
                      {getInitials(displayOwner.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {displayOwner.name}{' '}
                        {currentUser?.id === displayOwner.id && (
                          <span className="text-slate-500">(You)</span>
                        )}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {displayOwner.email}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    Owner
                  </span>
                </div>
              )}

              <form
                onSubmit={(e) => void handleGrantOrUpdate(e)}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Grant or Update Access
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('select');
                        setInlineError(null);
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                        inputMode === 'select'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Users className="h-3 w-3" />
                      Demo user
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('email');
                        setInlineError(null);
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                        inputMode === 'email'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <Mail className="h-3 w-3" />
                      By email
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  {inputMode === 'select' ? (
                    <select
                      value={effectiveSelectedUserId}
                      onChange={(e) => setSelectedUserId(e.target.value)}
                      className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    >
                      {shareableUsers.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name} ({user.email})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="bob@ajaia.ai or maya@ajaia.ai"
                      className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    />
                  )}

                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as ShareRole)}
                    aria-label="Permission role"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="editor">Editor (Can edit)</option>
                    <option value="viewer">Viewer (Read-only)</option>
                  </select>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    {isUpdatingExisting ? 'Update Role' : 'Grant Access'}
                  </button>
                </div>
              </form>

              {inlineError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{inlineError}</span>
                </div>
              )}

              {inlineSuccess && !inlineError && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{inlineSuccess}</span>
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  People with access ({shares.length})
                </h3>

                {shares.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500">
                    Only you have access to this document.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {shares.map((share) => {
                      const isRowBusy = busyUserId === share.user_id;
                      return (
                        <li
                          key={share.user_id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                              style={{ backgroundColor: share.avatar_color }}
                            >
                              {getInitials(share.user_name)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-slate-800">
                                {share.user_name}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {share.user_email}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <select
                              value={share.role}
                              disabled={isRowBusy}
                              onChange={(e) =>
                                void handleRoleChange(
                                  share.user_id,
                                  e.target.value as ShareRole,
                                )
                              }
                              aria-label={`Change role for ${share.user_name}`}
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 disabled:opacity-50"
                            >
                              <option value="editor">Editor</option>
                              <option value="viewer">Viewer</option>
                            </select>

                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() =>
                                void handleRevoke(share.user_id, share.user_name)
                              }
                              title={`Revoke ${share.user_name}'s access`}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                            >
                              {isRowBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              <span className="hidden sm:inline">Revoke</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-100 px-6 py-3.5">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
