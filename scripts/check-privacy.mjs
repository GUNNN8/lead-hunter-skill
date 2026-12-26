#!/usr/bin/env node
/**
 * Public-repo privacy gate for lead-hunter-skill.
 * Ensures zero secrets, zero user private profiles/leads, and zero local blocklist entities leak into public files.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const IGNORED_DIRS = new Set(['.git', '.local-docs', 'lead-hunter-data', 'node_modules', 'reports']);
const FORBIDDEN_PUBLIC_FILES = new Set(['my-profile.md', 'learnings.md', 'leads.csv', 'leads.json', '.env']);

const STATIC_SECRET_PATTERNS = [
  { name: 'OpenAI/Gateway API Key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: 'Bearer Token', regex: /\bBearer\s+[A-Za-z0-9._-]{20,}\b/g },
  { name: 'Hardcoded Windows User Home', regex: /[A-Za-z]:\\Users\\(?!<用户名>|<user>|<username>)[A-Za-z0-9._-]+\\/gi },
];

function loadDynamicBlocklist() {
  const words = [];
  const blocklistPath = path.join(REPO_ROOT, '.local-docs', 'privacy-blocklist.txt');
  if (fs.existsSync(blocklistPath)) {
    const lines = fs.readFileSync(blocklistPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        words.push(trimmed);
      }
    }
  }
  const envRaw = process.env.PRIVACY_BLOCKLIST || '';
  for (const w of envRaw.split(',')) {
    const trimmed = w.trim();
    if (trimmed) words.push(trimmed);
  }
  return Array.from(new Set(words));
}

function walkPublicFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkPublicFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

const files = walkPublicFiles(REPO_ROOT);
const dynamicWords = loadDynamicBlocklist();
const violations = [];

for (const file of files) {
  const rel = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
  const base = path.basename(file);

  if (FORBIDDEN_PUBLIC_FILES.has(base)) {
    violations.push(`${rel}: 禁止私有运行文件出现在公开目录中`);
    continue;
  }

  const content = fs.readFileSync(file, 'utf8');
  for (const rule of STATIC_SECRET_PATTERNS) {
    rule.regex.lastIndex = 0;
    const match = rule.regex.exec(content);
    if (match) {
      violations.push(`${rel}: 命中敏感模式 [${rule.name}] -> "${match[0].slice(0, 40)}"`);
    }
  }

  for (const word of dynamicWords) {
    if (content.includes(word)) {
      violations.push(`${rel}: 命中本地私有屏蔽词（长度 ${word.length}）`);
    }
  }
}

if (violations.length > 0) {
  console.error(`[check-privacy] 发现 ${violations.length} 处隐私隔离违规：`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(
  `[check-privacy] PASS — 已扫描 ${files.length} 个公开文件（静态规则 ${STATIC_SECRET_PATTERNS.length} 条 + 动态屏蔽词 ${dynamicWords.length} 条），零泄露。`,
);
