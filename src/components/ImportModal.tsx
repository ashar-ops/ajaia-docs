'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatFileSize } from '@/lib/client-types';
import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
} from '@/lib/file-import';
import { useToast } from './ToastProvider';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function validateFileClient(file: File): string | null {
  const name = file.name.trim();
  const dotIndex = name.lastIndexOf('.');
  const ext = dotIndex >= 0 ? name.slice(dotIndex).toLowerCase() : '';

  if (
    !ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])
  ) {
    return 'Unsupported file format. Please choose a .txt, .md, or .docx file.';
  }

  if (file.size === 0) {
    return 'The selected file is empty.';
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'File exceeds the 5 MB size limit.';
  }

  return null;
}

export function ImportModal({ isOpen, onClose }: ImportModalProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = useCallback(() => {
    if (submitting) return;
    setSelectedFile(null);
    setError(null);
    setIsDragging(false);
    onClose();
  }, [onClose, submitting]);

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

  if (!isOpen) return null;

  function pickFile(file: File | undefined) {
    if (!file) return;
    const validationError = validateFileClient(file);
    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      return;
    }
    setError(null);
    setSelectedFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    pickFile(file);
  }

  async function handleImport() {
    if (!selectedFile || submitting) return;

    const validationError = validateFileClient(selectedFile);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const res = await fetch('/api/documents/import', {
        method: 'POST',
        body: formData,
      });

      const data = (await res.json()) as {
        document?: { id: string; title: string };
        error?: string;
      };

      if (!res.ok || !data.document) {
        setError(data.error ?? 'Failed to import file.');
        return;
      }

      const importedDoc = data.document;
      setSelectedFile(null);
      setError(null);
      onClose();
      showToast(`Imported "${importedDoc.title}"`, 'success');
      router.push(`/documents/${importedDoc.id}`);
    } catch {
      setError('Network error while importing file. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/15"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2
              id="import-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              Import Document
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Supported formats: .txt, .md, .docx — Max file size: 5 MB
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close import modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/70'
                : 'border-slate-200 bg-slate-50/70 hover:border-indigo-300 hover:bg-slate-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.docx"
              className="hidden"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-800">
              Drop a file here, or{' '}
              <span className="text-indigo-600 underline underline-offset-2">
                browse your computer
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Supported formats: .txt, .md, .docx — Max file size: 5 MB
            </p>
          </div>

          {selectedFile && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatFileSize(selectedFile.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setError(null);
                }}
                disabled={submitting}
                aria-label="Remove selected file"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={!selectedFile || submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? 'Importing…' : 'Import & Open'}
          </button>
        </div>
      </div>
    </div>
  );
}
