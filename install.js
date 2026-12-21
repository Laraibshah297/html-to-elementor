#!/usr/bin/env node
/**
 * One-command installer for Claude Code, OpenAI Codex, and Google Antigravity.
 *
 * Usage:
 *   node install.js                    # Installs for Claude Code, Codex, and Antigravity
 *   node install.js --target claude    # Claude Code only
 *   node install.js --target codex     # Codex only
 *   node install.js --target antigravity # Antigravity only
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const home = os.homedir();
const cliPath = path.resolve(__dirname, 'bin', 'cli.js').replace(/\\/g, '/');
const templateSkillPath = path.resolve(__dirname, 'skills', 'html-to-elementor', 'SKILL.md');

const TARGETS = {
  claude: [
    path.join(home, '.claude', 'skills', 'html-to-elementor', 'SKILL.md'),
  ],
  codex: [
    path.join(home, '.codex', 'skills', 'html-to-elementor', 'SKILL.md'),
    path.join(home, '.agents', 'skills', 'html-to-elementor', 'SKILL.md'),
  ],
  antigravity: [
    path.join(home, '.gemini', 'config', 'skills', 'html-to-elementor', 'SKILL.md'),
  ],
};

function getTargetArg() {
  const idx = process.argv.indexOf('--target');
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].toLowerCase();
  }
  return 'all';
}

function main() {
  const target = getTargetArg();
  const selectedKeys = target === 'all' ? Object.keys(TARGETS) : [target];

  for (const key of selectedKeys) {
    if (!TARGETS[key]) {
      console.error(`Unknown target "${key}". Use: all, claude, codex, or antigravity.`);
      process.exit(1);
    }
  }

  const rawSkill = fs.readFileSync(templateSkillPath, 'utf8');
  const renderedSkill = rawSkill.replaceAll('{{CLI_PATH}}', cliPath);

  console.log('Installing html-to-elementor skill...\n');

  for (const key of selectedKeys) {
    for (const dest of TARGETS[key]) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, renderedSkill, 'utf8');
      console.log(`  [${key.padEnd(11)}] Installed -> ${dest}`);
    }
  }

  console.log(`\nCLI engine bound to: ${cliPath}`);
  console.log('\nDone! Now open a new chat in Claude Code, Codex, or Antigravity,');
  console.log('upload any .html file, and say "convert to elementor".');
}

main();
