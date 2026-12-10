import type { AccessRole, ShareRole } from './permissions';

export interface User {
  id: string;
  name: string;
  email: string;
  avatar_color: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  access_role: AccessRole;
  share_count: number;
  source_filename: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail {
  id: string;
  title: string;
  content: string;
  owner_id: string;
  source_filename: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentShare {
  id: string;
  document_id: string;
  user_id: string;
  role: ShareRole;
  created_at: string;
  user_name: string;
  user_email: string;
  avatar_color: string;
}

export interface DocumentDetailResponse {
  document: DocumentDetail;
  owner: User;
  accessRole: AccessRole;
  shares: DocumentShare[];
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatRelativeTime(dateInput: string | Date): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 45) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function serializeChildren(node: Node, listDepth = 0): string {
  let out = '';
  node.childNodes.forEach((child) => {
    out += serializeNode(child, listDepth);
  });
  return out;
}

function serializeNode(node: Node, listDepth = 0): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  switch (tag) {
    case 'h1':
      return `# ${serializeChildren(el, listDepth).trim()}\n\n`;
    case 'h2':
      return `## ${serializeChildren(el, listDepth).trim()}\n\n`;
    case 'h3':
      return `### ${serializeChildren(el, listDepth).trim()}\n\n`;
    case 'p': {
      const content = serializeChildren(el, listDepth).trim();
      return content ? `${content}\n\n` : '\n';
    }
    case 'br':
      return '\n';
    case 'strong':
    case 'b': {
      const content = serializeChildren(el, listDepth);
      return content ? `**${content}**` : '';
    }
    case 'em':
    case 'i': {
      const content = serializeChildren(el, listDepth);
      return content ? `*${content}*` : '';
    }
    case 'u': {
      const content = serializeChildren(el, listDepth);
      return content ? `<u>${content}</u>` : '';
    }
    case 's':
    case 'del': {
      const content = serializeChildren(el, listDepth);
      return content ? `~~${content}~~` : '';
    }
    case 'code': {
      if (el.parentElement?.tagName.toLowerCase() === 'pre') {
        return el.textContent ?? '';
      }
      return `\`${el.textContent ?? ''}\``;
    }
    case 'pre': {
      const code = el.textContent ?? '';
      return `\`\`\`\n${code.replace(/\n$/, '')}\n\`\`\`\n\n`;
    }
    case 'blockquote': {
      const inner = serializeChildren(el, listDepth).trim();
      const quoted = inner
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
      return `${quoted}\n\n`;
    }
    case 'hr':
      return '---\n\n';
    case 'a': {
      const href = el.getAttribute('href') ?? '';
      const label = serializeChildren(el, listDepth).trim() || href;
      return href ? `[${label}](${href})` : label;
    }
    case 'ul':
    case 'ol': {
      const isOrdered = tag === 'ol';
      let index = 1;
      const lines: string[] = [];
      el.childNodes.forEach((child) => {
        if (
          child.nodeType === Node.ELEMENT_NODE &&
          (child as HTMLElement).tagName.toLowerCase() === 'li'
        ) {
          const indent = '  '.repeat(listDepth);
          const prefix = isOrdered ? `${index++}. ` : '- ';
          const itemParts: string[] = [];
          const nestedLists: string[] = [];

          child.childNodes.forEach((grandChild) => {
            if (
              grandChild.nodeType === Node.ELEMENT_NODE &&
              ['ul', 'ol'].includes((grandChild as HTMLElement).tagName.toLowerCase())
            ) {
              nestedLists.push(serializeNode(grandChild, listDepth + 1).trimEnd());
            } else {
              itemParts.push(serializeNode(grandChild, listDepth));
            }
          });

          const text = itemParts.join('').replace(/\n+/g, ' ').trim();
          lines.push(`${indent}${prefix}${text}`);
          if (nestedLists.length > 0) {
            lines.push(nestedLists.join('\n'));
          }
        }
      });
      const suffix = listDepth === 0 ? '\n\n' : '\n';
      return lines.join('\n') + suffix;
    }
    default:
      return serializeChildren(el, listDepth);
  }
}

export function htmlToMarkdown(html: string): string {
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return html;
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  return serializeChildren(doc.body)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
