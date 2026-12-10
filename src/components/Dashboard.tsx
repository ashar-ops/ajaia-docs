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
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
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
  const [deleteTarget, setDeleteTarget] = useState<DocumentSummary | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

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
        setDeleteTarget(null);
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

  async function handleDeleteDocument() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);

    try {
      const res = await fetch(`/api/documents/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };

      if (!res.ok) {
        showToast(data.error ?? 'Failed to delete document.', 'error');
        return;
      }

      const deletedTitle = deleteTarget.title;
      setOwnedDocs((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast(`Deleted "${deletedTitle}"`, 'info');
    } catch {
      showToast('Network error while deleting document.', 'error');
    } finally {
      setDeleting(false);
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

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Documents
            </h1>
            <p className="mt-1 truncate text-sm text-slate-500">
              {currentUser
                ? `Workspace for ${currentUser.name}`
                : 'Create, import, and collaborate on documents'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:shrink-0 sm:items-center">
            <Button
              type="button"
              onClick={() => void handleCreateDocument()}
              disabled={creating}
              className="min-h-10 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>New Document</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(true)}
              className="min-h-10 rounded-xl border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4 text-slate-500" />
              <span>Import File</span>
            </Button>
          </div>
        </div>

        <div className="mb-6">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents by title..."
              aria-label="Search documents by title"
              className="h-10 rounded-xl border-slate-200 bg-white pr-9 pl-10 text-sm text-slate-800 shadow-2xs placeholder:text-slate-400"
            />
            {searchQuery && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {error && (
          <Alert
            variant="destructive"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 border-rose-200 bg-rose-50 px-4 py-3 text-rose-800"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <AlertDescription className="text-rose-800">
                {error}
              </AlertDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRetryLoad}
              className="min-h-8 border-rose-200 bg-white text-xs text-rose-700 hover:bg-rose-100/60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </Alert>
        )}

        <div className="space-y-8 sm:space-y-10">
          {/* Section 1: My Documents */}
          <section aria-labelledby="my-documents-heading">
            <div className="mb-3.5 flex items-center gap-2.5">
              <h2
                id="my-documents-heading"
                className="text-base font-semibold text-slate-900"
              >
                My Documents
              </h2>
              <Badge
                variant="secondary"
                className="bg-slate-200/80 text-slate-700"
              >
                {filteredOwned.length}
              </Badge>
            </div>

            {loading ? (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((item) => (
                  <Card key={item} className="border border-slate-200/80 p-5 ring-0">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="mt-3 h-4 w-1/2" />
                    <Skeleton className="mt-6 h-8 w-full" />
                  </Card>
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
                {filteredOwned.map((doc) => (
                  <Card
                    key={doc.id}
                    className="group flex flex-col justify-between gap-0 rounded-2xl border border-slate-200 bg-white py-0 shadow-2xs ring-0 transition-all hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5"
                  >
                    <CardContent className="min-w-0 p-4 sm:p-5">
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <Link
                          href={`/documents/${doc.id}`}
                          className="flex min-w-0 flex-1 items-start gap-2.5"
                        >
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                            <FileText className="h-4 w-4" />
                          </span>
                          <h3 className="line-clamp-2 min-w-0 text-sm font-semibold leading-snug text-slate-900 transition-colors group-hover:text-indigo-600">
                            {doc.title}
                          </h3>
                        </Link>
                        <Badge
                          variant="secondary"
                          className="shrink-0 bg-indigo-50 text-[11px] font-medium text-indigo-700"
                        >
                          Owner
                        </Badge>
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {formatRelativeTime(doc.updated_at)}
                        </span>

                        {doc.share_count > 0 ? (
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <Users className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                            Shared with {doc.share_count}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            Private
                          </span>
                        )}
                      </div>

                      {doc.source_filename && (
                        <div className="mt-2.5 min-w-0">
                          <Badge
                            variant="outline"
                            className="max-w-full rounded-md border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                          >
                            <span className="truncate">
                              Imported: {doc.source_filename}
                            </span>
                          </Badge>
                        </div>
                      )}
                    </CardContent>

                    <CardFooter className="flex items-center justify-between gap-2 border-t border-slate-100 bg-white px-4 py-2.5 sm:px-5">
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="min-h-9 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Link href={`/documents/${doc.id}`}>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                          Open
                        </Link>
                      </Button>

                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setShareTarget(doc)}
                          className="min-h-9 px-2.5 text-xs font-medium text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Share
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(doc)}
                          aria-label={`Delete ${doc.title}`}
                          className="h-9 w-9 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Shared with Me */}
          <section
            aria-labelledby="shared-documents-heading"
            className="rounded-2xl border border-slate-200/90 bg-slate-100/60 p-4 sm:p-6"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2
                  id="shared-documents-heading"
                  className="text-base font-semibold text-slate-900"
                >
                  Shared with Me
                </h2>
                <Badge
                  variant="secondary"
                  className="bg-white text-slate-700 shadow-2xs"
                >
                  {filteredShared.length}
                </Badge>
              </div>
              <span className="text-xs text-slate-500">
                Collaborations from teammates
              </span>
            </div>

            {loading ? (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2].map((item) => (
                  <Card key={item} className="border border-slate-200/80 p-5 ring-0">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="mt-3 h-4 w-2/3" />
                    <Skeleton className="mt-6 h-6 w-full" />
                  </Card>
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
                      className="group block min-w-0"
                    >
                      <Card className="flex h-full flex-col justify-between gap-0 rounded-2xl border border-slate-200 bg-white py-0 shadow-2xs ring-0 transition-all hover:border-indigo-300 hover:shadow-md hover:shadow-slate-900/5">
                        <CardContent className="min-w-0 p-4 sm:p-5">
                          <div className="flex min-w-0 items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition-colors group-hover:bg-indigo-50 group-hover:text-indigo-600">
                                <FileText className="h-4 w-4" />
                              </span>
                              <h3 className="line-clamp-2 min-w-0 text-sm font-semibold leading-snug text-slate-900 transition-colors group-hover:text-indigo-600">
                                {doc.title}
                              </h3>
                            </div>

                            <Badge
                              variant="secondary"
                              className={`shrink-0 text-[11px] font-semibold ${
                                isEditor
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {isEditor ? 'Editor' : 'Viewer'}
                            </Badge>
                          </div>

                          <p className="mt-3 truncate text-xs text-slate-600">
                            Shared by{' '}
                            <span className="font-medium text-slate-800">
                              {doc.owner_name}
                            </span>{' '}
                            <span className="text-slate-400">
                              ({doc.owner_email})
                            </span>
                          </p>

                          {doc.source_filename && (
                            <div className="mt-2 min-w-0">
                              <Badge
                                variant="outline"
                                className="max-w-full rounded-md border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                              >
                                <span className="truncate">
                                  Imported: {doc.source_filename}
                                </span>
                              </Badge>
                            </div>
                          )}
                        </CardContent>

                        <CardFooter className="flex items-center justify-between border-t border-slate-100 bg-white px-4 py-3 text-xs text-slate-500 sm:px-5">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {formatRelativeTime(doc.updated_at)}
                          </span>
                          <span className="font-medium text-indigo-600 group-hover:underline">
                            Open &rarr;
                          </span>
                        </CardFooter>
                      </Card>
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

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete document?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.title}&rdquo; and any collaborator shares for
              this document will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting} className="min-h-9">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteDocument();
              }}
              className="min-h-9 bg-rose-600 text-white hover:bg-rose-700"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
