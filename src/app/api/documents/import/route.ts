import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureDbInitialized, getPool, type DocumentRow } from '@/lib/db';
import {
  FileImportError,
  MAX_FILE_SIZE_BYTES,
  parseUploadedFile,
} from '@/lib/file-import';

export async function POST(request: Request) {
  try {
    await ensureDbInitialized();
    const currentUser = await getCurrentUser();

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: 'Request must be multipart/form-data.' },
        { status: 400 },
      );
    }

    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { error: 'A file field is required.' },
        { status: 400 },
      );
    }

    if (fileEntry.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'File exceeds the 5 MB size limit.' },
        { status: 413 },
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const parsed = await parseUploadedFile(fileEntry.name, buffer);
    const id = `doc_${randomUUID().replace(/-/g, '')}`;

    const pool = getPool();
    const result = await pool.query<DocumentRow>(
      `INSERT INTO documents (id, title, content, owner_id, source_filename)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, content, owner_id, source_filename, created_at, updated_at`,
      [id, parsed.title, parsed.contentHtml, currentUser.id, parsed.sourceFilename],
    );

    return NextResponse.json({ document: result.rows[0] }, { status: 201 });
  } catch (error) {
    if (error instanceof FileImportError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }

    console.error('POST /api/documents/import failed:', error);
    return NextResponse.json(
      { error: 'Failed to import document.' },
      { status: 500 },
    );
  }
}
