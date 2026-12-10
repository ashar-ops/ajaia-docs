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
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent className="max-h-[90vh] w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] overflow-x-hidden overflow-y-auto p-5 sm:max-w-lg sm:p-6">
        <DialogHeader className="pr-6">
          <DialogTitle className="truncate text-base font-semibold text-slate-900">
            Share &ldquo;{documentTitle}&rdquo;
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Manage who can view or edit this document
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-4 py-1">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          ) : (
            <>
              {displayOwner && (
                <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar className="size-8 shrink-0 after:hidden">
                      <AvatarFallback
                        className="text-xs font-semibold text-white"
                        style={{ backgroundColor: displayOwner.avatar_color }}
                      >
                        {getInitials(displayOwner.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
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
                  <Badge
                    variant="secondary"
                    className="shrink-0 bg-indigo-50 text-indigo-700"
                  >
                    Owner
                  </Badge>
                </div>
              )}

              <form
                onSubmit={(e) => void handleGrantOrUpdate(e)}
                className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Grant or Update Access
                  </Label>
                  <Tabs
                    value={inputMode}
                    onValueChange={(value) => {
                      setInputMode(value as 'select' | 'email');
                      setInlineError(null);
                    }}
                  >
                    <TabsList className="h-8">
                      <TabsTrigger value="select" className="gap-1 px-2 text-xs">
                        <Users className="h-3 w-3" />
                        Demo user
                      </TabsTrigger>
                      <TabsTrigger value="email" className="gap-1 px-2 text-xs">
                        <Mail className="h-3 w-3" />
                        By email
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>

                <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                  {inputMode === 'select' ? (
                    <Select
                      value={effectiveSelectedUserId}
                      onValueChange={setSelectedUserId}
                    >
                      <SelectTrigger className="h-9 min-h-9 w-full min-w-0 flex-1 bg-white text-sm">
                        <SelectValue placeholder="Select a collaborator" />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {shareableUsers.map((user) => (
                          <SelectItem key={user.id} value={user.id}>
                            {user.name} ({user.email})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="bob@ajaia.ai or maya@ajaia.ai"
                      className="h-9 min-h-9 w-full min-w-0 flex-1 bg-white text-sm"
                    />
                  )}

                  <Select
                    value={role}
                    onValueChange={(value) => setRole(value as ShareRole)}
                  >
                    <SelectTrigger
                      aria-label="Permission role"
                      className="h-9 min-h-9 w-full bg-white text-sm sm:w-44"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectItem value="editor">Editor (Can edit)</SelectItem>
                      <SelectItem value="viewer">Viewer (Read-only)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="min-h-9 w-full bg-indigo-600 text-white hover:bg-indigo-700 sm:w-auto"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    {isUpdatingExisting ? 'Update Role' : 'Grant Access'}
                  </Button>
                </div>
              </form>

              {inlineError && (
                <Alert
                  variant="destructive"
                  className="border-rose-200 bg-rose-50 text-rose-700"
                >
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-rose-700">
                    {inlineError}
                  </AlertDescription>
                </Alert>
              )}

              {inlineSuccess && !inlineError && (
                <Alert className="border-emerald-200 bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <AlertDescription className="text-emerald-700">
                    {inlineSuccess}
                  </AlertDescription>
                </Alert>
              )}

              <Separator />

              <div className="min-w-0">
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
                          className="flex min-w-0 flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <Avatar className="size-8 shrink-0 after:hidden">
                              <AvatarFallback
                                className="text-xs font-semibold text-white"
                                style={{ backgroundColor: share.avatar_color }}
                              >
                                {getInitials(share.user_name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-slate-800">
                                {share.user_name}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {share.user_email}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center justify-end gap-2">
                            <Select
                              value={share.role}
                              disabled={isRowBusy}
                              onValueChange={(value) =>
                                void handleRoleChange(
                                  share.user_id,
                                  value as ShareRole,
                                )
                              }
                            >
                              <SelectTrigger
                                aria-label={`Change role for ${share.user_name}`}
                                className="h-9 min-h-9 w-28 bg-white text-xs font-medium"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent position="popper">
                                <SelectItem value="editor">Editor</SelectItem>
                                <SelectItem value="viewer">Viewer</SelectItem>
                              </SelectContent>
                            </Select>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isRowBusy}
                              onClick={() =>
                                void handleRevoke(
                                  share.user_id,
                                  share.user_name,
                                )
                              }
                              title={`Revoke ${share.user_name}'s access`}
                              className="min-h-9 border-slate-200 text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                            >
                              {isRowBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              <span>Revoke</span>
                            </Button>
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

        <DialogFooter className="-mx-5 -mb-5 px-5 py-3.5 sm:-mx-6 sm:-mb-6 sm:px-6">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            className="min-h-9"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
