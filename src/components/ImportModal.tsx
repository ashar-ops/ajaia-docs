'use client';

import { useCallback, useRef, useState, type DragEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent className="w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] overflow-x-hidden p-5 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-slate-900">
            Import Document
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Supported formats: .txt, .md, .docx — Max file size: 5 MB
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors sm:px-6 sm:py-8 ${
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
            <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatFileSize(selectedFile.size)}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  setSelectedFile(null);
                  setError(null);
                }}
                disabled={submitting}
                aria-label="Remove selected file"
                className="h-9 w-9 shrink-0 text-slate-400 hover:text-slate-700"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}

          {error && (
            <Alert
              variant="destructive"
              className="border-rose-200 bg-rose-50 text-rose-700"
            >
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-rose-700">
                {error}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="-mx-5 -mb-5 px-5 py-3.5 sm:-mx-6 sm:-mb-6 sm:px-6">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={submitting}
            className="min-h-9"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => void handleImport()}
            disabled={!selectedFile || submitting}
            className="min-h-9 bg-indigo-600 text-white hover:bg-indigo-700"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? 'Importing…' : 'Import & Open'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
