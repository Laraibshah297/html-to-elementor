import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertHtmlToElementor } from '../src/index.js';
import { collectDocumentCss } from '../src/stylesheet-loader.js';
import { parseHtml } from '../src/html-parser.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.join(__dirname, 'fixtures', 'linked');
const html = fs.readFileSync(path.join(fixtureDir, 'page.html'), 'utf8');

function widgets(elements, out = []) {
  for (const el of elements || []) {
    if (el.elType === 'widget') out.push(el);
    widgets(el.elements, out);
  }
  return out;
}

test('styles from <link rel="stylesheet"> and nested @import are applied', () => {
  const { template, validation, warnings } = convertHtmlToElementor(html, { baseDir: fixtureDir });
  assert.equal(validation.valid, true, validation.errors.join(', '));
  const w = widgets(template.content);
  const h1 = w.find((x) => x.widgetType === 'heading');
  const p = w.find((x) => x.widgetType === 'text-editor');
  assert.equal(h1.settings.title_color, '#ff0000');
  assert.equal(h1.settings.typography_font_size.size, 48);
  assert.equal(h1.settings.typography_font_size_mobile.size, 28, '@import with media query keeps its breakpoint');
  assert.equal(p.settings.text_color, '#00aa00', 'CSS variables from an imported file resolve');
  assert.ok(warnings.some((m) => m.includes('missing.css')), 'missing file is reported');
  assert.ok(warnings.some((m) => m.includes('https://fonts.example.com')), 'remote file is reported');
});

test('print-only stylesheets do not override screen styles', () => {
  const { template } = convertHtmlToElementor(html, { baseDir: fixtureDir });
  const h1 = widgets(template.content).find((x) => x.widgetType === 'heading');
  assert.equal(h1.settings.title_color, '#ff0000');
});

test('without baseDir linked files are not read but a warning is returned', () => {
  const { warnings } = convertHtmlToElementor(html);
  assert.ok(warnings.length >= 1);
  assert.ok(warnings.some((m) => m.includes('css/style.css')));
});

test('inline <style> keeps working with no warnings', () => {
  const { css, warnings } = collectDocumentCss(parseHtml('<style>.a{color:red}</style><p class="a">x</p>'));
  assert.match(css, /\.a\{color:red\}/);
  assert.deepEqual(warnings, []);
});

test('import cycles terminate', () => {
  const { css } = collectDocumentCss(parseHtml('<link rel="stylesheet" href="css/base.css">'), { baseDir: fixtureDir });
  assert.match(css, /--brand/);
});
