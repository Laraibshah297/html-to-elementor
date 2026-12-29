#!/usr/bin/env node
/**
 * CLI for html-to-elementor
 * Usage:
 *   html-to-elementor convert <input.html> [-o <output.json>] [--title "Page Title"] [--type page|section]
 *   html-to-elementor validate <template.json>
 */

import fs from 'node:fs';
import path from 'node:path';
import { convertHtmlToElementor, validateElementorJson } from '../src/index.js';

function printHelp() {
  console.log(`
html-to-elementor — Convert HTML files into editable Elementor Flexbox Container JSON templates.

Usage:
  html-to-elementor convert <input.html> [options]
  html-to-elementor validate <template.json>

Options:
  -o, --output <path>   Output JSON path (default: <input-name>.elementor.json)
  -t, --title <title>   Template title (default: HTML <title> or filename)
  --type <type>         Elementor template type: page | section | container (default: page)
  --pretty              Pretty-print JSON output (default: true)
  --minify              Minify JSON output
  -h, --help            Show this help message
`);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const positional = [];
  const flags = {
    output: null,
    title: null,
    type: 'page',
    minify: false,
    help: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-h' || arg === '--help') {
      flags.help = true;
    } else if (arg === '-o' || arg === '--output') {
      flags.output = args[++i];
    } else if (arg === '-t' || arg === '--title') {
      flags.title = args[++i];
    } else if (arg === '--type') {
      flags.type = args[++i];
    } else if (arg === '--minify') {
      flags.minify = true;
    } else if (arg === '--pretty') {
      flags.minify = false;
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    }
  }

  return { positional, flags };
}

function main() {
  const { positional, flags } = parseArgs(process.argv);

  if (flags.help || positional.length === 0) {
    printHelp();
    process.exit(flags.help ? 0 : 1);
  }

  const command = positional[0];

  if (command === 'validate') {
    const filePath = positional[1];
    if (!filePath) {
      console.error('Error: Please provide a JSON file to validate.');
      process.exit(1);
    }
    const raw = fs.readFileSync(path.resolve(filePath), 'utf8');
    const json = JSON.parse(raw);
    const result = validateElementorJson(json);
    if (result.valid) {
      console.log('VALID Elementor template.');
      console.log(`Containers: ${result.stats.containers}, Widgets: ${result.stats.widgets}`);
      console.log('Widget breakdown:', JSON.stringify(result.stats.widgetTypes));
      process.exit(0);
    } else {
      console.error('INVALID Elementor template:');
      for (const err of result.errors) console.error(`  - ${err}`);
      process.exit(1);
    }
  }

  // Allow both `convert <file.html>` and direct `<file.html>`
  const inputFile = command === 'convert' ? positional[1] : positional[0];
  if (!inputFile) {
    console.error('Error: Please provide an input HTML file.');
    process.exit(1);
  }

  const resolvedInput = path.resolve(inputFile);
  if (!fs.existsSync(resolvedInput)) {
    console.error(`Error: File not found: ${resolvedInput}`);
    process.exit(1);
  }

  const html = fs.readFileSync(resolvedInput, 'utf8');
  const baseName = path.basename(resolvedInput, path.extname(resolvedInput));
  const outputPath = flags.output
    ? path.resolve(flags.output)
    : path.join(path.dirname(resolvedInput), `${baseName}.elementor.json`);

  const { template, validation, warnings } = convertHtmlToElementor(html, {
    title: flags.title || undefined,
    type: flags.type || 'page',
    baseDir: path.dirname(resolvedInput),
  });

  for (const w of warnings || []) console.warn(`Warning: ${w}`);

  if (!validation.valid) {
    console.error('Conversion produced validation warnings/errors:');
    for (const err of validation.errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  const jsonStr = flags.minify
    ? JSON.stringify(template)
    : JSON.stringify(template, null, 2);

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, jsonStr, 'utf8');

  console.log(`Converted successfully!`);
  console.log(`Input:      ${resolvedInput}`);
  console.log(`Output:     ${outputPath}`);
  console.log(`Title:      ${template.title}`);
  console.log(`Containers: ${validation.stats.containers}`);
  console.log(`Widgets:    ${validation.stats.widgets} (${Object.entries(validation.stats.widgetTypes).map(([k, v]) => `${k}: ${v}`).join(', ')})`);
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
