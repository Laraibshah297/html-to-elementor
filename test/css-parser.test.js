import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseStylesheet,
  parseDeclarations,
  resolveCssVars,
  computeSpecificity,
  expandBoxShorthand,
  stripCssComments,
} from '../src/css-parser.js';

test('@media max-width queries map to tablet and mobile breakpoints', () => {
  const { rules } = parseStylesheet(`
    .a { color: red; }
    @media (max-width: 1024px) { .a { color: green; } }
    @media (max-width: 767px) { .a { color: blue; } }
    @media (min-width: 1200px) { .a { color: black; } }
  `);
  const bps = rules.filter((r) => r.selector === '.a').map((r) => [r.breakpoint, r.declarations.color]);
  assert.deepEqual(bps, [['desktop', 'red'], ['tablet', 'green'], ['mobile', 'blue']]);
});

test('nested at-rules (@supports, @keyframes) do not leak rules or break parsing', () => {
  const { rules } = parseStylesheet(`
    @keyframes spin { from { opacity: 0 } to { opacity: 1 } }
    @supports (display: grid) { .g { display: grid; } }
    .after { color: red; }
  `);
  assert.ok(rules.some((r) => r.selector === '.after'));
  assert.ok(!rules.some((r) => r.selector === 'from' || r.selector === 'to'));
});

test('CSS variables on :root are collected and resolved, with fallbacks', () => {
  const { cssVars } = parseStylesheet(':root { --c: #123456; --alias: var(--c); }');
  assert.equal(resolveCssVars('var(--alias)', cssVars), '#123456');
  assert.equal(resolveCssVars('var(--missing, 10px)', cssVars), '10px');
});

test('pseudo-state selectors are skipped and comments stripped', () => {
  const { rules } = parseStylesheet('/* x { color: red } */ .b:hover { color: red } .b { color: blue }');
  assert.deepEqual(rules.map((r) => r.selector), ['.b']);
  assert.equal(stripCssComments('a/* c */b'), 'ab');
});

test('@import / @charset statements are skipped by the parser itself', () => {
  const { rules } = parseStylesheet('@charset "utf-8"; @import url(x.css); .c { color: red }');
  assert.deepEqual(rules.map((r) => r.selector), ['.c']);
});

test('declarations, specificity and box shorthand', () => {
  const d = parseDeclarations('color: red; background: url("a;b.png"); margin:0');
  assert.equal(d.color, 'red');
  assert.ok(computeSpecificity('#id .x p') > computeSpecificity('.x .y p'));
  assert.deepEqual(expandBoxShorthand('1px 2px'), ['1px', '2px', '1px', '2px']);
});
