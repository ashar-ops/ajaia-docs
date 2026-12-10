'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Clock,
  ExternalLink,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  formatRelativeTime,
  type DocumentShare,
  type DocumentSummary,
} from '@/lib/client-types';
import { ImportModal } from './ImportModal';
import { Navbar } from './Navbar';
import { ShareModal } from './ShareModal';
import { useToast } from './ToastProvider';
import { useUser } from './UserProvider';

export function Dashboard() {
  const router = useRouter();
  const { currentUser, userVersion } = useUser();
  const { showToast } = useToast();

  const [ownedDocs, setOwnedDocs] = useState<DocumentSummary[]>([]);
  const [sharedDocs, setSharedDocs] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  const [creating, setCreating] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<DocumentSummary | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchDocuments() {
      try {
        const res = await fetch('/api/documents', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          owned?: DocumentSummary[];
          shared?: DocumentSummary[];
          error?: string;
        };

        if (controller.signal.aborted) return;

        if (!res.ok || !data.owned || !data.shared) {
          setError(data.error ?? 'Failed to load documents.');
          return;
        }

        setError(null);
        setOwnedDocs(data.owned);
        setSharedDocs(data.shared);
        setConfirmDeleteId(null);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError('Network error while loading documents.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void fetchDocuments();
    return () => controller.abort();
  }, [reloadToken, userVersion]);

  function handleRetryLoad() {
    setLoading(true);
    setError(null);
    setReloadToken((prev) => prev + 1);
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredOwned = useMemo(() => {
    if (!normalizedQuery) return ownedDocs;
    return ownedDocs.filter((doc) =>
      doc.title.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery, ownedDocs]);

  const filteredShared = useMemo(() => {
    if (!normalizedQuery) return sharedDocs;
    return sharedDocs.filter(
      (doc) =>
        doc.title.toLowerCase().includes(normalizedQuery) ||
        doc.owner_name.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery, sharedDocs]);

  async function handleCreateDocument() {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Untitled Document', content: '<p></p>' }),
      });
      const data = (await res.json()) as {
        document?: { id: string };
        error?: string;
      };

      if (!res.ok || !data.document) {
        showToast(data.error ?? 'Failed to create document.', 'error');
        return;
      }

      router.push(`/documents/${data.document.id}`);
    } catch {
      showToast('Network error while creating document.', 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteDocument(doc: DocumentSummary) {
    if (deletingId) return;
    setDeletingId(doc.id);

    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };

      if (!res.ok) {
        showToast(data.error ?? 'Failed to delete document.', 'error');
        return;
      }

      setOwnedDocs((prev) => prev.filter((item) => item.id !== doc.id));
      setConfirmDeleteId(null);
      showToast(`Deleted "${doc.title}"`, 'info');
    } catch {
      showToast('Network error while deleting document.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  function handleSharesChanged(docId: string, updatedShares: DocumentShare[]) {
    setOwnedDocs((prev) =>
      prev.map((doc) =>
        doc.id === docId ? { ...doc, share_count: updatedShares.length } : doc,
      ),
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Documents
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {currentUser
                ? `Workspace for ${currentUser.name}`
                : 'Create, import, and collaborate on documents'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCreateDocument()}
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              New Document
            </button>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4 text-slate-500" />
              Import File
            </button>
          </div>
        </div>

        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents by title..."
              aria-label="Search documents by title"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs outline-none transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={handleRetryLoad}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100/60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        <div className="space-y-10">
          {/* Section 1: My Documents */}
          <section aria-labelledby="my-documents-heading">
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2
                  id="my-documents-heading"
                  className="text-base font-semibold text-slate-900"
                >
                  My Documents
                </h2>
                <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {filteredOwned.length}
                </span>
              </div>
            </div>

            {loading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                  />
                ))}
              </div>
            ) : filteredOwned.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-10 text-center">
                <FolderOpen className="mx-auto h-8 w-8 text-slate-400" />
                <h3 className="mt-3 text-sm font-medium text-slate-900">
                  {normalizedQuery
                    ? 'No matching documents'
                    : 'No documents yet'}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {normalizedQuery
                    ? 'Try clearing your search filter.'
                    : 'Create a blank document or import a .txt, .md, or .docx file to get started.'}
                </p>
              </div>
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredOwned.map((doc) => {
                  const isConfirming = confirmDeleteId === doc.id;
                  const isDeleting = deletingId === doc.id;

                  return (
                    <div
                      key={doc.id}
                      className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition-all hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/documents/${doc.id}`}
                            className="flex min-w-0 flex-1 items-start gap-2.5"
                          >
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                              <FileText className="h-4 w-4" />
                            </span>
                            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-indigo-600 transition-colors">
                              {doc.title}
                            </h3>
                          </Link>
                          <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                            Owner
                          </span>
                        </div>

                        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {formatRelativeTime(doc.updated_at)}
                          </span>

                          {doc.share_count > 0 ? (
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <Users className="h-3.5 w-3.5 text-indigo-500" />
                              Shared with {doc.share_count}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Lock className="h-3.5 w-3.5 text-slate-400" />
                              Private
                            </span>
                          )}
                        </div>

                        {doc.source_filename && (
                          <div className="mt-2.5">
                            <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Imported: {doc.source_filename}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        {isConfirming ? (
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="text-xs font-medium text-rose-700">
                              Delete doc?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleDeleteDocument(doc)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                {isDeleting && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                Delete
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <Link
                              href={`/documents/${doc.id}`}
                              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                              Open
                            </Link>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setShareTarget(doc)}
                                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                                Share
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(doc.id)}
                                aria-label={`Delete ${doc.title}`}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Shared with Me */}
          <section
            aria-labelledby="shared-documents-heading"
            className="rounded-2xl border border-slate-200/90 bg-slate-100/60 p-5 sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2
                  id="shared-documents-heading"
                  className="text-base font-semibold text-slate-900"
                >
                  Shared with Me
                </h2>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 shadow-2xs">
                  {filteredShared.length}
                </span>
              </div>
              <span className="text-xs text-slate-500">
                Collaborations from teammates
              </span>
            </div>

            {loading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2].map((item) => (
                  <div
                    key={item}
                    className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                  />
                ))}
              </div>
            ) : filteredShared.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white/80 px-6 py-8 text-center">
                <Users className="mx-auto h-7 w-7 text-slate-400" />
                <p className="mt-2.5 text-sm font-medium text-slate-800">
                  {normalizedQuery
                    ? 'No matching shared documents'
                    : 'Nothing shared with you yet'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {normalizedQuery
                    ? 'Try adjusting your search query.'
                    : 'Documents shared by Alice, Bob, or Maya will appear here.'}
                </p>
              </div>
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredShared.map((doc) => {
                  const isEditor = doc.access_role === 'editor';
                  return (
                    <Link
                      key={doc.id}
                      href={`/documents/${doc.id}`}
                      className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition-all hover:border-indigo-300 hover:shadow-md hover:shadow-slate-900/5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                              <FileText className="h-4 w-4" />
                            </span>
                            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-indigo-600 transition-colors">
                              {doc.title}
                            </h3>
                          </div>

                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isEditor
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {isEditor ? 'Editor' : 'Viewer'}
                          </span>
                        </div>

                        <p className="mt-3 text-xs text-slate-600">
                          Shared by{' '}
                          <span className="font-medium text-slate-800">
                            {doc.owner_name}
                          </span>{' '}
                          <span className="text-slate-400">
                            ({doc.owner_email})
                          </span>
                        </p>

                        {doc.source_filename && (
                          <div className="mt-2">
                            <span className="inline-flex max-w-full items-center truncate rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Imported: {doc.source_filename}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {formatRelativeTime(doc.updated_at)}
                        </span>
                        <span className="font-medium text-indigo-600 group-hover:underline">
                          Open &rarr;
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      <ImportModal isOpen={importOpen} onClose={() => setImportOpen(false)} />

      {shareTarget && (
        <ShareModal
          isOpen={Boolean(shareTarget)}
          onClose={() => setShareTarget(null)}
          documentId={shareTarget.id}
          documentTitle={shareTarget.title}
          onSharesChanged={(updated) =>
            handleSharesChanged(shareTarget.id, updated)
          }
        />
      )}
    </div>
  );
}
