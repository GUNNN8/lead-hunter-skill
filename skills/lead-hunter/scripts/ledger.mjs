#!/usr/bin/env node
/**
 * Lead Hunter — Zero-dependency local deduplication ledger & exporter (v0.2)
 * Compatible with Node.js >= 18 (pure ESM, no third-party packages).
 *
 * Subcommands:
 *   init      --dir <dataDir>
 *   keys      --dir <dataDir>
 *   append    --dir <dataDir> (--file <batch.json> | --stdin) [--max-age-days 90] [--channel <ch>] [--run-id <id>]
 *   mark-seen --dir <dataDir> --channel <ch> (--url <url> [--reason <text>] | --file <json> | --stdin)
 *   report    --dir <dataDir> --channel <channel> [--run-id <id>] [--date YYYY-MM-DD]
 *   invalid   --dir <dataDir>
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CSV_BOM = '\uFEFF';
export const DEFAULT_MAX_AGE_DAYS = 90;
export const COMPETITOR_NO_COMMENT_NOTE = '同行帖下勿留评';

export const CSV_HEADERS = [
  '唯一键',
  '发现日期',
  '线索发布时间',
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

const PLACEHOLDER_BUYER_NAMES = new Set([
  '',
  '未具名买家',
  '未知',
  '未知用户',
  '匿名用户',
  'unknown',
  'anonymous',
  'user',
  'buyer',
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

const EN_MONTHS = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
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
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';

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

export function isSpecificBuyerName(input) {
  const norm = normalizeName(input);
  return norm.length >= 2 && !PLACEHOLDER_BUYER_NAMES.has(norm);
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

function makeUtcDate(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

function formatUtcDate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseReferenceDate(refDateStr) {
  const str = String(refDateStr || todayDateString()).trim();
  const m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const dt = makeUtcDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (dt) return dt;
  }
  const now = new Date();
  return makeUtcDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * Parses absolute or Chinese/English relative post/comment timestamps into { normalizedDate, ageDays }.
 * Examples: "2026-11-20", "编辑于 2025-08-01", "11-15", "3天前", "2个月前", "1年前", "5d", "3w", "4mo", "2 months ago", "Nov 10, 2026".
 */
export function parseSignalDate(input, refDateStr = todayDateString()) {
  const raw = String(input || '').trim();
  if (!raw) {
    return { raw: '', normalizedDate: '', ageDays: null };
  }

  const refUtc = parseReferenceDate(refDateStr);
  const cleaned = raw
    .replace(/^(编辑于|发布于|发表于|posted\s+on|edited\s+on|on)\s*/i, '')
    .trim();
  const lower = cleaned.toLowerCase();

  const buildFromAge = (days) => {
    const safeDays = Math.max(0, Math.round(days));
    const dt = new Date(refUtc.getTime() - safeDays * 86400000);
    return { raw, normalizedDate: formatUtcDate(dt), ageDays: safeDays };
  };

  const buildFromDate = (dt) => {
    const diffDays = Math.floor((refUtc.getTime() - dt.getTime()) / 86400000);
    return {
      raw,
      normalizedDate: formatUtcDate(dt),
      ageDays: Math.max(0, diffDays),
    };
  };

  // 1. Absolute YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD / YYYY年M月D日
  const fullNumeric = cleaned.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (fullNumeric) {
    const dt = makeUtcDate(Number(fullNumeric[1]), Number(fullNumeric[2]), Number(fullNumeric[3]));
    if (dt) return buildFromDate(dt);
  }

  // 2. Chinese relative expressions
  if (/^(刚刚|刚才|今天|今日|just now|today)/.test(lower) || /\d+\s*(秒|分钟|小时)前/.test(cleaned)) {
    return buildFromAge(0);
  }
  if (/^(昨天|昨日|yesterday)/.test(lower)) return buildFromAge(1);
  if (/^前天/.test(cleaned)) return buildFromAge(2);
  if (/半个月前/.test(cleaned)) return buildFromAge(15);
  if (/半年前/.test(cleaned)) return buildFromAge(180);

  const zhDays = cleaned.match(/(\d+)\s*天前/);
  if (zhDays) return buildFromAge(Number(zhDays[1]));

  const zhWeeks = cleaned.match(/(\d+)\s*(周|星期)前/);
  if (zhWeeks) return buildFromAge(Number(zhWeeks[1]) * 7);

  const zhMonths = cleaned.match(/(\d+)\s*个?月前/);
  if (zhMonths) return buildFromAge(Number(zhMonths[1]) * 30);

  const zhYears = cleaned.match(/(\d+)\s*年前/);
  if (zhYears) return buildFromAge(Number(zhYears[1]) * 365);

  // 3. English relative expressions (Facebook compact & verbose forms)
  if (/^\d+\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours)(\s+ago)?$/i.test(lower)) {
    return buildFromAge(0);
  }
  const enDays = lower.match(/^(\d+)\s*(d|day|days)(\s+ago)?$/i);
  if (enDays) return buildFromAge(Number(enDays[1]));

  const enWeeks = lower.match(/^(\d+)\s*(w|wk|wks|week|weeks)(\s+ago)?$/i);
  if (enWeeks) return buildFromAge(Number(enWeeks[1]) * 7);

  const enMonths = lower.match(/^(\d+)\s*(mo|mos|month|months)(\s+ago)?$/i);
  if (enMonths) return buildFromAge(Number(enMonths[1]) * 30);

  const enYears = lower.match(/^(\d+)\s*(y|yr|yrs|year|years)(\s+ago)?$/i);
  if (enYears) return buildFromAge(Number(enYears[1]) * 365);

  // 4. English Month Day[, Year] (e.g. "Nov 15, 2026", "October 2, 2025", "15 Nov 2026")
  const enMdy = cleaned.match(
    /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i,
  );
  if (enMdy && EN_MONTHS[enMdy[1].toLowerCase()]) {
    const month = EN_MONTHS[enMdy[1].toLowerCase()];
    const day = Number(enMdy[2]);
    let year = enMdy[3] ? Number(enMdy[3]) : refUtc.getUTCFullYear();
    let dt = makeUtcDate(year, month, day);
    if (dt && !enMdy[3] && dt.getTime() - refUtc.getTime() > 86400000) {
      dt = makeUtcDate(year - 1, month, day);
    }
    if (dt) return buildFromDate(dt);
  }

  const enDmy = cleaned.match(
    /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?(?:,?\s+(\d{4}))?$/i,
  );
  if (enDmy && EN_MONTHS[enDmy[2].toLowerCase()]) {
    const month = EN_MONTHS[enDmy[2].toLowerCase()];
    const day = Number(enDmy[1]);
    let year = enDmy[3] ? Number(enDmy[3]) : refUtc.getUTCFullYear();
    let dt = makeUtcDate(year, month, day);
    if (dt && !enDmy[3] && dt.getTime() - refUtc.getTime() > 86400000) {
      dt = makeUtcDate(year - 1, month, day);
    }
    if (dt) return buildFromDate(dt);
  }

  // 5. Month-Day without year (e.g. Xiaohongshu "11-20", "11月20日")
  const mdOnly = cleaned.match(/^(\d{1,2})[-/月](\d{1,2})日?$/);
  if (mdOnly) {
    const month = Number(mdOnly[1]);
    const day = Number(mdOnly[2]);
    let dt = makeUtcDate(refUtc.getUTCFullYear(), month, day);
    if (dt && dt.getTime() - refUtc.getTime() > 86400000) {
      dt = makeUtcDate(refUtc.getUTCFullYear() - 1, month, day);
    }
    if (dt) return buildFromDate(dt);
  }

  return { raw, normalizedDate: '', ageDays: null };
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
      item.signal_date || '',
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

export function loadStore(dataDir) {
  const { jsonPath, csvPath } = getLedgerPaths(dataDir);
  let leads = [];
  let seenPosts = [];
  if (fs.existsSync(jsonPath)) {
    const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    if (Array.isArray(raw)) {
      leads = raw;
    } else {
      leads = Array.isArray(raw.leads) ? raw.leads : [];
      seenPosts = Array.isArray(raw.seen_posts) ? raw.seen_posts : [];
    }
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
  return { leads, seenPosts };
}

export function loadLeads(dataDir) {
  return loadStore(dataDir).leads;
}

export function saveStore(dataDir, leads, seenPosts = []) {
  const { dataDir: dir, jsonPath, csvPath } = getLedgerPaths(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const payload = {
    schema_version: 2,
    updated_at: new Date().toISOString(),
    total: leads.length,
    leads,
    seen_posts: seenPosts,
  };
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.writeFileSync(csvPath, serializeLeadsToCsv(leads), 'utf8');
  return { jsonPath, csvPath, total: leads.length, seen_posts_count: seenPosts.length };
}

export function saveLeads(dataDir, leads) {
  const { seenPosts } = loadStore(dataDir);
  return saveStore(dataDir, leads, seenPosts);
}

export function initLedger(dataDir) {
  const { dataDir: dir, reportsDir, jsonPath, csvPath } = getLedgerPaths(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(reportsDir, { recursive: true });
  const { leads, seenPosts } = loadStore(dir);
  if (!fs.existsSync(jsonPath) || !fs.existsSync(csvPath)) {
    saveStore(dir, leads, seenPosts);
  }
  return {
    dataDir: dir,
    jsonPath,
    csvPath,
    reportsDir,
    total: leads.length,
    seen_posts_count: seenPosts.length,
  };
}

export function validateAndNormalizeLead(raw, defaults = {}) {
  const errors = [];
  const channel = normalizeChannel(raw.channel || defaults.channel);
  const evidence = String(raw.evidence_quote || raw.evidence || '').trim();
  const postUrl = String(raw.post_url || '').trim();
  const authorUrl = String(raw.author_url || '').trim();
  const buyerName = String(raw.buyer_name || '').trim() || '未具名买家';
  const foundDate = String(raw.found_date || defaults.found_date || todayDateString()).trim();

  if (evidence.length < 4) {
    errors.push('缺少原文痛点/求购证据（evidence_quote 至少 4 个字符）');
  }
  const hasPostUrl = isValidHttpUrl(postUrl);
  const hasAuthorUrl = isValidHttpUrl(authorUrl);
  if (!hasPostUrl && !hasAuthorUrl) {
    errors.push('缺少真实可直达链接（post_url 或 author_url 至少提供一个有效 http/https URL）');
  }

  if (errors.length > 0) {
    return { ok: false, expired: false, errors };
  }

  // Freshness check (default 90 days; pass max_age_days: 0 to disable)
  const maxAgeDays =
    defaults.max_age_days !== undefined && defaults.max_age_days !== null
      ? Number(defaults.max_age_days)
      : DEFAULT_MAX_AGE_DAYS;
  const rawSignalDate = String(raw.signal_date || raw.post_date || raw.comment_date || '').trim();
  const parsedDate = parseSignalDate(rawSignalDate, foundDate);
  if (
    maxAgeDays > 0 &&
    parsedDate.ageDays !== null &&
    parsedDate.ageDays > maxAgeDays
  ) {
    return {
      ok: false,
      expired: true,
      age_days: parsedDate.ageDays,
      max_age_days: maxAgeDays,
      signal_date: parsedDate.normalizedDate || rawSignalDate,
      errors: [
        `线索已过期：发布时间 ${parsedDate.normalizedDate || rawSignalDate}（距今约 ${parsedDate.ageDays} 天，超过上限 ${maxAgeDays} 天）`,
      ],
    };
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
    found_date: foundDate,
    signal_date: parsedDate.normalizedDate || rawSignalDate,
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

  return { ok: true, expired: false, lead: normalized };
}

/**
 * Multi-dimensional duplicate matcher within the same channel:
 * 1) Same dedup_key
 * 2) Same canonical author_url
 * 3) Same canonical post_url + normalized buyer_name
 * 4) Same specific (non-placeholder) buyer_name
 */
function findDuplicateMatch(existingLeads, candidate) {
  const candAuthor = isValidHttpUrl(candidate.author_url) ? canonicalizeUrl(candidate.author_url) : '';
  const candPost = isValidHttpUrl(candidate.post_url) ? canonicalizeUrl(candidate.post_url) : '';
  const candName = normalizeName(candidate.buyer_name);
  const candNameSpecific = isSpecificBuyerName(candidate.buyer_name);

  for (const lead of existingLeads) {
    if (normalizeChannel(lead.channel) !== candidate.channel) continue;
    if (lead.dedup_key === candidate.dedup_key) {
      return { matched: lead, reason: 'dedup_key' };
    }
    const leadAuthor = isValidHttpUrl(lead.author_url) ? canonicalizeUrl(lead.author_url) : '';
    if (candAuthor && leadAuthor && candAuthor === leadAuthor) {
      return { matched: lead, reason: 'author_url' };
    }
    const leadPost = isValidHttpUrl(lead.post_url) ? canonicalizeUrl(lead.post_url) : '';
    const leadName = normalizeName(lead.buyer_name);
    if (candPost && leadPost && candPost === leadPost && candName && candName === leadName) {
      return { matched: lead, reason: 'post_and_name' };
    }
    if (candNameSpecific && isSpecificBuyerName(lead.buyer_name) && candName === leadName) {
      return { matched: lead, reason: 'buyer_name' };
    }
  }
  return null;
}

export function appendLeads(dataDir, rawItems, defaults = {}) {
  initLedger(dataDir);
  const { leads: existing, seenPosts } = loadStore(dataDir);

  const items = Array.isArray(rawItems) ? rawItems : [rawItems];
  const added = [];
  const duplicates = [];
  const expired = [];
  const rejected = [];

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') {
      rejected.push({ raw, errors: ['无效记录：必须为 JSON 对象'] });
      continue;
    }
    const check = validateAndNormalizeLead(raw, defaults);
    if (!check.ok) {
      if (check.expired) {
        expired.push({
          buyer_name: raw.buyer_name || '',
          signal_date: check.signal_date,
          age_days: check.age_days,
          max_age_days: check.max_age_days,
          errors: check.errors,
        });
      } else {
        rejected.push({ buyer_name: raw.buyer_name || '', errors: check.errors });
      }
      continue;
    }

    const dup = findDuplicateMatch(existing, check.lead);
    if (dup) {
      // Backfill author_url if the existing record lacked one and the new duplicate carries it.
      let backfilledAuthorUrl = false;
      if (!dup.matched.author_url && check.lead.author_url) {
        dup.matched.author_url = check.lead.author_url;
        backfilledAuthorUrl = true;
      }
      duplicates.push({
        dedup_key: dup.matched.dedup_key,
        buyer_name: check.lead.buyer_name,
        reason: dup.reason,
        backfilled_author_url: backfilledAuthorUrl,
      });
      continue;
    }

    existing.push(check.lead);
    added.push(check.lead);
  }

  const saved = saveStore(dataDir, existing, seenPosts);
  return {
    added_count: added.length,
    duplicate_count: duplicates.length,
    expired_count: expired.length,
    rejected_count: rejected.length,
    total_count: saved.total,
    added,
    duplicates,
    expired,
    rejected,
    csv_path: saved.csvPath,
    json_path: saved.jsonPath,
  };
}

export function markSeenPosts(dataDir, rawItems, defaults = {}) {
  initLedger(dataDir);
  const { leads, seenPosts } = loadStore(dataDir);
  const items = Array.isArray(rawItems) ? rawItems : [rawItems];

  const existingSet = new Set(
    seenPosts.map((s) => `${normalizeChannel(s.channel)}::${s.canonical_url}`),
  );
  let addedCount = 0;

  for (const item of items) {
    const obj = typeof item === 'string' ? { url: item } : item;
    if (!obj || !isValidHttpUrl(obj.url)) continue;
    const channel = normalizeChannel(obj.channel || defaults.channel);
    const canon = canonicalizeUrl(obj.url);
    const composite = `${channel}::${canon}`;
    if (existingSet.has(composite)) continue;
    existingSet.add(composite);
    seenPosts.push({
      channel,
      canonical_url: canon,
      url: String(obj.url).trim(),
      reason: String(obj.reason || defaults.reason || 'skipped').trim(),
      seen_at: todayDateString(),
    });
    addedCount += 1;
  }

  const saved = saveStore(dataDir, leads, seenPosts);
  return {
    added_count: addedCount,
    seen_posts_count: saved.seen_posts_count,
    json_path: saved.jsonPath,
  };
}

export function getDedupKeys(dataDir) {
  const { leads, seenPosts } = loadStore(dataDir);
  return {
    total: leads.length,
    keys: leads.map((l) => l.dedup_key),
    buyer_names: Array.from(
      new Set(leads.map((l) => l.buyer_name).filter(isSpecificBuyerName)),
    ),
    canonical_urls: Array.from(
      new Set(
        leads
          .flatMap((l) => [l.author_url, l.post_url])
          .filter(isValidHttpUrl)
          .map(canonicalizeUrl),
      ),
    ),
    seen_posts_count: seenPosts.length,
    seen_post_urls: Array.from(new Set(seenPosts.map((s) => s.canonical_url))),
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
  const { leads: allLeads, seenPosts } = loadStore(dataDir);
  saveStore(dataDir, allLeads, seenPosts);

  const channel = options.channel ? normalizeChannel(options.channel) : '';
  const dateStr = options.date || todayDateString();
  const runId = options.runId || '';

  let selected = allLeads.filter((l) => {
    if (runId) return l.run_id === runId;
    if (channel && l.channel !== channel) return false;
    return l.found_date === dateStr;
  });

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
    `- **累计总表**：\`${csvPath}\`（Excel / WPS 直接双击打开，已做 UTF-8 BOM、多维跨天去重与 90 天防过期拦截）`,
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
      const timeTag = lead.signal_date ? ` · 发布:${lead.signal_date}` : '';
      const sceneTag = getSourceTypeLabel(lead.source_type);
      lines.push(`## ${idx + 1}. [${lead.tier}级] ${lead.buyer_name}${regionTag}${timeTag}（${sceneTag}）`);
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
      const maxAge =
        opts['max-age-days'] !== undefined ? Number(opts['max-age-days']) : DEFAULT_MAX_AGE_DAYS;
      const result = appendLeads(dataDir, parsed, {
        channel: opts.channel ? String(opts.channel) : undefined,
        run_id: opts['run-id'] ? String(opts['run-id']) : undefined,
        max_age_days: Number.isFinite(maxAge) ? maxAge : DEFAULT_MAX_AGE_DAYS,
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    if (command === 'mark-seen') {
      let items = [];
      if (opts.url) {
        items = [{ url: String(opts.url), reason: opts.reason ? String(opts.reason) : 'skipped' }];
      } else if (opts.file) {
        items = JSON.parse(fs.readFileSync(String(opts.file), 'utf8'));
      } else if (opts.stdin) {
        items = JSON.parse(fs.readFileSync(0, 'utf8'));
      } else {
        throw new Error('mark-seen 命令必须提供 --url <url>、--file <jsonPath> 或 --stdin');
      }
      const result = markSeenPosts(dataDir, items, {
        channel: opts.channel ? String(opts.channel) : undefined,
        reason: opts.reason ? String(opts.reason) : undefined,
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
      '用法: node ledger.mjs <init|keys|append|mark-seen|report|invalid> --dir <dataDir> [--file <json>|--stdin|--url <url>] [--channel <name>] [--max-age-days 90] [--run-id <id>] [--date YYYY-MM-DD]',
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
