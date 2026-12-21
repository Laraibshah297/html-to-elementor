/**
 * Zero-dependency CSS parser with :root CSS variables, @media breakpoint detection,
 * selector specificity calculation, and shorthand property expansion.
 */

export function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

export function parseDeclarations(declBlock) {
  const decls = {};
  if (!declBlock) return decls;

  // Split by ';' while respecting parentheses (e.g., data URIs or rgb())
  const parts = [];
  let current = '';
  let depth = 0;
  let inQuote = null;

  for (let i = 0; i < declBlock.length; i++) {
    const ch = declBlock[i];
    if (inQuote) {
      current += ch;
      if (ch === inQuote && declBlock[i - 1] !== '\\') inQuote = null;
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
      current += ch;
    } else if (ch === '(') {
      depth++;
      current += ch;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if (ch === ';' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());

  for (const part of parts) {
    const colon = part.indexOf(':');
    if (colon === -1) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    let val = part.slice(colon + 1).trim();
    val = val.replace(/\s*!important\s*$/i, '').trim();
    if (prop && val !== '') {
      decls[prop] = val;
    }
  }

  return decls;
}

function classifyMediaQuery(query) {
  const q = query.toLowerCase();
  const maxMatch = q.match(/max-width\s*:\s*(\d+(?:\.\d+)?)px/);
  if (maxMatch) {
    const px = parseFloat(maxMatch[1]);
    if (px <= 767) return 'mobile';
    if (px <= 1024) return 'tablet';
  }
  return null;
}

export function computeSpecificity(selector) {
  let clean = selector
    .replace(/:not\(([^)]*)\)/g, ' $1 ')
    .replace(/::[a-zA-Z-]+/g, '')
    .replace(/:[a-zA-Z-]+(\([^)]*\))?/g, '');

  const ids = (clean.match(/#[a-zA-Z0-9_-]+/g) || []).length;
  clean = clean.replace(/#[a-zA-Z0-9_-]+/g, '');

  const classes = (clean.match(/\.[a-zA-Z0-9_-]+/g) || []).length;
  const attrs = (clean.match(/\[[^\]]+\]/g) || []).length;
  clean = clean.replace(/\.[a-zA-Z0-9_-]+/g, '').replace(/\[[^\]]+\]/g, '');

  const tags = (clean.match(/\b[a-zA-Z][a-zA-Z0-9-]*\b/g) || []).length;

  return ids * 10000 + (classes + attrs) * 100 + tags;
}

function parseBlockRules(css, breakpoint, rules, cssVars, orderRef) {
  const len = css.length;
  let i = 0;

  while (i < len) {
    while (i < len && /\s/.test(css[i])) i++;
    if (i >= len) break;

    if (css[i] === '@') {
      const braceIdx = css.indexOf('{', i);
      const semiIdx = css.indexOf(';', i);
      if (semiIdx !== -1 && (braceIdx === -1 || semiIdx < braceIdx)) {
        // @import, @charset, etc.
        i = semiIdx + 1;
        continue;
      }
      if (braceIdx === -1) break;

      const atHeader = css.slice(i, braceIdx).trim();
      let depth = 1;
      let j = braceIdx + 1;
      while (j < len && depth > 0) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}') depth--;
        j++;
      }
      const innerCss = css.slice(braceIdx + 1, j - 1);

      if (/^@media\b/i.test(atHeader)) {
        const bp = classifyMediaQuery(atHeader);
        if (bp) {
          parseBlockRules(innerCss, bp, rules, cssVars, orderRef);
        }
      }
      i = j;
      continue;
    }

    const braceIdx = css.indexOf('{', i);
    if (braceIdx === -1) break;

    const selectorText = css.slice(i, braceIdx).trim();
    let depth = 1;
    let j = braceIdx + 1;
    while (j < len && depth > 0) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      j++;
    }
    const declText = css.slice(braceIdx + 1, j - 1);
    const declarations = parseDeclarations(declText);

    const selectors = selectorText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sel of selectors) {
      // Skip pseudo-state rules like :hover, :focus, ::before, ::after
      if (/:(hover|focus|active|visited|before|after|placeholder)|::/i.test(sel)) {
        continue;
      }

      if ((sel === ':root' || sel === 'html' || sel === 'body') && breakpoint === 'desktop') {
        for (const [k, v] of Object.entries(declarations)) {
          if (k.startsWith('--')) cssVars[k] = v;
        }
      }

      rules.push({
        selector: sel,
        specificity: computeSpecificity(sel),
        order: orderRef.count++,
        breakpoint,
        declarations,
      });
    }

    i = j;
  }
}

export function parseStylesheet(cssText) {
  const clean = stripCssComments(cssText || '');
  const rules = [];
  const cssVars = {};
  const orderRef = { count: 0 };

  parseBlockRules(clean, 'desktop', rules, cssVars, orderRef);

  return { rules, cssVars };
}

export function resolveCssVars(value, cssVars, depth = 0) {
  if (!value || typeof value !== 'string' || !value.includes('var(') || depth > 6) {
    return value;
  }

  return value.replace(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g, (match, name, fallback) => {
    const resolved = cssVars[name];
    if (resolved !== undefined) {
      return resolveCssVars(resolved, cssVars, depth + 1);
    }
    if (fallback !== undefined) {
      return resolveCssVars(fallback.trim(), cssVars, depth + 1);
    }
    return match;
  });
}

export function expandBoxShorthand(value) {
  const parts = String(value).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return [parts[0], parts[0], parts[0], parts[0]];
  if (parts.length === 2) return [parts[0], parts[1], parts[0], parts[1]];
  if (parts.length === 3) return [parts[0], parts[1], parts[2], parts[1]];
  if (parts.length >= 4) return [parts[0], parts[1], parts[2], parts[3]];
  return null;
}

export function normalizeDeclarations(rawDecls, cssVars = {}) {
  const out = {};

  for (const [prop, rawVal] of Object.entries(rawDecls)) {
    if (prop.startsWith('--')) continue;
    const val = resolveCssVars(rawVal, cssVars);

    if (prop === 'padding' || prop === 'margin') {
      const box = expandBoxShorthand(val);
      if (box) {
        out[`${prop}-top`] = box[0];
        out[`${prop}-right`] = box[1];
        out[`${prop}-bottom`] = box[2];
        out[`${prop}-left`] = box[3];
      }
      continue;
    }

    if (prop === 'border-radius') {
      const box = expandBoxShorthand(val.split('/')[0]);
      if (box) {
        out['border-top-left-radius'] = box[0];
        out['border-top-right-radius'] = box[1];
        out['border-bottom-right-radius'] = box[2];
        out['border-bottom-left-radius'] = box[3];
      }
      continue;
    }

    if (prop === 'border') {
      if (val === 'none' || val === '0') {
        out['border-style'] = 'none';
      } else {
        const widthMatch = val.match(/(\d+(?:\.\d+)?(?:px|em|rem))/);
        const styleMatch = val.match(/\b(solid|dashed|dotted|double|groove|ridge)\b/i);
        const colorMatch = val.match(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|\b[a-zA-Z]+\b)(?!.*\b(solid|dashed|dotted|double)\b)/i);
        if (widthMatch) out['border-width'] = widthMatch[1];
        if (styleMatch) out['border-style'] = styleMatch[1].toLowerCase();
        if (colorMatch && !['solid', 'dashed', 'dotted', 'double', 'none'].includes(colorMatch[1].toLowerCase())) {
          out['border-color'] = colorMatch[1];
        }
      }
      continue;
    }

    if (prop === 'background') {
      if (/gradient\(/i.test(val)) {
        out['background-image'] = val;
      } else if (/url\(/i.test(val)) {
        out['background-image'] = val;
        const colorBefore = val.match(/^(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))/);
        if (colorBefore) out['background-color'] = colorBefore[1];
      } else if (val !== 'none' && val !== 'transparent') {
        out['background-color'] = val;
      }
      continue;
    }

    out[prop] = val;
  }

  return out;
}
