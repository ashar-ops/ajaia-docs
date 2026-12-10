import { Suspense } from 'react';
import { DocumentEditor } from '@/components/DocumentEditor';

function EditorFallback() {
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <div className="h-14 border-b border-slate-200 bg-white" />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-9 w-40 animate-pulse rounded-lg bg-slate-200/80" />
        </div>
        <div className="mx-auto h-[680px] max-w-[816px] animate-pulse rounded-xl border border-slate-200 bg-white p-12" />
      </main>
    </div>
  );
}

export default function DocumentPage() {
  return (
    <Suspense fallback={<EditorFallback />}>
      <DocumentEditor />
    </Suspense>
  );
}
