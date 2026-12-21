/**
 * Zero-dependency HTML DOM parser tailored for HTML-to-Elementor conversion.
 */

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const RAW_TEXT_TAGS = new Set(['script', 'style', 'title', 'textarea']);

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  copy: '©',
  reg: '®',
  trade: '™',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  bull: '•',
  rarr: '→',
  larr: '←',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
};

export function decodeHtmlEntities(str = '') {
  return String(str).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith('#')) {
      const code = parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity] ?? match;
  });
}

function parseAttributes(attrString) {
  const attrs = {};
  const regex = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = regex.exec(attrString)) !== null) {
    const name = match[1].toLowerCase();
    const rawVal = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[name] = decodeHtmlEntities(rawVal);
  }
  return attrs;
}

export function parseHtml(html) {
  const root = {
    type: 'root',
    tag: '#root',
    attrs: {},
    children: [],
    parent: null,
  };

  const stack = [root];
  const len = html.length;
  let i = 0;

  while (i < len) {
    const lt = html.indexOf('<', i);

    if (lt === -1) {
      const text = html.slice(i);
      if (text) {
        stack[stack.length - 1].children.push({
          type: 'text',
          value: decodeHtmlEntities(text),
          rawValue: text,
          parent: stack[stack.length - 1],
        });
      }
      break;
    }

    if (lt > i) {
      const text = html.slice(i, lt);
      stack[stack.length - 1].children.push({
        type: 'text',
        value: decodeHtmlEntities(text),
        rawValue: text,
        parent: stack[stack.length - 1],
      });
    }

    // Comment <!-- ... -->
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }

    // DOCTYPE or XML declaration
    if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
      const end = html.indexOf('>', lt + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }

    // Closing tag </tag>
    if (html.startsWith('</', lt)) {
      const end = html.indexOf('>', lt + 2);
      if (end === -1) break;
      const closeTag = html.slice(lt + 2, end).trim().toLowerCase();
      // Pop up to matching tag if present in stack
      for (let s = stack.length - 1; s >= 1; s--) {
        if (stack[s].tag === closeTag) {
          stack.length = s;
          break;
        }
      }
      i = end + 1;
      continue;
    }

    // Opening tag <tag ...>
    // Find closing '>' respecting quoted attribute values
    let cursor = lt + 1;
    let inQuote = null;
    while (cursor < len) {
      const ch = html[cursor];
      if (inQuote) {
        if (ch === inQuote) inQuote = null;
      } else if (ch === '"' || ch === "'") {
        inQuote = ch;
      } else if (ch === '>') {
        break;
      }
      cursor++;
    }

    if (cursor >= len) break;

    const tagContent = html.slice(lt + 1, cursor).trim();
    const selfClosing = tagContent.endsWith('/');
    const cleanTagContent = selfClosing ? tagContent.slice(0, -1).trim() : tagContent;
    const spaceIdx = cleanTagContent.search(/\s/);
    const tag = (spaceIdx === -1 ? cleanTagContent : cleanTagContent.slice(0, spaceIdx)).toLowerCase();

    if (!tag || !/^[a-z][a-z0-9:-]*$/i.test(tag)) {
      i = cursor + 1;
      continue;
    }

    const attrStr = spaceIdx === -1 ? '' : cleanTagContent.slice(spaceIdx + 1);
    const attrs = parseAttributes(attrStr);

    const parent = stack[stack.length - 1];
    const node = {
      type: 'element',
      tag,
      attrs,
      children: [],
      parent,
    };
    parent.children.push(node);

    i = cursor + 1;

    if (RAW_TEXT_TAGS.has(tag) && !selfClosing) {
      const closePattern = new RegExp(`</${tag}\\s*>`, 'i');
      const rest = html.slice(i);
      const match = closePattern.exec(rest);
      if (match) {
        const rawText = rest.slice(0, match.index);
        if (rawText) {
          node.children.push({
            type: 'text',
            value: rawText,
            rawValue: rawText,
            parent: node,
          });
        }
        i += match.index + match[0].length;
      } else {
        node.children.push({
          type: 'text',
          value: rest,
          rawValue: rest,
          parent: node,
        });
        i = len;
      }
      continue;
    }

    if (!selfClosing && !VOID_TAGS.has(tag)) {
      stack.push(node);
    }
  }

  return root;
}

export function getTextContent(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value;
  if (!node.children) return '';
  return node.children.map(getTextContent).join('');
}

export function getTrimmedText(node) {
  return getTextContent(node).replace(/\s+/g, ' ').trim();
}

function escapeAttr(val) {
  return String(val).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

export function serializeNode(node) {
  if (!node) return '';
  if (node.type === 'text') return node.rawValue ?? node.value;
  if (node.type === 'root') return node.children.map(serializeNode).join('');

  const attrPairs = Object.entries(node.attrs || {})
    .map(([k, v]) => (v === '' ? k : `${k}="${escapeAttr(v)}"`))
    .join(' ');
  const open = attrPairs ? `<${node.tag} ${attrPairs}>` : `<${node.tag}>`;
  if (VOID_TAGS.has(node.tag)) return open;
  const inner = (node.children || []).map(serializeNode).join('');
  return `${open}${inner}</${node.tag}>`;
}

export function getInnerHtml(node) {
  if (!node || !node.children) return '';
  return node.children.map(serializeNode).join('').trim();
}

export function findFirst(node, predicate) {
  if (!node) return null;
  if (node.type === 'element' && predicate(node)) return node;
  for (const child of node.children || []) {
    const found = findFirst(child, predicate);
    if (found) return found;
  }
  return null;
}

export function findAll(node, predicate, out = []) {
  if (!node) return out;
  if (node.type === 'element' && predicate(node)) out.push(node);
  for (const child of node.children || []) {
    findAll(child, predicate, out);
  }
  return out;
}

export function getClasses(node) {
  const cls = node?.attrs?.class || '';
  return cls.split(/\s+/).map((c) => c.trim()).filter(Boolean);
}
