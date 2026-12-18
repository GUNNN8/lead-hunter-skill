#!/usr/bin/env node
/**
 * Install/sync skills/lead-hunter into local desktop Agent skill directories.
 * Supports WorkBuddy, Antigravity, standard ~/.agents/skills, and Claude Code/Cowork.
 * Zero third-party dependencies.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const SOURCE_SKILL_DIR = path.join(REPO_ROOT, 'skills', 'lead-hunter');
const HOME = os.homedir();

const TARGET_MAP = {
  dsh: {
    label: 'DeepSeek Harness (dsh)',
    parentCheck: path.join(HOME, '.dsh'),
    dest: path.join(HOME, '.dsh', 'skills', 'lead-hunter'),
  },
  workbuddy: {
    label: 'WorkBuddy',
    parentCheck: path.join(HOME, '.workbuddy'),
    dest: path.join(HOME, '.workbuddy', 'skills', 'lead-hunter'),
  },
  antigravity: {
    label: 'Antigravity',
    parentCheck: path.join(HOME, '.gemini', 'config'),
    dest: path.join(HOME, '.gemini', 'config', 'skills', 'lead-hunter'),
  },
  agents: {
    label: 'Generic Agents (~/.agents)',
    parentCheck: path.join(HOME, '.agents'),
    dest: path.join(HOME, '.agents', 'skills', 'lead-hunter'),
  },
  claude: {
    label: 'Claude Code / Cowork',
    parentCheck: path.join(HOME, '.claude'),
    dest: path.join(HOME, '.claude', 'skills', 'lead-hunter'),
  },
};

function parseTargets(argv) {
  const idx = argv.indexOf('--targets');
  if (idx === -1 || !argv[idx + 1] || argv[idx + 1] === 'auto') {
    return Object.entries(TARGET_MAP)
      .filter(([, cfg]) => fs.existsSync(cfg.parentCheck))
      .map(([name]) => name);
  }
  const raw = argv[idx + 1].trim().toLowerCase();
  if (raw === 'all') return Object.keys(TARGET_MAP);
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => Boolean(TARGET_MAP[s]));
}

function copySkillClean(src, dest) {
  if (fs.existsSync(dest)) {
    fs.rmSync(dest, { recursive: true, force: true });
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

if (!fs.existsSync(path.join(SOURCE_SKILL_DIR, 'SKILL.md'))) {
  console.error(`[install-local] 找不到源技能目录: ${SOURCE_SKILL_DIR}`);
  process.exit(1);
}

const targets = parseTargets(process.argv.slice(2));
if (targets.length === 0) {
  console.log('[install-local] 未检测到已安装的宿主目录，可用 --targets dsh,workbuddy,antigravity,agents,claude 手动指定。');
  process.exit(0);
}

const installed = [];
for (const key of targets) {
  const cfg = TARGET_MAP[key];
  copySkillClean(SOURCE_SKILL_DIR, cfg.dest);
  installed.push({ target: key, label: cfg.label, path: cfg.dest });
}

console.log(JSON.stringify({ source: SOURCE_SKILL_DIR, installed }, null, 2));
