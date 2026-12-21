/**
 * Resolves computed desktop/tablet/mobile styles for every DOM element by
 * cascading stylesheet rules, inline styles, CSS variables, and utility classes.
 */

import { getClasses } from './html-parser.js';
import { parseDeclarations, normalizeDeclarations } from './css-parser.js';

const INHERITED_PROPS = new Set([
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'letter-spacing',
  'text-align',
  'text-transform',
]);

function matchesSimpleSelector(node, simpleSel) {
  if (!node || node.type !== 'element') return false;
  if (simpleSel === '*') return true;

  let rest = simpleSel.trim();
  // Remove attribute selectors for simple matching or check them
  const attrMatches = [...rest.matchAll(/\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]+)["']?)?\]/g)];
  for (const m of attrMatches) {
    const [, attrName, attrVal] = m;
    if (!(attrName in (node.attrs || {}))) return false;
    if (attrVal !== undefined && node.attrs[attrName] !== attrVal) return false;
  }
  rest = rest.replace(/\[[^\]]+\]/g, '');

  // ID check
  const idMatch = rest.match(/#([a-zA-Z0-9_-]+)/);
  if (idMatch) {
    if ((node.attrs?.id || '') !== idMatch[1]) return false;
    rest = rest.replace(/#[a-zA-Z0-9_-]+/g, '');
  }

  // Class checks
  const classMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
  if (classMatches.length > 0) {
    const nodeClasses = new Set(getClasses(node));
    for (const cls of classMatches) {
      if (!nodeClasses.has(cls)) return false;
    }
    rest = rest.replace(/\.[a-zA-Z0-9_-]+/g, '');
  }

  // Tag check
  const tagPart = rest.trim().toLowerCase();
  if (tagPart && tagPart !== '*' && node.tag !== tagPart) {
    return false;
  }

  return true;
}

function matchesSelector(node, selector) {
  // Normalize combinators: "a > b" or "a b"
  const tokens = selector
    .replace(/\s*>\s*/g, ' > ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) return false;

  let idx = tokens.length - 1;
  if (!matchesSimpleSelector(node, tokens[idx])) return false;
  idx--;

  let current = node;
  while (idx >= 0) {
    if (tokens[idx] === '>') {
      idx--;
      if (idx < 0) return false;
      current = current.parent;
      if (!current || current.type !== 'element' || !matchesSimpleSelector(current, tokens[idx])) {
        return false;
      }
      idx--;
    } else {
      // Descendant combinator
      let ancestor = current.parent;
      let matched = false;
      while (ancestor && ancestor.type === 'element') {
        if (matchesSimpleSelector(ancestor, tokens[idx])) {
          current = ancestor;
          matched = true;
          break;
        }
        ancestor = ancestor.parent;
      }
      if (!matched) return false;
      idx--;
    }
  }

  return true;
}

/**
 * Lightweight fallback for common Tailwind / utility classes so Tailwind HTML
 * converts cleanly even without a compiled stylesheet.
 */
function inferUtilityStyles(node) {
  const styles = {};
  const classes = getClasses(node);
  if (classes.length === 0) return styles;

  for (const cls of classes) {
    if (cls === 'flex') styles.display = 'flex';
    else if (cls === 'grid') styles.display = 'grid';
    else if (cls === 'flex-col') styles['flex-direction'] = 'column';
    else if (cls === 'flex-row') styles['flex-direction'] = 'row';
    else if (cls === 'flex-wrap') styles['flex-wrap'] = 'wrap';
    else if (cls === 'items-center') styles['align-items'] = 'center';
    else if (cls === 'items-start') styles['align-items'] = 'flex-start';
    else if (cls === 'items-end') styles['align-items'] = 'flex-end';
    else if (cls === 'justify-center') styles['justify-content'] = 'center';
    else if (cls === 'justify-between') styles['justify-content'] = 'space-between';
    else if (cls === 'justify-end') styles['justify-content'] = 'flex-end';
    else if (cls === 'text-center') styles['text-align'] = 'center';
    else if (cls === 'text-left') styles['text-align'] = 'left';
    else if (cls === 'text-right') styles['text-align'] = 'right';
    else if (cls === 'font-bold') styles['font-weight'] = '700';
    else if (cls === 'font-semibold') styles['font-weight'] = '600';
    else if (cls === 'font-medium') styles['font-weight'] = '500';
    else if (cls === 'uppercase') styles['text-transform'] = 'uppercase';
    else if (cls === 'w-full') styles.width = '100%';
    else if (cls === 'rounded-full') styles['border-radius'] = '9999px';
    else if (cls === 'rounded-xl') styles['border-radius'] = '12px';
    else if (cls === 'rounded-lg') styles['border-radius'] = '8px';
    else if (cls === 'rounded-md') styles['border-radius'] = '6px';
    else if (/^grid-cols-(\d+)$/.test(cls)) {
      const n = cls.match(/^grid-cols-(\d+)$/)[1];
      styles['grid-template-columns'] = `repeat(${n}, 1fr)`;
    } else if (/^gap-(\d+)$/.test(cls)) {
      const n = parseInt(cls.match(/^gap-(\d+)$/)[1], 10);
      styles.gap = `${n * 4}px`;
    } else if (/^p-(\d+)$/.test(cls)) {
      const n = parseInt(cls.match(/^p-(\d+)$/)[1], 10);
      styles.padding = `${n * 4}px`;
    } else if (/^px-(\d+)$/.test(cls)) {
      const n = parseInt(cls.match(/^px-(\d+)$/)[1], 10);
      styles['padding-left'] = `${n * 4}px`;
      styles['padding-right'] = `${n * 4}px`;
    } else if (/^py-(\d+)$/.test(cls)) {
      const n = parseInt(cls.match(/^py-(\d+)$/)[1], 10);
      styles['padding-top'] = `${n * 4}px`;
      styles['padding-bottom'] = `${n * 4}px`;
    }
  }

  return styles;
}

export function resolveStylesForTree(root, stylesheet) {
  const { rules = [], cssVars = {} } = stylesheet || {};

  const rulesByBp = {
    desktop: rules.filter((r) => r.breakpoint === 'desktop'),
    tablet: rules.filter((r) => r.breakpoint === 'tablet'),
    mobile: rules.filter((r) => r.breakpoint === 'mobile'),
  };

  function computeForNode(node, parentInherited) {
    if (node.type !== 'element') return;

    const computed = { desktop: {}, tablet: {}, mobile: {} };

    // 1. Utility class defaults (lowest priority)
    const utilityDecls = normalizeDeclarations(inferUtilityStyles(node), cssVars);
    Object.assign(computed.desktop, utilityDecls);

    // 2. Stylesheet rules per breakpoint sorted by specificity then source order
    for (const bp of ['desktop', 'tablet', 'mobile']) {
      const matched = rulesByBp[bp]
        .filter((r) => matchesSelector(node, r.selector))
        .sort((a, b) => a.specificity - b.specificity || a.order - b.order);

      for (const rule of matched) {
        Object.assign(computed[bp], normalizeDeclarations(rule.declarations, cssVars));
      }
    }

    // 3. Inline style="" (highest priority for desktop)
    if (node.attrs?.style) {
      const inlineRaw = parseDeclarations(node.attrs.style);
      Object.assign(computed.desktop, normalizeDeclarations(inlineRaw, cssVars));
    }

    // 4. Inherit typography/color from parent if not explicitly set
    const nextInherited = { ...parentInherited };
    for (const prop of INHERITED_PROPS) {
      if (computed.desktop[prop] !== undefined) {
        nextInherited[prop] = computed.desktop[prop];
      } else if (parentInherited[prop] !== undefined) {
        computed.desktop[prop] = parentInherited[prop];
      }
    }

    node.styles = computed;
    node.ownStyles = {
      desktop: (() => {
        const own = {};
        // Recompute without inherited properties for container-level layout decisions
        Object.assign(own, utilityDecls);
        const matched = rulesByBp.desktop
          .filter((r) => matchesSelector(node, r.selector))
          .sort((a, b) => a.specificity - b.specificity || a.order - b.order);
        for (const rule of matched) {
          Object.assign(own, normalizeDeclarations(rule.declarations, cssVars));
        }
        if (node.attrs?.style) {
          Object.assign(own, normalizeDeclarations(parseDeclarations(node.attrs.style), cssVars));
        }
        return own;
      })(),
      tablet: computed.tablet,
      mobile: computed.mobile,
    };

    for (const child of node.children || []) {
      computeForNode(child, nextInherited);
    }
  }

  for (const child of root.children || []) {
    computeForNode(child, {});
  }
}
