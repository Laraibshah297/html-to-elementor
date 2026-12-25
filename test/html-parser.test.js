import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHtml, findFirst, findAll, getTrimmedText, decodeHtmlEntities } from '../src/html-parser.js';

test('unclosed tags still produce a usable tree', () => {
  const dom = parseHtml('<div><p>one<p>two</div><span>after');
  const ps = findAll(dom, (n) => n.tag === 'p');
  assert.equal(ps.length, 2);
  assert.equal(getTrimmedText(findFirst(dom, (n) => n.tag === 'span')), 'after');
});

test('stray closing tags and truncated input do not throw', () => {
  assert.doesNotThrow(() => parseHtml('</div></span><p>ok</p>'));
  assert.doesNotThrow(() => parseHtml('<div class="x'));
  assert.doesNotThrow(() => parseHtml('<!-- never closed'));
  const dom = parseHtml('</b><p>ok</p>');
  assert.equal(getTrimmedText(findFirst(dom, (n) => n.tag === 'p')), 'ok');
});

test('attributes with quotes containing > are parsed', () => {
  const dom = parseHtml('<a href="/x?a>b" data-x=\'1\' disabled>t</a>');
  const a = findFirst(dom, (n) => n.tag === 'a');
  assert.equal(a.attrs.href, '/x?a>b');
  assert.equal(a.attrs['data-x'], '1');
  assert.ok('disabled' in a.attrs);
});

test('void and raw-text elements', () => {
  const dom = parseHtml('<img src="a.png"><p>after</p><script>if (a < b) {}</script>');
  const img = findFirst(dom, (n) => n.tag === 'img');
  assert.equal(img.children.length, 0);
  const script = findFirst(dom, (n) => n.tag === 'script');
  assert.equal(script.children[0].value, 'if (a < b) {}');
});

test('entities decode, unknown entities are kept', () => {
  assert.equal(decodeHtmlEntities('&amp;&#65;&#x42;&unknown;'), '&AB&unknown;');
});
