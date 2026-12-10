import { describe, expect, it } from 'vitest';
import {
  FileImportError,
  MAX_FILE_SIZE_BYTES,
  parseUploadedFile,
  sanitizeHtml,
} from '@/lib/file-import';

describe('file-import', () => {
  describe('sanitizeHtml', () => {
    it('strips script, iframe, style, and object tags including contents', () => {
      const dirty = [
        '<p>Safe</p>',
        '<script>alert("xss")</script>',
        '<iframe src="https://evil.example">fallback</iframe>',
        '<style>body { display: none; }</style>',
        '<object data="evil.swf"></object>',
        '<scr<script>ipt>alert(1)</scr</script>ipt>',
      ].join('');

      const clean = sanitizeHtml(dirty);
      expect(clean).toContain('<p>Safe</p>');
      expect(clean.toLowerCase()).not.toContain('<script');
      expect(clean.toLowerCase()).not.toContain('alert(');
      expect(clean.toLowerCase()).not.toContain('<iframe');
      expect(clean.toLowerCase()).not.toContain('<style');
      expect(clean.toLowerCase()).not.toContain('<object');
    });

    it('strips inline event handlers and javascript: URLs while preserving safe links', () => {
      const dirty = [
        '<p onclick="steal()" onmouseover=\'x()\'>Hello</p>',
        '<img src="x" onerror=alert(1)>',
        '<a href="javascript:alert(1)" target="_blank">Bad Link</a>',
        '<a href="JaVaScRiPt:void(0)">Mixed Case</a>',
        '<a href="https://ajaia.ai/docs">Good Link</a>',
      ].join('');

      const clean = sanitizeHtml(dirty);
      expect(clean).not.toMatch(/on[a-z]+\s*=/i);
      expect(clean.toLowerCase()).not.toContain('javascript:');
      expect(clean).toContain('<p>Hello</p>');
      expect(clean).toContain('<a href="https://ajaia.ai/docs">Good Link</a>');
    });
  });

  describe('parseUploadedFile', () => {
    it('escapes HTML entities and wraps paragraphs for .txt files', async () => {
      const raw =
        '\uFEFFFirst line with <script>alert(1)</script> & "quotes"\r\nSecond line\r\n\r\nSecond paragraph > first';
      const result = await parseUploadedFile(
        'meeting-notes.txt',
        Buffer.from(raw, 'utf8'),
      );

      expect(result.title).toBe('meeting-notes');
      expect(result.sourceFilename).toBe('meeting-notes.txt');
      expect(result.contentHtml).toBe(
        '<p>First line with &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quotes&quot;<br />Second line</p>\n<p>Second paragraph &gt; first</p>',
      );
    });

    it('converts markdown headings, formatting, and lists while sanitizing XSS', async () => {
      const md = [
        '# Launch Plan',
        '',
        'Key **bold** and *italic* notes.',
        '',
        '- First item',
        '- Second item',
        '',
        '1. Step one',
        '2. Step two',
        '',
        '<script>alert("xss")</script>',
        '<div onclick="hack()">Click</div>',
      ].join('\n');

      const result = await parseUploadedFile(
        'Launch Plan.md',
        Buffer.from(md, 'utf8'),
      );

      expect(result.title).toBe('Launch Plan');
      expect(result.sourceFilename).toBe('Launch Plan.md');
      expect(result.contentHtml).toContain('<h1>Launch Plan</h1>');
      expect(result.contentHtml).toContain('<strong>bold</strong>');
      expect(result.contentHtml).toContain('<em>italic</em>');
      expect(result.contentHtml).toContain('<ul>');
      expect(result.contentHtml).toContain('<li>First item</li>');
      expect(result.contentHtml).toContain('<ol>');
      expect(result.contentHtml).toContain('<li>Step one</li>');
      expect(result.contentHtml.toLowerCase()).not.toContain('<script');
      expect(result.contentHtml.toLowerCase()).not.toContain('onclick');
    });

    it('rejects unsupported extensions like .exe, .pdf, and extensionless files with 400', async () => {
      const buffer = Buffer.from('sample payload', 'utf8');

      for (const badName of ['payload.exe', 'report.pdf', 'README']) {
        await expect(parseUploadedFile(badName, buffer)).rejects.toMatchObject({
          name: 'FileImportError',
          statusCode: 400,
        });
      }
    });

    it('rejects empty files with 400', async () => {
      await expect(
        parseUploadedFile('empty.txt', Buffer.alloc(0)),
      ).rejects.toBeInstanceOf(FileImportError);

      await expect(
        parseUploadedFile('empty.txt', Buffer.alloc(0)),
      ).rejects.toMatchObject({
        statusCode: 400,
      });
    });

    it('rejects files larger than 5 MB with 413', async () => {
      const oversized = Buffer.alloc(MAX_FILE_SIZE_BYTES + 1, 'a');

      await expect(
        parseUploadedFile('large.txt', oversized),
      ).rejects.toMatchObject({
        name: 'FileImportError',
        statusCode: 413,
      });
    });

    it('rejects invalid .docx buffers with 400', async () => {
      await expect(
        parseUploadedFile('broken.docx', Buffer.from('not-a-zip-docx', 'utf8')),
      ).rejects.toMatchObject({
        name: 'FileImportError',
        statusCode: 400,
      });
    });
  });
});
