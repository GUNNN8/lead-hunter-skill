#!/usr/bin/env node
/**
 * Lead Hunter — Zero-dependency local deduplication ledger & exporter
 * Compatible with Node.js >= 18 (pure ESM, no third-party packages).
 *
 * Subcommands:
 *   init    --dir <dataDir>
 *   keys    --dir <dataDir>
 *   append  --dir <dataDir> (--file <batch.json> | --stdin)
 *   report  --dir <dataDir> --channel <channel> [--run-id <id>] [--date YYYY-MM-DD]
 *   invalid --dir <dataDir>
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CSV_BOM = '\uFEFF';
export const COMPETITOR_NO_COMMENT_NOTE = '同行帖下勿留评';

export const CSV_HEADERS = [
  '唯一键',
  '发现日期',
  '渠道',
  '意向等级',
  '区域/IP',
  '买家昵称',
  '来源场景',
  '原文痛点证据',
  '切入建议',
  '评论软回复草稿',
  '私信草稿',
  '原帖链接',
  '主页链接',
  '跟进状态',
  '备注',
  '批次ID',
];

const TRACKING_QUERY_PARAMS = new Set([
  'xsec_token',
  'xsec_source',
  'pc_source',
  'source',
  'spm',
  'fbclid',
  'mibextid',
  'ref',
  'refsrc',
  'rdid',
  'share_url',
  'app_version',
  'xhsshare',
  'apptime',
  'share_id',
  '__tn__',
]);

const CHANNEL_ALIASES = {
  xhs: 'xiaohongshu',
  小红书: 'xiaohongshu',
  xiaohongshu: 'xiaohongshu',
  fb: 'facebook',
  facebook: 'facebook',
  linkedin: 'linkedin',
  领英: 'linkedin',
  shopify: 'shopify',
  独立站: 'shopify',
  website: 'website',
  官网: 'website',
  douyin: 'douyin',
  抖音: 'douyin',
  '1688': '1688',
  tiktok: 'tiktok',
  instagram: 'instagram',
  ig: 'instagram',
  tender: 'tender',
  中标公告: 'tender',
};

const CHANNEL_LABELS = {
  xiaohongshu: '小红书',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  shopify: '海外独立站',
  website: '品牌官网',
  douyin: '抖音',
  '1688': '1688',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  tender: '中标公告',
};

export function normalizeChannel(input) {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return 'other';
  return CHANNEL_ALIASES[raw] || raw.replace(/[^a-z0-9_-]/g, '_') || 'other';
}

export function getChannelLabel(channel) {
  const norm = normalizeChannel(channel);
  return CHANNEL_LABELS[norm] || norm;
}

export function isValidHttpUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function canonicalizeUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    let pathname = parsed.pathname.replace(/\/+$/, '') || '/';

    // Keep meaningful identity params while stripping volatile tracking params.
    const keptParams = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      const kl = k.toLowerCase();
      if (
        TRACKING_QUERY_PARAMS.has(kl) ||
        kl.startsWith('utm_') ||
        kl.startsWith('__cft__')
      ) {
        continue;
      }
      keptParams.push([kl, v]);
    }
    keptParams.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));

    const query = keptParams.length > 0
      ? '?' + keptParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
      : '';

    return `${host}${pathname}${query}`.toLowerCase();
  } catch {
    return raw.toLowerCase().replace(/\s+/g, '');
  }
}

export function normalizeName(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeSourceType(input) {
  const raw = String(input || '').trim().toLowerCase();
  if (
    raw === 'competitor_comment' ||
    raw === 'comment' ||
    raw === '评论截流' ||
    raw === '评论区' ||
    raw === '同行评论区'
  ) {
    return 'competitor_comment';
  }
  return 'buyer_post';
}

export function getSourceTypeLabel(sourceType) {
  return normalizeSourceType(sourceType) === 'competitor_comment' ? '评论截流' : '自发求购';
}

export function computeDedupKey(lead) {
  const channel = normalizeChannel(lead.channel);
  const authorCanon = isValidHttpUrl(lead.author_url) ? canonicalizeUrl(lead.author_url) : '';
  if (authorCanon) {
    return `${channel}::author::${authorCanon}`;
  }
  const postCanon = isValidHttpUrl(lead.post_url) ? canonicalizeUrl(lead.post_url) : '';
  const buyer = normalizeName(lead.buyer_name) || 'unknown';
  if (postCanon) {
    return `${channel}::post::${postCanon}::${buyer}`;
  }
  return `${channel}::fallback::${buyer}`;
}

export function todayDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function parseCsv(content) {
  const text = String(content || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function serializeLeadsToCsv(leads) {
  const lines = [CSV_HEADERS.map(escapeCsvCell).join(',')];
  for (const item of leads) {
    const row = [
      item.dedup_key,
      item.found_date,
      getChannelLabel(item.channel),
      item.tier,
      item.region || '',
      item.buyer_name || '',
      getSourceTypeLabel(item.source_type),
      item.evidence_quote || '',
      item.angle || '',
      item.public_reply_draft || '',
      item.dm_draft || '',
      item.post_url || '',
      item.author_url || '',
      item.status || '待联系',
      item.notes || '',
      item.run_id || '',
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return CSV_BOM + lines.join('\r\n') + '\r\n';
}

function getLedgerPaths(dataDir) {
  const resolved = path.resolve(dataDir);
  return {
    dataDir: resolved,
    jsonPath: path.join(resolved, 'leads.json'),
    csvPath: path.join(resolved, 'leads.csv'),
    reportsDir: path.join(resolved, 'reports'),
  };
}

function readCsvManualEdits(csvPath) {
  const edits = new Map();
  if (!fs.existsSync(csvPath)) return edits;
  const rows = parseCsv(fs.readFileSync(csvPath, 'utf8'));
  if (rows.length < 2) return edits;

  const header = rows[0].map((h) => h.trim());
  const keyIdx = header.indexOf('唯一键');
  const statusIdx = header.indexOf('跟进状态');
  const notesIdx = header.indexOf('备注');
  if (keyIdx === -1) return edits;

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const key = (r[keyIdx] || '').trim();
    if (!key) continue;
    edits.set(key, {
      status: statusIdx >= 0 ? (r[statusIdx] || '').trim() : undefined,
      notes: notesIdx >= 0 ? (r[notesIdx] || '').trim() : undefined,
    });
  }
  return edits;
}

export function loadLeads(dataDir) {
  const { jsonPath, csvPath } = getLedgerPaths(dataDir);
  let leads = [];
  if (fs.existsSync(jsonPath)) {
    const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    leads = Array.isArray(raw) ? raw : Array.isArray(raw.leads) ? raw.leads : [];
  }

  // Round-trip sync: preserve any status/notes the user manually changed in leads.csv (Excel/WPS).
  const manualEdits = readCsvManualEdits(csvPath);
  if (manualEdits.size > 0) {
    leads = leads.map((item) => {
      const edit = manualEdits.get(item.dedup_key);
      if (!edit) return item;
      return {
        ...item,
        status: edit.status || item.status || '待联系',
        notes: edit.notes !== undefined ? edit.notes : (item.notes || ''),
      };
    });
  }
  return leads;
}

export function saveLeads(dataDir, leads) {
  const { dataDir: dir, jsonPath, csvPath } = getLedgerPaths(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const payload = {
    schema_version: 1,
    updated_at: new Date().toISOString(),
    total: leads.length,
    leads,
  };
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.writeFileSync(csvPath, serializeLeadsToCsv(leads), 'utf8');
  return { jsonPath, csvPath, total: leads.length };
}

export function initLedger(dataDir) {
  const { dataDir: dir, reportsDir, jsonPath, csvPath } = getLedgerPaths(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(reportsDir, { recursive: true });
  const existing = loadLeads(dir);
  if (!fs.existsSync(jsonPath) || !fs.existsSync(csvPath)) {
    saveLeads(dir, existing);
  }
  return {
    dataDir: dir,
    jsonPath,
    csvPath,
    reportsDir,
    total: existing.length,
  };
}

export function validateAndNormalizeLead(raw, defaults = {}) {
  const errors = [];
  const channel = normalizeChannel(raw.channel || defaults.channel);
  const evidence = String(raw.evidence_quote || raw.evidence || '').trim();
  const postUrl = String(raw.post_url || '').trim();
  const authorUrl = String(raw.author_url || '').trim();
  const buyerName = String(raw.buyer_name || '').trim() || '未具名买家';

  if (evidence.length < 4) {
    errors.push('缺少原文痛点/求购证据（evidence_quote 至少 4 个字符）');
  }
  const hasPostUrl = isValidHttpUrl(postUrl);
  const hasAuthorUrl = isValidHttpUrl(authorUrl);
  if (!hasPostUrl && !hasAuthorUrl) {
    errors.push('缺少真实可直达链接（post_url 或 author_url 至少提供一个有效 http/https URL）');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const sourceType = normalizeSourceType(raw.source_type);
  const tierRaw = String(raw.tier || 'B').trim().toUpperCase();
  const tier = tierRaw === 'A' ? 'A' : 'B';

  // Deterministic anti-poaching guardrail: never leave a public comment draft on competitor posts.
  const publicReplyDraft = sourceType === 'competitor_comment'
    ? COMPETITOR_NO_COMMENT_NOTE
    : String(raw.public_reply_draft || '').trim();

  const normalized = {
    dedup_key: '',
    found_date: String(raw.found_date || defaults.found_date || todayDateString()).trim(),
    channel,
    tier,
    region: String(raw.region || '').trim(),
    buyer_name: buyerName,
    source_type: sourceType,
    evidence_quote: evidence,
    angle: String(raw.angle || '').trim(),
    public_reply_draft: publicReplyDraft,
    dm_draft: String(raw.dm_draft || '').trim(),
    post_url: hasPostUrl ? postUrl : '',
    author_url: hasAuthorUrl ? authorUrl : '',
    status: String(raw.status || '待联系').trim() || '待联系',
    notes: String(raw.notes || '').trim(),
    run_id: String(raw.run_id || defaults.run_id || '').trim(),
  };
  normalized.dedup_key = computeDedupKey(normalized);

  return { ok: true, lead: normalized };
}

export function appendLeads(dataDir, rawItems, defaults = {}) {
  initLedger(dataDir);
  const existing = loadLeads(dataDir);
  const existingKeys = new Set(existing.map((item) => item.dedup_key));

  const items = Array.isArray(rawItems) ? rawItems : [rawItems];
  const added = [];
  const duplicates = [];
  const rejected = [];

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') {
      rejected.push({ raw, errors: ['无效记录：必须为 JSON 对象'] });
      continue;
    }
    const check = validateAndNormalizeLead(raw, defaults);
    if (!check.ok) {
      rejected.push({ buyer_name: raw.buyer_name || '', errors: check.errors });
      continue;
    }
    if (existingKeys.has(check.lead.dedup_key)) {
      duplicates.push({
        dedup_key: check.lead.dedup_key,
        buyer_name: check.lead.buyer_name,
      });
      continue;
    }
    existingKeys.add(check.lead.dedup_key);
    existing.push(check.lead);
    added.push(check.lead);
  }

  const saved = saveLeads(dataDir, existing);
  return {
    added_count: added.length,
    duplicate_count: duplicates.length,
    rejected_count: rejected.length,
    total_count: saved.total,
    added,
    duplicates,
    rejected,
    csv_path: saved.csvPath,
    json_path: saved.jsonPath,
  };
}

export function getDedupKeys(dataDir) {
  const leads = loadLeads(dataDir);
  return {
    total: leads.length,
    keys: leads.map((l) => l.dedup_key),
    canonical_urls: Array.from(
      new Set(
        leads
          .flatMap((l) => [l.author_url, l.post_url])
          .filter(isValidHttpUrl)
          .map(canonicalizeUrl),
      ),
    ),
  };
}

export function getInvalidLeads(dataDir) {
  const leads = loadLeads(dataDir);
  return leads.filter((l) => {
    const st = String(l.status || '').trim().toLowerCase();
    return st === '无效' || st === 'invalid' || st === '忽略' || st === '跳过';
  });
}

function resolveUniqueReportPath(reportsDir, baseName) {
  fs.mkdirSync(reportsDir, { recursive: true });
  let candidate = path.join(reportsDir, `${baseName}.md`);
  if (!fs.existsSync(candidate)) return candidate;
  let seq = 2;
  while (true) {
    candidate = path.join(reportsDir, `${baseName}-${seq}.md`);
    if (!fs.existsSync(candidate)) return candidate;
    seq += 1;
  }
}

export function generateReport(dataDir, options = {}) {
  const { reportsDir, csvPath } = getLedgerPaths(dataDir);
  const allLeads = loadLeads(dataDir);
  // Persist any CSV status edits back to json/csv so both remain synced.
  saveLeads(dataDir, allLeads);

  const channel = options.channel ? normalizeChannel(options.channel) : '';
  const dateStr = options.date || todayDateString();
  const runId = options.runId || '';

  let selected = allLeads.filter((l) => {
    if (runId) return l.run_id === runId;
    if (channel && l.channel !== channel) return false;
    return l.found_date === dateStr;
  });

  // Sort A before B, then newest first.
  selected = [...selected].sort((a, b) => {
    if (a.tier !== b.tier) return a.tier === 'A' ? -1 : 1;
    return String(a.buyer_name).localeCompare(String(b.buyer_name));
  });

  const tierACount = selected.filter((l) => l.tier === 'A').length;
  const tierBCount = selected.filter((l) => l.tier === 'B').length;
  const channelSlug = channel || 'all';
  const channelTitle = channel ? getChannelLabel(channel) : '全渠道';
  const reportPath = resolveUniqueReportPath(reportsDir, `${dateStr}-${channelSlug}`);

  const lines = [
    `# 寻客清单 · ${dateStr} · ${channelTitle}`,
    '',
    `- **本次入库**：共 **${selected.length}** 条真买家（**A 级 ${tierACount} 条** / **B 级 ${tierBCount} 条**）`,
    `- **累计总表**：\`${csvPath}\`（Excel / WPS 直接双击打开，已做 UTF-8 BOM 与跨天去重）`,
    runId ? `- **批次 ID**：\`${runId}\`` : null,
    '- **使用提醒**：请按「打开原帖/主页 → 复制话术微调 → 人工粘贴回车发送 → 回 `leads.csv` 更新状态」执行；同行帖下严禁留评，请只发 1 对 1 私信。',
    '',
    '---',
    '',
  ].filter((x) => x !== null);

  if (selected.length === 0) {
    lines.push('> 本次筛选条件下暂无新增入库线索。');
  } else {
    selected.forEach((lead, idx) => {
      const regionTag = lead.region ? ` · ${lead.region}` : '';
      const sceneTag = getSourceTypeLabel(lead.source_type);
      lines.push(`## ${idx + 1}. [${lead.tier}级] ${lead.buyer_name}${regionTag}（${sceneTag}）`);
      lines.push('');
      const links = [];
      if (lead.post_url) links.push(`[📄 打开原帖](${lead.post_url})`);
      if (lead.author_url) links.push(`[👤 打开买家主页](${lead.author_url})`);
      lines.push(`- **直达链接**：${links.join(' ｜ ')}`);
      lines.push(`- **原文痛点证据**：> ${lead.evidence_quote.replace(/\r?\n/g, ' ')}`);
      if (lead.angle) lines.push(`- **切入建议**：${lead.angle}`);
      if (lead.notes) lines.push(`- **补充备注**：${lead.notes}`);
      lines.push(`- **当前状态**：\`${lead.status || '待联系'}\``);
      lines.push('');

      if (lead.source_type === 'buyer_post' && lead.public_reply_draft) {
        lines.push('**公开评论软回复（买家自发帖，无违禁硬广词）：**');
        lines.push('```text');
        lines.push(lead.public_reply_draft);
        lines.push('```');
        lines.push('');
      } else {
        lines.push(`> ℹ️ **评论区提醒**：${COMPETITOR_NO_COMMENT_NOTE}，请直接发下方 1 对 1 私信。`);
        lines.push('');
      }

      if (lead.dm_draft) {
        lines.push('**1 对 1 私信草稿：**');
        lines.push('```text');
        lines.push(lead.dm_draft);
        lines.push('```');
        lines.push('');
      }
      lines.push('---');
      lines.push('');
    });
  }

  fs.writeFileSync(reportPath, lines.join('\n'), 'utf8');
  return {
    report_path: reportPath,
    csv_path: csvPath,
    count: selected.length,
    tier_a: tierACount,
    tier_b: tierBCount,
  };
}

function parseCliArgs(argv) {
  const command = argv[0] || '';
  const opts = {};
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        opts[key] = true;
      } else {
        opts[key] = next;
        i += 1;
      }
    }
  }
  return { command, opts };
}

function runCli() {
  const { command, opts } = parseCliArgs(process.argv.slice(2));
  const dataDir = opts.dir ? String(opts.dir) : path.resolve(process.cwd(), 'lead-hunter-data');

  try {
    if (command === 'init') {
      console.log(JSON.stringify(initLedger(dataDir), null, 2));
      return;
    }
    if (command === 'keys') {
      console.log(JSON.stringify(getDedupKeys(dataDir), null, 2));
      return;
    }
    if (command === 'append') {
      let rawText = '';
      if (opts.file) {
        rawText = fs.readFileSync(String(opts.file), 'utf8');
      } else if (opts.stdin) {
        rawText = fs.readFileSync(0, 'utf8');
      } else {
        throw new Error('append 命令必须提供 --file <jsonPath> 或 --stdin');
      }
      const parsed = JSON.parse(rawText);
      const result = appendLeads(dataDir, parsed, {
        channel: opts.channel ? String(opts.channel) : undefined,
        run_id: opts['run-id'] ? String(opts['run-id']) : undefined,
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    if (command === 'report') {
      const result = generateReport(dataDir, {
        channel: opts.channel ? String(opts.channel) : '',
        runId: opts['run-id'] ? String(opts['run-id']) : '',
        date: opts.date ? String(opts.date) : '',
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    if (command === 'invalid') {
      const items = getInvalidLeads(dataDir);
      console.log(JSON.stringify({ count: items.length, leads: items }, null, 2));
      return;
    }

    console.error(
      '用法: node ledger.mjs <init|keys|append|report|invalid> --dir <dataDir> [--file <batch.json>|--stdin] [--channel <name>] [--run-id <id>] [--date YYYY-MM-DD]',
    );
    process.exitCode = 1;
  } catch (err) {
    console.error(`[ledger] Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (isDirectRun) {
  runCli();
}
