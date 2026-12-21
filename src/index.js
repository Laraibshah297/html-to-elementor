/**
 * Main entry point for html-to-elementor conversion.
 */

import { parseHtml, findFirst, findAll, getTrimmedText } from './html-parser.js';
import { parseStylesheet } from './css-parser.js';
import { resolveStylesForTree } from './style-resolver.js';
import { buildElementorTemplate } from './elementor-builder.js';
import { validateElementorJson } from './validator.js';

export function convertHtmlToElementor(htmlString, options = {}) {
  if (typeof htmlString !== 'string' || !htmlString.trim()) {
    throw new Error('Input HTML string is empty.');
  }

  const dom = parseHtml(htmlString);

  // Extract page title from <title> if not provided
  const titleNode = findFirst(dom, (n) => n.tag === 'title');
  const detectedTitle = titleNode ? getTrimmedText(titleNode) : '';
  const title = options.title || detectedTitle || 'Imported HTML Page';

  // Extract all <style> blocks in document order
  const styleNodes = findAll(dom, (n) => n.tag === 'style');
  const combinedCss = styleNodes
    .map((s) => (s.children || []).map((c) => c.value || '').join(''))
    .join('\n');

  const stylesheet = parseStylesheet(combinedCss);
  resolveStylesForTree(dom, stylesheet);

  // Use <body> if present, otherwise use root fragment
  const bodyNode = findFirst(dom, (n) => n.tag === 'body') || dom;

  const template = buildElementorTemplate(bodyNode, {
    title,
    type: options.type || 'page',
  });

  const validation = validateElementorJson(template);

  return {
    template,
    validation,
  };
}

export { validateElementorJson };
