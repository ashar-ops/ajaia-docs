import path from 'node:path';
import mammoth from 'mammoth';
import { marked } from 'marked';

export const ALLOWED_EXTENSIONS = ['.txt', '.md', '.docx'] as const;
export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export interface ParsedFileResult {
  title: string;
  contentHtml: string;
  sourceFilename: string;
}

export class FileImportError extends Error {
  readonly statusCode: 400 | 413;

  constructor(message: string, statusCode: 400 | 413 = 400) {
    super(message);
    this.name = 'FileImportError';
    this.statusCode = statusCode;
  }
}

const BLOCK_STRIP_PATTERN =
  /<\s*(script|iframe|style|object|embed|applet|form)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

const LONE_TAG_STRIP_PATTERN =
  /<\s*\/?\s*(script|iframe|style|object|embed|applet|link|meta|base)\b[^>]*>/gi;

const TAG_PATTERN = /<([a-zA-Z][a-zA-Z0-9-]*)(\s[^>]*?)?(\/?)>/g;

const EVENT_OR_SRCDOC_ATTR_PATTERN =
  /\s+(?:on[a-z]+|srcdoc)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const URL_ATTR_PATTERN =
  /\s+(href|src|xlink:href|action|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

function decodeHtmlEntitiesForSchemeCheck(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#([0-9]+);?/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&colon;/gi, ':')
    .replace(/&tab;|&newline;/gi, '')
    .replace(/[\u0000-\u0020\u007f]+/g, '')
    .toLowerCase();
}

function isDangerousUrl(value: string): boolean {
  const normalized = decodeHtmlEntitiesForSchemeCheck(value);
  return (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:text/html')
  );
}

function sanitizeTagAttributes(attrs: string): string {
  const withoutEvents = attrs.replace(EVENT_OR_SRCDOC_ATTR_PATTERN, '');
  return withoutEvents.replace(
    URL_ATTR_PATTERN,
    (
      fullMatch: string,
      _attrName: string,
      doubleQuoted?: string,
      singleQuoted?: string,
      unquoted?: string,
    ) => {
      const value = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
      return isDangerousUrl(value) ? '' : fullMatch;
    },
  );
}

/**
 * Strips dangerous tags, inline event handlers, and scriptable URL schemes from HTML.
 */
export function sanitizeHtml(html: string): string {
  let current = html;

  for (let pass = 0; pass < 5; pass++) {
    const next = current
      .replace(BLOCK_STRIP_PATTERN, '')
      .replace(LONE_TAG_STRIP_PATTERN, '')
      .replace(
        TAG_PATTERN,
        (
          _fullMatch: string,
          tagName: string,
          attrs: string | undefined,
          selfClosing: string,
        ) => {
          const cleanAttrs = attrs ? sanitizeTagAttributes(attrs) : '';
          return `<${tagName}${cleanAttrs}${selfClosing}>`;
        },
      );

    if (next === current) {
      break;
    }
    current = next;
  }

  return current;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function convertPlainTextToHtml(rawText: string): string {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  if (paragraphs.length === 0) {
    return '<p></p>';
  }

  return paragraphs
    .map((paragraph) => {
      const escapedLines = escapeHtml(paragraph).replace(/\n/g, '<br />');
      return `<p>${escapedLines}</p>`;
    })
    .join('\n');
}

function deriveTitleFromFilename(sourceFilename: string, ext: string): string {
  const rawTitle = sourceFilename.slice(0, sourceFilename.length - ext.length).trim();
  return rawTitle.length > 0 ? rawTitle : 'Untitled Document';
}

/**
 * Validates and parses an uploaded .txt, .md, or .docx file into sanitized HTML.
 */
export async function parseUploadedFile(
  filename: string,
  buffer: Buffer,
): Promise<ParsedFileResult> {
  const trimmedFilename = filename.trim();
  const sourceFilename = trimmedFilename ? path.basename(trimmedFilename) : '';

  if (!sourceFilename) {
    throw new FileImportError('Filename is required.', 400);
  }

  const ext = path.extname(sourceFilename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
    throw new FileImportError(
      'Unsupported file type. Allowed extensions: .txt, .md, .docx',
      400,
    );
  }

  if (!buffer || buffer.length === 0) {
    throw new FileImportError('Uploaded file is empty.', 400);
  }

  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new FileImportError('File exceeds the 5 MB size limit.', 413);
  }

  const title = deriveTitleFromFilename(sourceFilename, ext);

  if (ext === '.txt') {
    const contentHtml = convertPlainTextToHtml(buffer.toString('utf8'));
    return { title, contentHtml, sourceFilename };
  }

  if (ext === '.md') {
    const markdown = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const renderedHtml = marked.parse(markdown, { async: false });
    const contentHtml = sanitizeHtml(renderedHtml);
    return { title, contentHtml, sourceFilename };
  }

  try {
    const result = await mammoth.convertToHtml({ buffer });
    const contentHtml = sanitizeHtml(result.value);
    return { title, contentHtml, sourceFilename };
  } catch {
    throw new FileImportError('Failed to parse .docx file.', 400);
  }
}
