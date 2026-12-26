#!/usr/bin/env node
/**
 * Install/sync all skills under skills/* (e.g. lead-hunter + workflow-retro)
 * into local desktop Agent skill directories.
 * Supports DSH, WorkBuddy, Antigravity, standard ~/.agents/skills, and Claude Code/Cowork.
 * Zero third-party dependencies.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const SKILLS_ROOT = path.join(REPO_ROOT, 'skills');
const HOME = os.homedir();

const TARGET_MAP = {
  dsh: {
    label: 'DeepSeek Harness (dsh)',
    parentCheck: path.join(HOME, '.dsh'),
    skillsDir: path.join(HOME, '.dsh', 'skills'),
  },
  workbuddy: {
    label: 'WorkBuddy',
    parentCheck: path.join(HOME, '.workbuddy'),
    skillsDir: path.join(HOME, '.workbuddy', 'skills'),
  },
  antigravity: {
    label: 'Antigravity',
    parentCheck: path.join(HOME, '.gemini', 'config'),
    skillsDir: path.join(HOME, '.gemini', 'config', 'skills'),
  },
  agents: {
    label: 'Generic Agents (~/.agents)',
    parentCheck: path.join(HOME, '.agents'),
    skillsDir: path.join(HOME, '.agents', 'skills'),
  },
  claude: {
    label: 'Claude Code / Cowork',
    parentCheck: path.join(HOME, '.claude'),
    skillsDir: path.join(HOME, '.claude', 'skills'),
  },
};

function discoverSkills() {
  if (!fs.existsSync(SKILLS_ROOT)) return [];
  return fs
    .readdirSync(SKILLS_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(SKILLS_ROOT, entry.name, 'SKILL.md')))
    .map((entry) => ({
      name: entry.name,
      src: path.join(SKILLS_ROOT, entry.name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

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

function parseSkillFilter(argv, allSkills) {
  const idx = argv.indexOf('--skills');
  if (idx === -1 || !argv[idx + 1] || argv[idx + 1] === 'all') {
    return allSkills;
  }
  const wanted = new Set(
    argv[idx + 1]
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  return allSkills.filter((s) => wanted.has(s.name.toLowerCase()));
}

function copySkillClean(src, dest) {
  if (fs.existsSync(dest)) {
    fs.rmSync(dest, { recursive: true, force: true });
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

const allSkills = discoverSkills();
if (allSkills.length === 0) {
  console.error(`[install-local] 在 ${SKILLS_ROOT} 中未找到包含 SKILL.md 的技能目录`);
  process.exit(1);
}

const argv = process.argv.slice(2);
const selectedSkills = parseSkillFilter(argv, allSkills);
if (selectedSkills.length === 0) {
  console.error(
    `[install-local] 未匹配到任何技能，可用技能：${allSkills.map((s) => s.name).join(', ')}`,
  );
  process.exit(1);
}

const targets = parseTargets(argv);
if (targets.length === 0) {
  console.log('[install-local] 未检测到已安装的宿主目录，可用 --targets dsh,workbuddy,antigravity,agents,claude 手动指定。');
  process.exit(0);
}

const installed = [];
for (const key of targets) {
  const cfg = TARGET_MAP[key];
  const paths = [];
  for (const skill of selectedSkills) {
    const dest = path.join(cfg.skillsDir, skill.name);
    copySkillClean(skill.src, dest);
    paths.push({ skill: skill.name, path: dest });
  }
  installed.push({ target: key, label: cfg.label, skills: paths });
}

console.log(
  JSON.stringify(
    {
      source_root: SKILLS_ROOT,
      skills: selectedSkills.map((s) => s.name),
      installed,
    },
    null,
    2,
  ),
);
