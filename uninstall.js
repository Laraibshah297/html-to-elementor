#!/usr/bin/env node
/**
 * Uninstaller for Claude Code, OpenAI Codex, and Google Antigravity.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = os.homedir();

const DIRS = [
  path.join(home, '.claude', 'skills', 'html-to-elementor'),
  path.join(home, '.codex', 'skills', 'html-to-elementor'),
  path.join(home, '.agents', 'skills', 'html-to-elementor'),
  path.join(home, '.gemini', 'config', 'skills', 'html-to-elementor'),
];

for (const dir of DIRS) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`Removed: ${dir}`);
  }
}

console.log('Uninstall complete.');
