import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertHtmlToElementor, validateElementorJson } from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const samplePath = path.resolve(__dirname, '..', 'examples', 'sample-landing.html');

function collectWidgets(elements, out = []) {
  for (const el of elements || []) {
    if (el.elType === 'widget') out.push(el);
    if (el.elements) collectWidgets(el.elements, out);
  }
  return out;
}

test('converts sample landing page into valid Elementor Flexbox Container JSON', () => {
  const html = fs.readFileSync(samplePath, 'utf8');
  const { template, validation } = convertHtmlToElementor(html);

  assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join(', ')}`);
  assert.equal(template.version, '0.4');
  assert.equal(template.type, 'page');
  assert.equal(template.title, 'NovaCloud — Modern SaaS Landing Page');
  assert.ok(template.content.length >= 4, 'Expected at least 4 top-level sections');

  const widgets = collectWidgets(template.content);
  const types = new Set(widgets.map((w) => w.widgetType));

  assert.ok(types.has('heading'), 'Should contain heading widgets');
  assert.ok(types.has('text-editor'), 'Should contain text-editor widgets');
  assert.ok(types.has('button'), 'Should contain button widgets');
  assert.ok(types.has('image'), 'Should contain image widget');
  assert.ok(types.has('icon-list'), 'Should contain icon-list widget');
  assert.ok(types.has('divider'), 'Should contain divider widget');

  // Verify hero h1 resolved styles & responsive mobile size
  const h1 = widgets.find((w) => w.widgetType === 'heading' && w.settings.header_size === 'h1');
  assert.ok(h1, 'Expected h1 heading widget');
  assert.equal(h1.settings.title, 'Ship Websites 10x Faster');
  assert.equal(h1.settings.title_color, '#ffffff');
  assert.equal(h1.settings.typography_font_size.size, 52);
  assert.equal(h1.settings.typography_font_size_mobile.size, 34);

  // Verify CSS variable resolution on primary button
  const primaryBtn = widgets.find((w) => w.widgetType === 'button' && w.settings.text === 'Get Started Free');
  assert.ok(primaryBtn, 'Expected primary button widget');
  assert.equal(primaryBtn.settings.background_color, '#6366f1');
  assert.equal(primaryBtn.settings.link.url, 'https://example.com/start');
  assert.equal(primaryBtn.settings.link.is_external, true);

  // Verify gradient background on hero section
  const heroContainer = template.content[0];
  assert.equal(heroContainer.settings.background_background, 'gradient');
  assert.equal(heroContainer.settings.background_color, '#0f172a');
  assert.equal(heroContainer.settings.background_color_b, '#1e1b4b');
});

test('supports Tailwind utility classes without inline styles', () => {
  const html = `
    <section class="flex flex-col items-center gap-6 p-8">
      <h2 class="text-center font-bold">Tailwind Section</h2>
      <div class="grid grid-cols-2 gap-4">
        <div class="p-4 rounded-lg"><p>Card One</p></div>
        <div class="p-4 rounded-lg"><p>Card Two</p></div>
      </div>
    </section>
  `;
  const { template, validation } = convertHtmlToElementor(html, { title: 'TW Test' });

  assert.equal(validation.valid, true);
  assert.equal(template.title, 'TW Test');
  assert.equal(template.content[0].settings.flex_direction, 'column');
  assert.equal(template.content[0].settings.flex_align_items, 'center');
  assert.equal(template.content[0].settings.flex_gap.size, 24);
});

test('preserves SVG and form as html fallback widgets without crashing', () => {
  const html = `
    <section>
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>
      <form action="/submit"><input type="email" name="email" /><button type="submit">Join</button></form>
    </section>
  `;
  const { template, validation } = convertHtmlToElementor(html);
  assert.equal(validation.valid, true);
  const widgets = collectWidgets(template.content);
  assert.equal(widgets.filter((w) => w.widgetType === 'html').length, 2);
});

test('validator catches malformed Elementor JSON', () => {
  const result = validateElementorJson({ title: '', type: 'invalid', version: '0.1', content: [] });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 3);
});
