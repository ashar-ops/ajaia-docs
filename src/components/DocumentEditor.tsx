'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import Underline from '@tiptap/extension-underline';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlertCircle,
  ArrowLeft,
  Bold,
  Check,
  Download,
  Eye,
  FileWarning,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Pilcrow,
  Redo2,
  RefreshCw,
  Save,
  Share2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  formatRelativeTime,
  htmlToMarkdown,
  type DocumentDetail,
  type DocumentDetailResponse,
  type DocumentShare,
  type User,
} from '@/lib/client-types';
import { canEdit, canManageShares, type AccessRole } from '@/lib/permissions';
import { Navbar } from './Navbar';
import { ShareModal } from './ShareModal';
import { useToast } from './ToastProvider';
import { useUser } from './UserProvider';

type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

interface LoadFailure {
  status: number;
  message: string;
}

function countWordsAndChars(text: string): { words: number; chars: number } {
  const trimmed = text.trim();
  const words = trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
  return { words, chars: text.length };
}

export function DocumentEditor() {
  const params = useParams<{ id: string }>();
  const documentId = typeof params?.id === 'string' ? params.id : '';

  const { currentUser, userVersion } = useUser();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadFailure, setLoadFailure] = useState<LoadFailure | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [owner, setOwner] = useState<User | null>(null);
  const [accessRole, setAccessRole] = useState<AccessRole>('none');
  const [shares, setShares] = useState<DocumentShare[]>([]);

  const [title, setTitle] = useState('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const editable = canEdit(accessRole);
  const isOwner = canManageShares(accessRole);

  // Refs for race-free debounced autosave & hydration
  const isHydratingRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);
  const epochRef = useRef(0);
  const titleRef = useRef('');
  const editableRef = useRef(false);
  const lastSavedSnapshotRef = useRef<{ title: string; content: string }>({
    title: '',
    content: '',
  });
  const pendingContentRef = useRef<string | null>(null);

  useEffect(() => {
    editableRef.current = editable;
  }, [editable]);

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        underline: false,
      }),
      Underline,
    ],
    content: '<p></p>',
    editable: false,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor: activeEditor }) => {
      if (isHydratingRef.current || !editableRef.current) {
        return;
      }
      const nextHtml = activeEditor.getHTML();
      const unchanged =
        titleRef.current.trim() === lastSavedSnapshotRef.current.title &&
        nextHtml === lastSavedSnapshotRef.current.content;

      if (unchanged) {
        setSaveStatus('saved');
        return;
      }

      setSaveStatus('unsaved');
      clearAutosaveTimer();
      const scheduledEpoch = epochRef.current;
      autosaveTimerRef.current = window.setTimeout(() => {
        if (scheduledEpoch !== epochRef.current || !editableRef.current) {
          return;
        }
        void performSaveRef.current();
      }, 1200);
    },
  });

  const performSave = useCallback(async () => {
    if (!documentId || !editableRef.current || !editor) {
      return;
    }

    clearAutosaveTimer();
    const saveEpoch = epochRef.current;
    const rawTitle = titleRef.current.trim();
    const targetTitle = rawTitle.length > 0 ? rawTitle : 'Untitled Document';
    const targetContent = editor.getHTML();

    if (
      targetTitle === lastSavedSnapshotRef.current.title &&
      targetContent === lastSavedSnapshotRef.current.content
    ) {
      setSaveStatus('saved');
      return;
    }

    setSaveStatus('saving');

    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: targetTitle,
          content: targetContent,
        }),
      });

      const data = (await res.json()) as {
        document?: DocumentDetail;
        error?: string;
      };

      if (saveEpoch !== epochRef.current) {
        return;
      }

      if (!res.ok || !data.document) {
        setSaveStatus('error');
        showToast(data.error ?? 'Failed to save changes.', 'error');
        return;
      }

      lastSavedSnapshotRef.current = {
        title: data.document.title,
        content: data.document.content,
      };
      titleRef.current = data.document.title;
      setTitle(data.document.title);
      setDoc(data.document);
      setLastSavedAt(data.document.updated_at);
      setSaveStatus('saved');
    } catch {
      if (saveEpoch === epochRef.current) {
        setSaveStatus('error');
      }
    }
  }, [clearAutosaveTimer, documentId, editor, showToast]);

  const performSaveRef = useRef(performSave);
  useEffect(() => {
    performSaveRef.current = performSave;
  }, [performSave]);

  const scheduleAutosave = useCallback(() => {
    if (!editableRef.current) return;
    setSaveStatus('unsaved');
    clearAutosaveTimer();
    const scheduledEpoch = epochRef.current;
    autosaveTimerRef.current = window.setTimeout(() => {
      if (scheduledEpoch !== epochRef.current || !editableRef.current) {
        return;
      }
      void performSaveRef.current();
    }, 1200);
  }, [clearAutosaveTimer]);

  // Sync content if editor initializes after fetch completes
  useEffect(() => {
    if (!editor || pendingContentRef.current === null) return;
    isHydratingRef.current = true;
    editor.setEditable(editable);
    editor.commands.setContent(pendingContentRef.current, { emitUpdate: false });
    lastSavedSnapshotRef.current.content = editor.getHTML();
    isHydratingRef.current = false;
    pendingContentRef.current = null;
  }, [editable, editor]);

  // Keep Tiptap editable state synced with permission changes
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(editable);
  }, [editable, editor]);

  // Fetch on mount, documentId change, retry, or account switch (userVersion)
  useEffect(() => {
    if (!documentId) return;

    const controller = new AbortController();
    epochRef.current += 1;
    const currentEpoch = epochRef.current;
    clearAutosaveTimer();

    async function fetchDocument() {
      try {
        const res = await fetch(`/api/documents/${documentId}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await res.json()) as Partial<DocumentDetailResponse> & {
          error?: string;
        };

        if (controller.signal.aborted || currentEpoch !== epochRef.current) {
          return;
        }

        if (!res.ok || !data.document || !data.owner || !data.accessRole) {
          setDoc(null);
          setOwner(null);
          setAccessRole('none');
          setShares([]);
          setLoadFailure({
            status: res.status,
            message: data.error ?? 'Unable to load document.',
          });
          return;
        }

        const loadedDoc = data.document;
        const canUserEdit = canEdit(data.accessRole);

        setLoadFailure(null);
        setDoc(loadedDoc);
        setOwner(data.owner);
        setAccessRole(data.accessRole);
        setShares(data.shares ?? []);
        setTitle(loadedDoc.title);
        titleRef.current = loadedDoc.title;
        editableRef.current = canUserEdit;
        setLastSavedAt(loadedDoc.updated_at);
        setSaveStatus('saved');

        const html = loadedDoc.content || '<p></p>';
        lastSavedSnapshotRef.current = {
          title: loadedDoc.title,
          content: html,
        };

        if (editor) {
          isHydratingRef.current = true;
          editor.setEditable(canUserEdit);
          editor.commands.setContent(html, { emitUpdate: false });
          lastSavedSnapshotRef.current.content = editor.getHTML();
          isHydratingRef.current = false;
          pendingContentRef.current = null;
        } else {
          pendingContentRef.current = html;
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (currentEpoch !== epochRef.current) return;
        setLoadFailure({
          status: 500,
          message: 'Network error while loading document.',
        });
      } finally {
        if (!controller.signal.aborted && currentEpoch === epochRef.current) {
          setLoading(false);
        }
      }
    }

    void fetchDocument();
    return () => {
      controller.abort();
      clearAutosaveTimer();
    };
  }, [clearAutosaveTimer, documentId, editor, reloadToken, userVersion]);

  function handleRetryLoad() {
    setLoading(true);
    setLoadFailure(null);
    setReloadToken((prev) => prev + 1);
  }

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    titleRef.current = nextTitle;
    scheduleAutosave();
  }

  function handleExportMarkdown() {
    if (!doc) return;
    const html = editor ? editor.getHTML() : doc.content;
    const markdownBody = htmlToMarkdown(html);
    const fullMarkdown = `# ${title.trim() || doc.title}\n\n${markdownBody}\n`;
    const safeFilename =
      (title.trim() || doc.title)
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'document';

    const blob = new Blob([fullMarkdown], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeFilename}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${safeFilename}.md`, 'success');
  }

  const plainText = editor ? editor.getText() : '';
  const { words, chars } = countWordsAndChars(plainText);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <Navbar />

      {loading ? (
        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Skeleton className="h-9 w-56 sm:w-64" />
            <Skeleton className="h-9 w-40" />
          </div>
          <Skeleton className="mx-auto h-[420px] max-w-[816px] rounded-xl sm:h-[640px]" />
        </main>
      ) : loadFailure ? (
        <main className="mx-auto max-w-xl px-4 py-14 sm:px-6 sm:py-20">
          <Card className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm ring-0 sm:p-8">
            <CardContent className="p-0">
              <div
                className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full ${
                  loadFailure.status === 403
                    ? 'bg-amber-50 text-amber-600'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {loadFailure.status === 403 ? (
                  <Lock className="h-6 w-6" />
                ) : (
                  <FileWarning className="h-6 w-6" />
                )}
              </div>

              <h1 className="text-xl font-semibold text-slate-900">
                {loadFailure.status === 403
                  ? 'Access Denied'
                  : loadFailure.status === 404
                    ? 'Document Not Found'
                    : 'Unable to Load Document'}
              </h1>

              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {loadFailure.status === 403
                  ? `You don't have access to this document as ${
                      currentUser?.name ?? 'this account'
                    }.`
                  : loadFailure.message}
              </p>

              {loadFailure.status === 403 && (
                <p className="mt-2 text-xs text-slate-500">
                  Tip: Use the{' '}
                  <span className="font-medium text-slate-700">
                    Demo Account Switcher
                  </span>{' '}
                  in the top-right corner to switch to the owner or an invited
                  collaborator.
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button
                  asChild
                  className="min-h-10 rounded-xl bg-indigo-600 px-4 text-white hover:bg-indigo-700"
                >
                  <Link href="/">
                    <ArrowLeft className="h-4 w-4" />
                    Back to Dashboard
                  </Link>
                </Button>

                {loadFailure.status >= 500 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleRetryLoad}
                    className="min-h-10 rounded-xl px-4"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Retry
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </main>
      ) : (
        doc && (
          <>
            {/* Sticky Document Top Bar */}
            <div className="sticky top-14 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
              <div className="mx-auto flex max-w-6xl min-w-0 flex-col gap-2.5 px-3 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                {/* Row 1: Back button + Title */}
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Button
                    asChild
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0 rounded-lg border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Link href="/" aria-label="Back to Dashboard">
                      <ArrowLeft className="h-4 w-4" />
                    </Link>
                  </Button>

                  <div className="min-w-0 flex-1">
                    {editable ? (
                      <Input
                        type="text"
                        value={title}
                        onChange={(e) => handleTitleChange(e.target.value)}
                        onBlur={() => void performSave()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          }
                        }}
                        aria-label="Document title"
                        placeholder="Untitled Document"
                        className="h-9 min-w-0 w-full border-transparent bg-transparent px-2 text-base font-semibold text-slate-900 shadow-none hover:border-slate-200 focus-visible:border-indigo-400 focus-visible:bg-white"
                      />
                    ) : (
                      <h1 className="truncate px-1 text-base font-semibold text-slate-900">
                        {doc.title}
                      </h1>
                    )}
                  </div>
                </div>

                {/* Row 2: Role badge, Imported pill, Save status, Action buttons */}
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge
                    variant="secondary"
                    className={`shrink-0 text-xs font-semibold ${
                      accessRole === 'owner'
                        ? 'bg-indigo-50 text-indigo-700'
                        : accessRole === 'editor'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {accessRole === 'owner'
                      ? 'Owner'
                      : accessRole === 'editor'
                        ? 'Editor'
                        : 'Viewer (Read-only)'}
                  </Badge>

                  {doc.source_filename && (
                    <Badge
                      variant="outline"
                      className="max-w-[180px] shrink-0 rounded-md border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:max-w-[240px]"
                    >
                      <span className="truncate">
                        Imported from {doc.source_filename}
                      </span>
                    </Badge>
                  )}

                  {editable && (
                    <div className="flex items-center gap-1.5 text-xs">
                      {saveStatus === 'saving' && (
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Saving…
                        </span>
                      )}
                      {saveStatus === 'saved' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          Saved
                        </span>
                      )}
                      {saveStatus === 'unsaved' && (
                        <span className="text-amber-600">Unsaved changes</span>
                      )}
                      {saveStatus === 'error' && (
                        <button
                          type="button"
                          onClick={() => void performSave()}
                          className="inline-flex items-center gap-1 font-medium text-rose-600 hover:underline"
                        >
                          <AlertCircle className="h-3.5 w-3.5" />
                          Save failed — Retry
                        </button>
                      )}
                    </div>
                  )}

                  <div className="ml-auto flex items-center gap-1.5 lg:ml-1">
                    {editable && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void performSave()}
                        disabled={saveStatus === 'saving'}
                        className="min-h-9 border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Save className="h-3.5 w-3.5 text-slate-500" />
                        <span>Save</span>
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleExportMarkdown}
                      className="min-h-9 border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5 text-slate-500" />
                      <span>Export .md</span>
                    </Button>

                    {isOwner && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setShareModalOpen(true)}
                        className="min-h-9 bg-indigo-600 px-3.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share</span>
                        {shares.length > 0 && (
                          <Badge className="ml-0.5 h-4 bg-indigo-500/90 px-1.5 text-[10px] text-white">
                            {shares.length}
                          </Badge>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Formatting Toolbar or Read-Only Banner */}
              <div className="border-t border-slate-100 bg-slate-50/80">
                <div className="mx-auto max-w-6xl px-3 py-1.5 sm:px-6">
                  {editable ? (
                    <div
                      role="toolbar"
                      aria-label="Formatting toolbar"
                      className="flex items-center gap-1 overflow-x-auto whitespace-nowrap py-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      <ToolbarButton
                        label="Normal text"
                        active={Boolean(editor?.isActive('paragraph'))}
                        onClick={() =>
                          editor?.chain().focus().setParagraph().run()
                        }
                      >
                        <Pilcrow className="h-4 w-4" />
                        <span className="hidden text-xs sm:inline">Normal</span>
                      </ToolbarButton>

                      <ToolbarButton
                        label="Heading 1"
                        active={Boolean(
                          editor?.isActive('heading', { level: 1 }),
                        )}
                        onClick={() =>
                          editor
                            ?.chain()
                            .focus()
                            .toggleHeading({ level: 1 })
                            .run()
                        }
                      >
                        <Heading1 className="h-4 w-4" />
                      </ToolbarButton>

                      <ToolbarButton
                        label="Heading 2"
                        active={Boolean(
                          editor?.isActive('heading', { level: 2 }),
                        )}
                        onClick={() =>
                          editor
                            ?.chain()
                            .focus()
                            .toggleHeading({ level: 2 })
                            .run()
                        }
                      >
                        <Heading2 className="h-4 w-4" />
                      </ToolbarButton>

                      <ToolbarButton
                        label="Heading 3"
                        active={Boolean(
                          editor?.isActive('heading', { level: 3 }),
                        )}
                        onClick={() =>
                          editor
                            ?.chain()
                            .focus()
                            .toggleHeading({ level: 3 })
                            .run()
                        }
                      >
                        <Heading3 className="h-4 w-4" />
                      </ToolbarButton>

                      <Separator
                        orientation="vertical"
                        className="mx-1 h-5 shrink-0 bg-slate-200"
                      />

                      <ToolbarButton
                        label="Bold"
                        active={Boolean(editor?.isActive('bold'))}
                        onClick={() =>
                          editor?.chain().focus().toggleBold().run()
                        }
                      >
                        <Bold className="h-4 w-4" />
                      </ToolbarButton>

                      <ToolbarButton
                        label="Italic"
                        active={Boolean(editor?.isActive('italic'))}
                        onClick={() =>
                          editor?.chain().focus().toggleItalic().run()
                        }
                      >
                        <Italic className="h-4 w-4" />
                      </ToolbarButton>

                      <ToolbarButton
                        label="Underline"
                        active={Boolean(editor?.isActive('underline'))}
                        onClick={() =>
                          editor?.chain().focus().toggleUnderline().run()
                        }
                      >
                        <UnderlineIcon className="h-4 w-4" />
                      </ToolbarButton>

                      <Separator
                        orientation="vertical"
                        className="mx-1 h-5 shrink-0 bg-slate-200"
                      />

                      <ToolbarButton
                        label="Bullet List"
                        active={Boolean(editor?.isActive('bulletList'))}
                        onClick={() =>
                          editor?.chain().focus().toggleBulletList().run()
                        }
                      >
                        <List className="h-4 w-4" />
                      </ToolbarButton>

                      <ToolbarButton
                        label="Numbered List"
                        active={Boolean(editor?.isActive('orderedList'))}
                        onClick={() =>
                          editor?.chain().focus().toggleOrderedList().run()
                        }
                      >
                        <ListOrdered className="h-4 w-4" />
                      </ToolbarButton>

                      <Separator
                        orientation="vertical"
                        className="mx-1 h-5 shrink-0 bg-slate-200"
                      />

                      <ToolbarButton
                        label="Undo"
                        disabled={!editor?.can().undo()}
                        onClick={() => editor?.chain().focus().undo().run()}
                      >
                        <Undo2 className="h-4 w-4" />
                      </ToolbarButton>

                      <ToolbarButton
                        label="Redo"
                        disabled={!editor?.can().redo()}
                        onClick={() => editor?.chain().focus().redo().run()}
                      >
                        <Redo2 className="h-4 w-4" />
                      </ToolbarButton>
                    </div>
                  ) : (
                    <Alert className="border-amber-200/80 bg-amber-50/90 px-3 py-2 text-xs font-medium text-amber-800">
                      <Eye className="h-4 w-4 text-amber-600" />
                      <AlertDescription className="text-xs font-medium text-amber-800">
                        View-only mode — You have Viewer access from{' '}
                        {owner?.name ?? 'the owner'}. Editing is disabled.
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              </div>
            </div>

            {/* Paper Canvas */}
            <main className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
              <div className="mx-auto max-w-[816px]">
                <div className="ajaia-editor min-h-[420px] rounded-xl border border-slate-200/90 bg-white px-4 py-6 shadow-sm sm:min-h-[640px] sm:px-8 sm:py-8 md:px-14 md:py-12">
                  <EditorContent editor={editor} />
                </div>

                {/* Subtle Bottom Status Bar */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <span>
                      {words} {words === 1 ? 'word' : 'words'}
                    </span>
                    <span className="text-slate-300">&bull;</span>
                    <span>
                      {chars} {chars === 1 ? 'character' : 'characters'}
                    </span>
                  </div>
                  {lastSavedAt && (
                    <span>Last saved {formatRelativeTime(lastSavedAt)}</span>
                  )}
                </div>
              </div>
            </main>

            {isOwner && (
              <ShareModal
                isOpen={shareModalOpen}
                onClose={() => setShareModalOpen(false)}
                documentId={doc.id}
                documentTitle={title || doc.title}
                owner={owner}
                initialShares={shares}
                onSharesChanged={(updated) => setShares(updated)}
              />
            )}
          </>
        )
      )}
    </div>
  );
}

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={active ? 'secondary' : 'ghost'}
          size="sm"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          onClick={onClick}
          className={`h-9 min-h-9 min-w-9 shrink-0 gap-1 px-2 text-sm font-medium ${
            active
              ? 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100/80'
              : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
          }`}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
