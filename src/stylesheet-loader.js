/**
 * Collects CSS from a parsed HTML document in document order:
 * inline <style> blocks, <link rel="stylesheet"> files and @import rules.
 *
 * Local files are read only when a base directory is given (the CLI passes the
 * input file's folder). Remote, missing or unreadable stylesheets are skipped
 * and reported as warnings instead of being dropped silently.
 */

import fs from 'node:fs';
import path from 'node:path';
import { findAll } from './html-parser.js';

const MAX_IMPORT_DEPTH = 10;
const REMOTE_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

function isStylesheetLink(node) {
  if (node.tag !== 'link') return false;
  const rel = String(node.attrs?.rel || '').toLowerCase().split(/\s+/);
  return rel.includes('stylesheet') && !rel.includes('alternate');
}

function stripQueryAndHash(href) {
  return href.replace(/[?#].*$/, '');
}

function wrapMedia(css, media) {
  const m = (media || '').trim().toLowerCase();
  // No condition, or a plain media type that includes screens: apply as-is.
  const hasCondition = /\(/.test(m);
  if (!m || (!hasCondition && /\b(?:all|screen)\b/.test(m))) return css;
  // Print-only / speech-only sheets never affect the editable layout.
  if (!hasCondition) return '';
  return `@media ${m} {\n${css}\n}`;
}

/**
 * Resolve a stylesheet reference relative to fromDir and read it.
 * Returns the CSS text or null (with a warning pushed).
 */
function readLocalCss(href, fromDir, ctx, depth = 0) {
  const ref = String(href || '').trim();
  if (!ref) return null;
  if (REMOTE_RE.test(ref)) {
    ctx.warnings.push(`Skipped remote stylesheet "${ref}" (only local CSS files are read); its styles are not in the output.`);
    return null;
  }
  if (!fromDir) {
    ctx.warnings.push(`Skipped stylesheet "${ref}": no base directory to resolve it from; its styles are not in the output.`);
    return null;
  }
  let decoded = stripQueryAndHash(ref);
  try { decoded = decodeURIComponent(decoded); } catch { /* keep raw */ }
  const filePath = decoded.startsWith('/')
    ? path.join(ctx.rootDir || fromDir, decoded)
    : path.resolve(fromDir, decoded);

  if (ctx.seen.has(filePath)) return '';
  let text;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) throw new Error('not a file');
    text = fs.readFileSync(filePath, 'utf8');
  } catch {
    ctx.warnings.push(`Stylesheet not found or unreadable: "${ref}" (looked for ${filePath}); its styles are not in the output.`);
    return null;
  }
  ctx.seen.add(filePath);
  return inlineImports(text, path.dirname(filePath), ctx, depth + 1);
}

// @import url("a.css") screen;  @import 'a.css';  @import url(a.css);
const IMPORT_RE = /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)\s*([^;]*);/gi;

export function inlineImports(css, fromDir, ctx, depth = 0) {
  if (!css || !/@import/i.test(css)) return css || '';
  if (depth > MAX_IMPORT_DEPTH) {
    ctx.warnings.push('Stopped following @import rules after 10 levels.');
    return css.replace(IMPORT_RE, '');
  }
  return css.replace(IMPORT_RE, (_m, _q1, urlRef, _q2, strRef, media) => {
    const ref = urlRef || strRef;
    const loaded = readLocalCss(ref, fromDir, ctx, depth);
    if (loaded === null) return '';
    return wrapMedia(loaded, media);
  });
}

/**
 * @param {object} dom parsed document
 * @param {object} [opts]
 * @param {string} [opts.baseDir] folder of the HTML file, for relative hrefs
 * @param {string} [opts.rootDir] folder used for root-relative hrefs ("/css/a.css"); defaults to baseDir
 * @returns {{ css: string, warnings: string[] }}
 */
export function collectDocumentCss(dom, opts = {}) {
  const baseDir = opts.baseDir ? path.resolve(opts.baseDir) : null;
  const ctx = {
    warnings: [],
    seen: new Set(),
    rootDir: opts.rootDir ? path.resolve(opts.rootDir) : baseDir,
  };

  const nodes = findAll(dom, (n) => n.tag === 'style' || isStylesheetLink(n));
  const parts = [];
  for (const node of nodes) {
    if (node.tag === 'style') {
      const text = (node.children || []).map((c) => c.value || '').join('');
      parts.push(wrapMedia(inlineImports(text, baseDir, ctx), node.attrs?.media));
    } else {
      const loaded = readLocalCss(node.attrs?.href, baseDir, ctx);
      if (loaded !== null) parts.push(wrapMedia(loaded, node.attrs?.media));
    }
  }
  return { css: parts.join('\n'), warnings: ctx.warnings };
}
