#!/usr/bin/env node
/**
 * Lead Hunter — Zero-dependency local deduplication ledger, quality lint & exporter (v0.5.1)
 * Compatible with Node.js >= 18 (pure ESM, no third-party packages).
 *
 * Subcommands (all support --dir <rootDir> [--profile <slug>]):
 *   profiles   --dir <rootDir>
 *   channels   --dir <rootDir> [--profile <slug>]
 *   schema
 *   init       --dir <rootDir> [--profile <slug>]
 *   keys       --dir <rootDir> [--profile <slug>] [--channel <ch>] [--seen-limit 200]
 *   append     --dir <rootDir> [--profile <slug>] (--file <batch.json> | --stdin) [--max-age-days 90] [--channel <ch>] [--run-id <id>]
 *   mark-seen  --dir <rootDir> [--profile <slug>] --channel <ch> (--url <url> [--reason <text>] | --file <json> | --stdin)
 *   record-run --dir <rootDir> [--profile <slug>] (--file <summary.json> | --stdin) [--channel <ch>] [--run-id <id>]
 *   report     --dir <rootDir> [--profile <slug>] --channel <channel> [--run-id <id>] [--date YYYY-MM-DD] [--summary-file <summary.json>]
 *   sync       --dir <rootDir> [--profile <slug>]
 *   stats      --dir <rootDir> [--profile <slug>] [--channel <ch>]
 *   invalid    --dir <rootDir> [--profile <slug>]
 *   mark-retro --dir <rootDir> [--profile <slug>] [--note <text>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CSV_BOM = '\uFEFF';
export const DEFAULT_MAX_AGE_DAYS = 90;
export const DEFAULT_SEEN_LIMIT = 200;
export const DM_SIMILARITY_THRESHOLD = 0.55;
export const ENGLISH_DM_MAX_WORDS = 140;
export const RETRO_RUN_THRESHOLD = 5;
export const RETRO_INVALID_THRESHOLD = 5;
export const COMMENT_POACH_GUARD_NOTE = '非本人主帖评论区勿留评';
export const COMPETITOR_NO_COMMENT_NOTE = COMMENT_POACH_GUARD_NOTE;
export const NON_POST_NO_COMMENT_NOTE = '非帖文渠道无需评论';
export const TENDER_NO_COMMENT_NOTE = '招中标公告无需评论';

export const CSV_HEADERS = [
  '唯一键',
  '发现日期',
  '线索发布时间',
  '渠道',
  '意向等级',
  '业务区域',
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
  'enter_from',
  'from_gid',
  'is_from_webapp',
  'sender_device',
  'igsh',
  'igshid',
  'trk',
  'trkinfo',
  'lipi',
  'lici',
  'miniprofileurn',
  'originalsubdomain',
  'rcm',
  'srsltid',
  'gclid',
  'variant',
  'hb_pro',
  'write',
  'share_medium',
  'share_token',
  'context',
  'lang',
]);

const PLACEHOLDER_BUYER_NAMES = new Set([
  '',
  '未具名买家',
  '未知',
  '未知用户',
  '匿名用户',
  '匿名',
  '已注销',
  '用户已注销',
  '小红薯',
  '小红书用户',
  '默认昵称',
  'momo',
  'momo酱',
  'unknown',
  'anonymous',
  'anonymous member',
  'anonymous participant',
  'facebook user',
  'user',
  'buyer',
]);

const XHS_BANNED_COMMENT_PATTERNS = [
  {
    label: '联系方式引流词',
    regex: /(加\s*[vV微]|(?<![a-zA-Z])(?:vx|wx)(?![a-zA-Z])|微信号?|私聊我|私我|滴我|留联系方式|主页看联系方式)/i,
  },
  { label: '硬广推销吞评词', regex: /(源头厂家直供|全网最低价|专业承接|欢迎询价|工厂直销|一条龙服务|下单立减)/i },
];

const FB_SPAM_TEMPLATE_PATTERNS = [
  { label: '模板垃圾开场', regex: /dear\s+sir\s*\/?\s*madam/i },
  { label: '中式硬广套话', regex: /(leading\s+manufacturer\s+in\s+china|high\s+quality[,\s]+competitive\s+price|whatsapp\s+me\s+for\s+best\s+rate|100%\s+customizable|free\s+shipping\s+worldwide)/i },
];

const REDDIT_SELF_PROMO_PATTERNS = [
  {
    label: 'Reddit 社区禁投自推词',
    regex: /(\bdm\s+me\b|\bpm\s+me\b|check\s+my\s+profile|we\s+are\s+a\s+(?:direct\s+)?manufacturer|our\s+factory|whatsapp|contact\s+us\s+at)/i,
  },
];

const CHANNEL_ALIASES = {
  xhs: 'xiaohongshu',
  小红书: 'xiaohongshu',
  xiaohongshu: 'xiaohongshu',
  fb: 'facebook',
  facebook: 'facebook',
  reddit: 'reddit',
  红迪: 'reddit',
  linkedin: 'linkedin',
  领英: 'linkedin',
  shopify: 'shopify',
  独立站: 'shopify',
  海外独立站: 'shopify',
  website: 'website',
  官网: 'website',
  品牌官网: 'website',
  douyin: 'douyin',
  抖音: 'douyin',
  zhihu: 'zhihu',
  知乎: 'zhihu',
  '1688': '1688',
  tiktok: 'tiktok',
  tt: 'tiktok',
  instagram: 'instagram',
  ig: 'instagram',
  ins: 'instagram',
  google_maps: 'google_maps',
  googlemaps: 'google_maps',
  gmaps: 'google_maps',
  谷歌地图: 'google_maps',
  tender: 'tender',
  ccgp: 'tender',
  中标公告: 'tender',
  招标公告: 'tender',
  招中标: 'tender',
  招投标: 'tender',
  政采: 'tender',
};

const CHANNEL_LABELS = {
  xiaohongshu: '小红书',
  facebook: 'Facebook',
  reddit: 'Reddit',
  linkedin: 'LinkedIn',
  shopify: '海外独立站',
  website: '品牌官网',
  douyin: '抖音',
  zhihu: '知乎',
  '1688': '1688',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  google_maps: 'Google Maps',
  tender: '招中标公告',
};

export const BUILTIN_CHANNELS = [
  { channel: 'xiaohongshu', label: '小红书', mode: 'mode3_browser', guide_file: 'references/channels/xiaohongshu.md', default_source_type: 'buyer_post' },
  { channel: 'facebook', label: 'Facebook', mode: 'mode3_browser', guide_file: 'references/channels/facebook.md', default_source_type: 'buyer_post' },
  { channel: 'reddit', label: 'Reddit', mode: 'mode1_public', guide_file: 'references/channels/reddit.md', default_source_type: 'buyer_post' },
  { channel: 'shopify', label: '海外独立站', mode: 'mode2_serp', guide_file: 'references/channels/shopify-web.md', default_source_type: 'public_listing' },
  { channel: 'website', label: '品牌官网', mode: 'mode2_serp', guide_file: 'references/channels/shopify-web.md', default_source_type: 'public_listing' },
  { channel: 'tender', label: '招中标公告', mode: 'mode1_public', guide_file: 'references/channels/tender.md', default_source_type: 'tender_notice' },
  { channel: 'douyin', label: '抖音', mode: 'mode3_browser', guide_file: 'references/channels/douyin.md', default_source_type: 'competitor_comment' },
  { channel: 'linkedin', label: 'LinkedIn', mode: 'mode2_serp', guide_file: 'references/channels/linkedin.md', default_source_type: 'public_listing' },
  { channel: 'google_maps', label: 'Google Maps', mode: 'mode4_maps', guide_file: 'references/channels/google-maps.md', default_source_type: 'public_listing' },
  { channel: 'zhihu', label: '知乎', mode: 'mode2_serp', guide_file: 'references/channels/zhihu.md', default_source_type: 'buyer_post' },
  { channel: 'instagram', label: 'Instagram', mode: 'mode3_browser', guide_file: 'references/channels/instagram-tiktok.md', default_source_type: 'public_listing' },
  { channel: 'tiktok', label: 'TikTok', mode: 'mode3_browser', guide_file: 'references/channels/instagram-tiktok.md', default_source_type: 'public_listing' },
];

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

export function sanitizeProfileSlug(input) {
  const raw = String(input || '').trim();
  if (!raw || raw.toLowerCase() === 'default') return '';
  if (raw.includes('..') || /[/\\:\0]/.test(raw)) {
    throw new Error(`非法的业务档案标识（禁止包含路径分隔符或 ..）：${raw}`);
  }
  if (!/^[\p{L}\p{N}_-]+$/u.test(raw)) {
    throw new Error(`非法的业务档案标识（仅支持中英文、数字、下划线与短横线）：${raw}`);
  }
  return raw;
}

export function resolveDataDir(baseDir, profile = '') {
  const root = path.resolve(baseDir);
  const slug = sanitizeProfileSlug(profile);
  if (!slug) return root;
  return path.join(root, 'profiles', slug);
}

function readProfileTitle(dirPath) {
  const profilePath = path.join(dirPath, 'my-profile.md');
  if (!fs.existsSync(profilePath)) return '';
  try {
    const firstLine = fs.readFileSync(profilePath, 'utf8').split(/\r?\n/).find((l) => l.trim().startsWith('#'));
    return firstLine ? firstLine.replace(/^#+\s*/, '').trim() : '';
  } catch {
    return '';
  }
}

function readProfileSummary(slug, dirPath) {
  const { jsonPath, csvPath } = getLedgerPaths(dirPath);
  const hasProfileMd = fs.existsSync(path.join(dirPath, 'my-profile.md'));
  const hasLearningsMd = fs.existsSync(path.join(dirPath, 'learnings.md'));
  const hasLedger = fs.existsSync(jsonPath) || fs.existsSync(csvPath);
  let totalLeads = 0;
  let totalRuns = 0;
  let seenPostsCount = 0;
  let updatedAt = '';
  if (fs.existsSync(jsonPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      if (Array.isArray(raw)) {
        totalLeads = raw.length;
      } else {
        totalLeads = Array.isArray(raw.leads) ? raw.leads.length : 0;
        seenPostsCount = Array.isArray(raw.seen_posts) ? raw.seen_posts.length : 0;
        totalRuns = Array.isArray(raw.runs) ? raw.runs.length : 0;
        updatedAt = String(raw.updated_at || '');
      }
    } catch {
      // ignore corrupted json during listing
    }
  }
  return {
    slug,
    data_dir: dirPath,
    title: readProfileTitle(dirPath),
    has_profile_md: hasProfileMd,
    has_learnings_md: hasLearningsMd,
    has_ledger: hasLedger,
    total_leads: totalLeads,
    seen_posts_count: seenPostsCount,
    total_runs: totalRuns,
    updated_at: updatedAt,
  };
}

export function listProfiles(baseDir) {
  const root = path.resolve(baseDir);
  const profiles = [];

  if (fs.existsSync(root)) {
    const defaultSummary = readProfileSummary('default', root);
    if (defaultSummary.has_profile_md || defaultSummary.has_ledger) {
      profiles.push(defaultSummary);
    }

    const profilesDir = path.join(root, 'profiles');
    if (fs.existsSync(profilesDir)) {
      const entries = fs.readdirSync(profilesDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const fullDir = path.join(profilesDir, entry.name);
        profiles.push(readProfileSummary(entry.name, fullDir));
      }
    }
  }

  return {
    root_dir: root,
    count: profiles.length,
    profiles,
  };
}

export function parseSimpleFrontmatter(markdownText) {
  const text = String(markdownText || '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return {};

  const result = {};
  const lines = match[1].split(/\r?\n/);
  let currentArrayKey = '';

  const unquote = (val) => {
    const s = String(val || '').trim();
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      return s.slice(1, -1).trim();
    }
    return s;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (currentArrayKey && trimmed.startsWith('- ')) {
      const item = unquote(trimmed.slice(2));
      if (item) result[currentArrayKey].push(item);
      continue;
    }

    currentArrayKey = '';
    const kv = trimmed.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1].trim().toLowerCase();
    const rawVal = kv[2].trim();

    if (!rawVal) {
      result[key] = [];
      currentArrayKey = key;
    } else if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
      const inner = rawVal.slice(1, -1).trim();
      result[key] = inner
        ? inner.split(',').map((s) => unquote(s)).filter(Boolean)
        : [];
    } else {
      result[key] = unquote(rawVal);
    }
  }
  return result;
}

export function loadCustomChannels(dataDir) {
  const empty = { list: [], bySlug: new Map(), aliasMap: new Map() };
  if (!dataDir) return empty;
  const customDir = path.join(path.resolve(dataDir), 'custom-channels');
  if (!fs.existsSync(customDir)) return empty;

  const list = [];
  const bySlug = new Map();
  const aliasMap = new Map();

  let entries = [];
  try {
    entries = fs.readdirSync(customDir, { withFileTypes: true });
  } catch {
    return empty;
  }

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name.startsWith('_')) continue;
    const filePath = path.join(customDir, entry.name);
    let content = '';
    try {
      content = fs.readFileSync(filePath, 'utf8');
    } catch {
      continue;
    }

    const fm = parseSimpleFrontmatter(content);
    const fallbackSlug = entry.name.replace(/\.md$/i, '');
    const channelSlug = normalizeChannel(fm.channel || fallbackSlug);
    const headingLine = content
      .replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '')
      .split(/\r?\n/)
      .find((l) => l.trim().startsWith('#'));
    const fallbackLabel = headingLine ? headingLine.replace(/^#+\s*/, '').trim() : channelSlug;

    const stripParams = Array.isArray(fm.strip_query_params)
      ? fm.strip_query_params.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
      : (typeof fm.strip_query_params === 'string' && fm.strip_query_params
          ? fm.strip_query_params.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
          : []);

    const aliases = Array.isArray(fm.aliases)
      ? fm.aliases.map((s) => String(s).trim()).filter(Boolean)
      : (typeof fm.aliases === 'string' && fm.aliases
          ? fm.aliases.split(',').map((s) => s.trim()).filter(Boolean)
          : []);

    const rawDefaultSrc = typeof fm.default_source_type === 'string' ? fm.default_source_type.trim() : '';
    const defaultSourceType = rawDefaultSrc ? normalizeSourceType(rawDefaultSrc) : '';

    const config = {
      channel: channelSlug,
      label: typeof fm.label === 'string' && fm.label ? fm.label : fallbackLabel,
      mode: typeof fm.mode === 'string' && fm.mode ? fm.mode : 'custom',
      default_source_type: defaultSourceType,
      strip_query_params: Array.from(new Set(stripParams)),
      aliases,
      file_path: filePath,
    };

    list.push(config);
    bySlug.set(channelSlug, config);
    aliasMap.set(channelSlug.toLowerCase(), channelSlug);
    if (config.label) aliasMap.set(config.label.toLowerCase(), channelSlug);
    for (const alias of aliases) {
      aliasMap.set(alias.toLowerCase(), channelSlug);
    }
  }

  return { list, bySlug, aliasMap };
}

export function listChannels(dataDir) {
  const resolved = path.resolve(dataDir);
  const custom = loadCustomChannels(resolved);
  return {
    data_dir: resolved,
    custom_channels_dir: path.join(resolved, 'custom-channels'),
    builtin_count: BUILTIN_CHANNELS.length,
    custom_count: custom.list.length,
    builtin_channels: BUILTIN_CHANNELS,
    custom_channels: custom.list,
  };
}

export function normalizeChannel(input, customRegistry = null) {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return 'other';
  if (customRegistry?.aliasMap?.has(raw)) {
    return customRegistry.aliasMap.get(raw);
  }
  return CHANNEL_ALIASES[raw] || raw.replace(/[^a-z0-9_-]/g, '_') || 'other';
}

export function getChannelLabel(channel, customRegistry = null) {
  const norm = normalizeChannel(channel, customRegistry);
  if (customRegistry?.bySlug?.has(norm)) {
    return customRegistry.bySlug.get(norm).label || norm;
  }
  return CHANNEL_LABELS[norm] || norm;
}

function getChannelStripParams(channel, customRegistry = null) {
  const norm = normalizeChannel(channel, customRegistry);
  return customRegistry?.bySlug?.get(norm)?.strip_query_params || [];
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

export function canonicalizeUrl(input, extraStripParams = []) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    const extraStripSet = new Set(
      (Array.isArray(extraStripParams) ? extraStripParams : [])
        .map((s) => String(s || '').trim().toLowerCase())
        .filter(Boolean),
    );
    let host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'old.reddit.com' || host === 'np.reddit.com' || host === 'new.reddit.com') {
      host = 'reddit.com';
    }
    if (host === 'maps.google.com') {
      host = 'google.com';
    }

    let pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    if (host === 'xiaohongshu.com') {
      const xhsNoteMatch = pathname.match(/^\/(?:search_result|discovery\/item)\/([a-f0-9]{16,32})$/i);
      if (xhsNoteMatch) {
        pathname = `/explore/${xhsNoteMatch[1].toLowerCase()}`;
      }
    } else if (host === 'reddit.com') {
      pathname = pathname.replace(/\.(?:json|rss)$/i, '').replace(/\/+$/, '') || '/';
      const redditCommentMatch = pathname.match(/^\/r\/([^/]+)\/comments\/([a-z0-9]+)(?:\/.*)?$/i);
      if (redditCommentMatch) {
        pathname = `/r/${redditCommentMatch[1].toLowerCase()}/comments/${redditCommentMatch[2].toLowerCase()}`;
      } else {
        const redditUserMatch = pathname.match(/^\/u\/([^/]+)$/i);
        if (redditUserMatch) {
          pathname = `/user/${redditUserMatch[1].toLowerCase()}`;
        }
      }
    } else if (host === 'google.com' && pathname.startsWith('/maps/place/')) {
      const placeMatch = pathname.match(/^(\/maps\/place\/[^/]+)(?:\/@.*)?$/i);
      if (placeMatch) {
        pathname = placeMatch[1];
      }
    }

    const keptParams = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      const kl = k.toLowerCase();
      if (
        TRACKING_QUERY_PARAMS.has(kl) ||
        extraStripSet.has(kl) ||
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
  if (!norm || PLACEHOLDER_BUYER_NAMES.has(norm)) return false;
  // Require at least 2 alphanumeric/CJK characters so single-emoji or pure-symbol handles (e.g. "😴") never collide.
  const meaningfulChars = Array.from(norm.replace(/[^\p{L}\p{N}]/gu, ''));
  return meaningfulChars.length >= 2;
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
  if (
    raw === 'public_listing' ||
    raw === 'listing' ||
    raw === 'directory' ||
    raw === 'cold_email' ||
    raw === '官网建联' ||
    raw === '官网/名录建联' ||
    raw === '名录' ||
    raw === '门店'
  ) {
    return 'public_listing';
  }
  if (
    raw === 'tender_notice' ||
    raw === 'tender' ||
    raw === 'bidding' ||
    raw === '招中标' ||
    raw === '招中标公告' ||
    raw === '中标公告' ||
    raw === '招标公告'
  ) {
    return 'tender_notice';
  }
  return 'buyer_post';
}

export function getSourceTypeLabel(sourceType) {
  const norm = normalizeSourceType(sourceType);
  if (norm === 'competitor_comment') return '公开讨论询盘';
  if (norm === 'public_listing') return '官网/名录建联';
  if (norm === 'tender_notice') return '招中标公告';
  return '自发求购';
}

export function computeDedupKey(lead, customRegistry = null) {
  const channel = normalizeChannel(lead.channel, customRegistry);
  const extraStrip = getChannelStripParams(channel, customRegistry);
  const authorCanon = isValidHttpUrl(lead.author_url) ? canonicalizeUrl(lead.author_url, extraStrip) : '';
  if (authorCanon) {
    return `${channel}::author::${authorCanon}`;
  }
  const postCanon = isValidHttpUrl(lead.post_url) ? canonicalizeUrl(lead.post_url, extraStrip) : '';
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

  // 4. English Month Day[, Year]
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

export function computeTextSimilarity(textA, textB) {
  const clean = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '');
  const a = clean(textA);
  const b = clean(textB);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const charsA = Array.from(a);
  const charsB = Array.from(b);
  const n = Math.min(3, charsA.length, charsB.length);
  if (n <= 1) return 0;

  const toNgrams = (chars) => {
    const set = new Set();
    for (let i = 0; i <= chars.length - n; i += 1) {
      set.add(chars.slice(i, i + n).join(''));
    }
    return set;
  };

  const setA = toNgrams(charsA);
  const setB = toNgrams(charsB);
  let intersection = 0;
  for (const gram of setA) {
    if (setB.has(gram)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Number((intersection / union).toFixed(3));
}

export function lintLeadDrafts(lead, comparisonLeads = []) {
  const warnings = [];

  if (lead.source_type === 'buyer_post' && lead.public_reply_draft) {
    for (const rule of XHS_BANNED_COMMENT_PATTERNS) {
      const m = lead.public_reply_draft.match(rule.regex);
      if (m) {
        warnings.push({
          code: 'xhs_comment_banned_word',
          severity: 'high',
          buyer_name: lead.buyer_name,
          message: `公开评论草稿命中高危${rule.label}「${m[0]}」，易触发吞评限流，请改为纯工艺/选型软建议。`,
        });
      }
    }
    if (normalizeChannel(lead.channel) === 'reddit') {
      for (const rule of REDDIT_SELF_PROMO_PATTERNS) {
        const m = lead.public_reply_draft.match(rule.regex);
        if (m) {
          warnings.push({
            code: 'reddit_self_promo_comment',
            severity: 'high',
            buyer_name: lead.buyer_name,
            message: `Reddit 公开评论草稿命中${rule.label}「${m[0]}」，极易被版主删帖封号；评论区须保持 100% 客观无自推，把合作意愿留在私信。`,
          });
        }
      }
    }
  }

  const combinedDraft = `${lead.public_reply_draft || ''}\n${lead.dm_draft || ''}`;
  for (const rule of FB_SPAM_TEMPLATE_PATTERNS) {
    const m = combinedDraft.match(rule.regex);
    if (m) {
      warnings.push({
        code: 'fb_spam_template',
        severity: 'medium',
        buyer_name: lead.buyer_name,
        message: `英文草稿命中${rule.label}「${m[0]}」，容易被海外买家当垃圾开发信，请改写为 2~4 句自然 B2B 口语。`,
      });
    }
  }

  const dmRaw = String(lead.dm_draft || '').trim();
  if (dmRaw) {
    const latinChars = (dmRaw.match(/[A-Za-z]/g) || []).length;
    const totalNonSpace = dmRaw.replace(/\s+/g, '').length;
    if (totalNonSpace > 0 && latinChars / totalNonSpace > 0.5) {
      const wordCount = dmRaw.split(/\s+/).filter(Boolean).length;
      if (wordCount > ENGLISH_DM_MAX_WORDS) {
        warnings.push({
          code: 'cold_email_too_long',
          severity: 'low',
          buyer_name: lead.buyer_name,
          word_count: wordCount,
          message: `英文私信/冷邮件偏长（${wordCount} 词，建议控制在 40~100 词内），过长会明显拉低海外买家回复率。`,
        });
      }
    }
  }

  if (lead.source_type === 'competitor_comment') {
    const ev = String(lead.evidence_quote || '').trim();
    const evLen = Array.from(ev).length;
    const hasContextTag = /[《\[【]/.test(ev) || /(评论：|评论:|comment:)/i.test(ev);
    if (evLen < 14 && !hasContextTag) {
      warnings.push({
        code: 'short_contextless_evidence',
        severity: 'low',
        buyer_name: lead.buyer_name,
        message: `公开讨论询盘原文较短（${evLen} 字），建议补充原帖主题前缀（如「《原帖标题》讨论：${ev}」）方便在总表中快速看懂需求。`,
      });
    }
  }

  if (!isSpecificBuyerName(lead.buyer_name) && !lead.author_url) {
    warnings.push({
      code: 'generic_name_missing_author_url',
      severity: 'medium',
      buyer_name: lead.buyer_name,
      message: `买家昵称「${lead.buyer_name}」属于高频通用/纯表情名且缺少主页链接，建议补抓 author_url 防原帖参数过期后失联。`,
    });
  }

  const dmText = String(lead.dm_draft || '').trim();
  if (Array.from(dmText).length >= 20 && comparisonLeads.length > 0) {
    let bestSim = 0;
    let bestPeer = '';
    for (const peer of comparisonLeads) {
      if (!peer || normalizeChannel(peer.channel) !== lead.channel || !peer.dm_draft) continue;
      const sim = computeTextSimilarity(dmText, peer.dm_draft);
      if (sim > bestSim) {
        bestSim = sim;
        bestPeer = peer.buyer_name || '';
      }
    }
    if (bestSim >= DM_SIMILARITY_THRESHOLD) {
      warnings.push({
        code: 'dm_too_similar',
        severity: 'medium',
        buyer_name: lead.buyer_name,
        similarity: bestSim,
        similar_to: bestPeer,
        message: `私信草稿与近期买家「${bestPeer}」高度雷同（相似度 ${Math.round(bestSim * 100)}%），建议错开开头/结尾句式与筹码组合以降低平台风控。`,
      });
    }
  }

  return warnings;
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

export function serializeLeadsToCsv(leads, customRegistry = null) {
  const lines = [CSV_HEADERS.map(escapeCsvCell).join(',')];
  for (const item of leads) {
    const row = [
      item.dedup_key,
      item.found_date,
      item.signal_date || '',
      getChannelLabel(item.channel, customRegistry),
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
    pendingCsvPath: path.join(resolved, 'leads.pending.csv'),
    reportsDir: path.join(resolved, 'reports'),
  };
}

function readCsvManualEdits(csvPath) {
  const edits = new Map();
  if (!fs.existsSync(csvPath)) return edits;
  let content = '';
  try {
    content = fs.readFileSync(csvPath, 'utf8');
  } catch (err) {
    if (err && ['EBUSY', 'EPERM', 'EACCES'].includes(err.code)) {
      return edits;
    }
    throw err;
  }
  const rows = parseCsv(content);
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

function isInvalidLeadStatus(status) {
  const st = String(status || '').trim().toLowerCase();
  return st === '无效' || st === 'invalid' || st === '忽略' || st === '跳过';
}

export function normalizeRetroMeta(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      last_retro_at: '',
      last_retro_runs_count: 0,
      last_retro_invalid_keys: [],
      retro_count: 0,
      last_note: '',
    };
  }
  return {
    last_retro_at: String(raw.last_retro_at || '').trim(),
    last_retro_runs_count: Number.isFinite(Number(raw.last_retro_runs_count))
      ? Math.max(0, Number(raw.last_retro_runs_count))
      : 0,
    last_retro_invalid_keys: Array.isArray(raw.last_retro_invalid_keys)
      ? Array.from(new Set(raw.last_retro_invalid_keys.map((k) => String(k || '').trim()).filter(Boolean)))
      : [],
    retro_count: Number.isFinite(Number(raw.retro_count)) ? Math.max(0, Number(raw.retro_count)) : 0,
    last_note: String(raw.last_note || '').trim(),
  };
}

export function computeRetroStatus(leads, runs, retro = null) {
  const meta = normalizeRetroMeta(retro);
  const runsSince = Math.max(0, runs.length - meta.last_retro_runs_count);
  const reviewedInvalidSet = new Set(meta.last_retro_invalid_keys);
  const unreviewedInvalid = leads.filter(
    (l) => isInvalidLeadStatus(l.status) && !reviewedInvalidSet.has(l.dedup_key),
  ).length;

  const reasons = [];
  if (runsSince >= RETRO_RUN_THRESHOLD) {
    reasons.push(`已累计完成 ${runsSince} 轮未复盘巡航（达到 ${RETRO_RUN_THRESHOLD} 轮阈值）`);
  }
  if (unreviewedInvalid >= RETRO_INVALID_THRESHOLD) {
    reasons.push(`已有 ${unreviewedInvalid} 条新标记「无效」的线索尚未复盘优化画像（达到 ${RETRO_INVALID_THRESHOLD} 条阈值）`);
  }

  return {
    last_retro_at: meta.last_retro_at,
    retro_count: meta.retro_count,
    runs_since_last_retro: runsSince,
    unreviewed_invalid_count: unreviewedInvalid,
    retro_suggested: reasons.length > 0,
    retro_reasons: reasons,
  };
}

export function loadStore(dataDir) {
  const { jsonPath, csvPath } = getLedgerPaths(dataDir);
  let leads = [];
  let seenPosts = [];
  let runs = [];
  let retro = normalizeRetroMeta(null);
  if (fs.existsSync(jsonPath)) {
    const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    if (Array.isArray(raw)) {
      leads = raw;
    } else {
      leads = Array.isArray(raw.leads) ? raw.leads : [];
      seenPosts = Array.isArray(raw.seen_posts) ? raw.seen_posts : [];
      runs = Array.isArray(raw.runs) ? raw.runs : [];
      retro = normalizeRetroMeta(raw.retro);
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
  return { leads, seenPosts, runs, retro };
}

export function loadLeads(dataDir) {
  return loadStore(dataDir).leads;
}

function writeJsonAtomic(jsonPath, text) {
  const tmpPath = `${jsonPath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, text, 'utf8');
  fs.renameSync(tmpPath, jsonPath);
}

export function writeCsvSafe(csvPath, pendingCsvPath, csvText, writeFileFn = fs.writeFileSync) {
  try {
    writeFileFn(csvPath, csvText, 'utf8');
    if (fs.existsSync(pendingCsvPath)) {
      fs.rmSync(pendingCsvPath, { force: true });
    }
    return { csvLocked: false, csvPath, pendingCsvPath: '', csvWarning: '' };
  } catch (err) {
    if (err && ['EBUSY', 'EPERM', 'EACCES'].includes(err.code)) {
      fs.writeFileSync(pendingCsvPath, csvText, 'utf8');
      return {
        csvLocked: true,
        csvPath,
        pendingCsvPath,
        csvWarning: `检测到 ${path.basename(csvPath)} 正被 Excel/WPS 占用（${err.code}），数据已安全保存至 leads.json 并暂存到 ${path.basename(pendingCsvPath)}；关闭表格后执行 sync 命令即可回刷。`,
      };
    }
    throw err;
  }
}

export function saveStore(dataDir, leads, seenPosts = [], runs = [], options = {}) {
  const { dataDir: dir, jsonPath, csvPath, pendingCsvPath } = getLedgerPaths(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  let retroMeta;
  if (options.retro !== undefined) {
    retroMeta = normalizeRetroMeta(options.retro);
  } else if (fs.existsSync(jsonPath)) {
    try {
      const existingRaw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      retroMeta = normalizeRetroMeta(Array.isArray(existingRaw) ? null : existingRaw.retro);
    } catch {
      retroMeta = normalizeRetroMeta(null);
    }
  } else {
    retroMeta = normalizeRetroMeta(null);
  }

  const payload = {
    schema_version: 3,
    updated_at: new Date().toISOString(),
    total: leads.length,
    leads,
    seen_posts: seenPosts,
    runs,
    retro: retroMeta,
  };
  writeJsonAtomic(jsonPath, JSON.stringify(payload, null, 2) + '\n');

  const customRegistry = options.customRegistry || loadCustomChannels(dir);
  const skipCsv = Boolean(options.skipCsv) && fs.existsSync(csvPath);
  const csvResult = skipCsv
    ? { csvLocked: false, csvPath, pendingCsvPath: '', csvWarning: '' }
    : writeCsvSafe(
        csvPath,
        pendingCsvPath,
        serializeLeadsToCsv(leads, customRegistry),
        options.csvWriter || fs.writeFileSync,
      );

  return {
    jsonPath,
    csvPath,
    csvLocked: csvResult.csvLocked,
    pendingCsvPath: csvResult.pendingCsvPath,
    csvWarning: csvResult.csvWarning,
    total: leads.length,
    seen_posts_count: seenPosts.length,
    runs_count: runs.length,
  };
}

export function saveLeads(dataDir, leads) {
  const { seenPosts, runs, retro } = loadStore(dataDir);
  return saveStore(dataDir, leads, seenPosts, runs, { retro });
}

export function initLedger(dataDir) {
  const { dataDir: dir, reportsDir, jsonPath, csvPath } = getLedgerPaths(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(reportsDir, { recursive: true });
  const { leads, seenPosts, runs, retro } = loadStore(dir);
  let csvLocked = false;
  let pendingCsvPath = '';
  let csvWarning = '';
  if (!fs.existsSync(jsonPath) || !fs.existsSync(csvPath)) {
    const saved = saveStore(dir, leads, seenPosts, runs, { retro });
    csvLocked = saved.csvLocked;
    pendingCsvPath = saved.pendingCsvPath;
    csvWarning = saved.csvWarning;
  }
  return {
    dataDir: dir,
    jsonPath,
    csvPath,
    reportsDir,
    total: leads.length,
    seen_posts_count: seenPosts.length,
    runs_count: runs.length,
    csv_locked: csvLocked,
    ...(pendingCsvPath ? { pending_csv_path: pendingCsvPath, csv_warning: csvWarning } : {}),
  };
}

export function syncLedger(dataDir, options = {}) {
  initLedger(dataDir);
  const { leads, seenPosts, runs, retro } = loadStore(dataDir);
  const saved = saveStore(dataDir, leads, seenPosts, runs, { ...options, retro });
  return {
    synced: !saved.csvLocked,
    total: saved.total,
    seen_posts_count: saved.seen_posts_count,
    runs_count: saved.runs_count,
    json_path: saved.jsonPath,
    csv_path: saved.csvPath,
    csv_locked: saved.csvLocked,
    ...(saved.pendingCsvPath ? { pending_csv_path: saved.pendingCsvPath, csv_warning: saved.csvWarning } : {}),
  };
}

export function markRetro(dataDir, options = {}) {
  initLedger(dataDir);
  const { leads, seenPosts, runs, retro } = loadStore(dataDir);
  const invalidKeys = leads
    .filter((l) => isInvalidLeadStatus(l.status))
    .map((l) => l.dedup_key);
  const nextRetro = normalizeRetroMeta({
    last_retro_at: options.at || new Date().toISOString(),
    last_retro_runs_count: runs.length,
    last_retro_invalid_keys: invalidKeys,
    retro_count: retro.retro_count + 1,
    last_note: options.note || '',
  });
  const saved = saveStore(dataDir, leads, seenPosts, runs, {
    skipCsv: true,
    retro: nextRetro,
  });
  return {
    marked: true,
    retro: nextRetro,
    retro_status: computeRetroStatus(leads, runs, nextRetro),
    json_path: saved.jsonPath,
  };
}

export function validateAndNormalizeLead(raw, defaults = {}) {
  const errors = [];
  const customRegistry = defaults.customRegistry || null;
  const channel = normalizeChannel(raw.channel || defaults.channel, customRegistry);
  const customCfg = customRegistry?.bySlug?.get(channel) || null;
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

  const rawSourceType = String(raw.source_type || '').trim();
  const sourceType = rawSourceType
    ? normalizeSourceType(rawSourceType)
    : (customCfg?.default_source_type || normalizeSourceType(defaults.source_type));
  const tierRaw = String(raw.tier || 'B').trim().toUpperCase();
  const tier = tierRaw === 'A' ? 'A' : 'B';

  // Deterministic scenario guardrail for public_reply_draft
  let publicReplyDraft = String(raw.public_reply_draft || '').trim();
  if (sourceType === 'competitor_comment') {
    publicReplyDraft = COMMENT_POACH_GUARD_NOTE;
  } else if (sourceType === 'public_listing') {
    publicReplyDraft = NON_POST_NO_COMMENT_NOTE;
  } else if (sourceType === 'tender_notice') {
    publicReplyDraft = TENDER_NO_COMMENT_NOTE;
  }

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
  normalized.dedup_key = computeDedupKey(normalized, customRegistry);

  return { ok: true, expired: false, lead: normalized };
}

/**
 * Multi-dimensional duplicate matcher within the same channel:
 * 1) Same dedup_key
 * 2) Same canonical author_url
 * 3) If both carry DIFFERENT valid author_urls, never collide by name (prevents false positives on "momo" / same-name accounts!)
 * 4) Same canonical post_url + normalized buyer_name (when at least one lacks author_url)
 * 5) Same specific (non-placeholder, non-generic, >=2 meaningful chars) buyer_name (when at least one lacks author_url)
 */
function findDuplicateMatch(existingLeads, candidate, customRegistry = null) {
  const extraStrip = getChannelStripParams(candidate.channel, customRegistry);
  const candAuthor = isValidHttpUrl(candidate.author_url) ? canonicalizeUrl(candidate.author_url, extraStrip) : '';
  const candPost = isValidHttpUrl(candidate.post_url) ? canonicalizeUrl(candidate.post_url, extraStrip) : '';
  const candName = normalizeName(candidate.buyer_name);
  const candNameSpecific = isSpecificBuyerName(candidate.buyer_name);

  for (const lead of existingLeads) {
    if (normalizeChannel(lead.channel, customRegistry) !== candidate.channel) continue;
    if (lead.dedup_key === candidate.dedup_key) {
      return { matched: lead, reason: 'dedup_key' };
    }
    const leadAuthor = isValidHttpUrl(lead.author_url) ? canonicalizeUrl(lead.author_url, extraStrip) : '';
    if (candAuthor && leadAuthor && candAuthor === leadAuthor) {
      return { matched: lead, reason: 'author_url' };
    }
    if (candAuthor && leadAuthor && candAuthor !== leadAuthor) {
      continue;
    }

    const leadPost = isValidHttpUrl(lead.post_url) ? canonicalizeUrl(lead.post_url, extraStrip) : '';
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
  const { leads: existing, seenPosts, runs, retro } = loadStore(dataDir);
  const customRegistry = loadCustomChannels(dataDir);
  const effectiveDefaults = { ...defaults, customRegistry };

  const items = Array.isArray(rawItems) ? rawItems : [rawItems];
  const added = [];
  const duplicates = [];
  const expired = [];
  const rejected = [];
  const warnings = [];

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') {
      rejected.push({ raw, errors: ['无效记录：必须为 JSON 对象'] });
      continue;
    }
    const check = validateAndNormalizeLead(raw, effectiveDefaults);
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

    const dup = findDuplicateMatch(existing, check.lead, customRegistry);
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

    // Compare against recent same-channel leads + already added batch items for anti-homogenization lint.
    const recentSameChannel = existing
      .filter((l) => normalizeChannel(l.channel, customRegistry) === check.lead.channel)
      .slice(-15);
    const leadWarnings = lintLeadDrafts(check.lead, recentSameChannel);
    if (leadWarnings.length > 0) {
      warnings.push(...leadWarnings);
    }

    existing.push(check.lead);
    added.push(check.lead);
  }

  const saved = saveStore(dataDir, existing, seenPosts, runs, {
    csvWriter: defaults.csvWriter,
    customRegistry,
    retro,
  });
  return {
    added_count: added.length,
    duplicate_count: duplicates.length,
    expired_count: expired.length,
    rejected_count: rejected.length,
    warning_count: warnings.length,
    total_count: saved.total,
    added,
    duplicates,
    expired,
    rejected,
    warnings,
    csv_path: saved.csvPath,
    json_path: saved.jsonPath,
    csv_locked: saved.csvLocked,
    ...(saved.pendingCsvPath ? { pending_csv_path: saved.pendingCsvPath, csv_warning: saved.csvWarning } : {}),
  };
}

export function markSeenPosts(dataDir, rawItems, defaults = {}) {
  initLedger(dataDir);
  const { leads, seenPosts, runs, retro } = loadStore(dataDir);
  const customRegistry = loadCustomChannels(dataDir);
  const items = Array.isArray(rawItems) ? rawItems : [rawItems];

  const existingSet = new Set(
    seenPosts.map((s) => `${normalizeChannel(s.channel, customRegistry)}::${s.canonical_url}`),
  );
  let addedCount = 0;

  for (const item of items) {
    const obj = typeof item === 'string' ? { url: item } : item;
    if (!obj || !isValidHttpUrl(obj.url)) continue;
    const channel = normalizeChannel(obj.channel || defaults.channel, customRegistry);
    const extraStrip = getChannelStripParams(channel, customRegistry);
    const canon = canonicalizeUrl(obj.url, extraStrip);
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

  const saved = saveStore(dataDir, leads, seenPosts, runs, { skipCsv: true, retro });
  return {
    added_count: addedCount,
    seen_posts_count: saved.seen_posts_count,
    json_path: saved.jsonPath,
  };
}

function normalizeKeywordEntry(entry) {
  if (typeof entry === 'string') {
    const term = entry.trim();
    return term ? { term, scanned: null, added: null, noise_note: '' } : null;
  }
  if (!entry || typeof entry !== 'object') return null;
  const term = String(entry.term || entry.keyword || '').trim();
  if (!term) return null;
  return {
    term,
    scanned: Number.isFinite(Number(entry.scanned)) ? Number(entry.scanned) : null,
    added: Number.isFinite(Number(entry.added)) ? Number(entry.added) : null,
    noise_note: String(entry.noise_note || entry.note || '').trim(),
  };
}

export function normalizeRunRecord(raw, defaults = {}) {
  const channel = normalizeChannel(raw.channel || defaults.channel);
  const date = String(raw.date || defaults.date || todayDateString()).trim();
  const runId = String(raw.run_id || defaults.run_id || `${date}-${channel}`).trim();
  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords.map(normalizeKeywordEntry).filter(Boolean)
    : [];
  const observations = Array.isArray(raw.observations)
    ? raw.observations.map((s) => String(s || '').trim()).filter(Boolean)
    : (raw.observation ? [String(raw.observation).trim()] : []);
  const nextKeywords = Array.isArray(raw.next_keywords)
    ? raw.next_keywords.map((s) => String(s || '').trim()).filter(Boolean)
    : [];

  const rawStats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const stats = {};
  for (const [k, v] of Object.entries(rawStats)) {
    if (Number.isFinite(Number(v))) {
      stats[k] = Number(v);
    }
  }

  return {
    run_id: runId,
    date,
    channel,
    browser_mode: String(raw.browser_mode || defaults.browser_mode || '').trim(),
    keywords,
    stats,
    observations,
    next_keywords: nextKeywords,
    recorded_at: String(raw.recorded_at || new Date().toISOString()),
  };
}

export function recordRun(dataDir, rawRun, defaults = {}) {
  initLedger(dataDir);
  const { leads, seenPosts, runs, retro } = loadStore(dataDir);
  const customRegistry = loadCustomChannels(dataDir);
  const normalized = normalizeRunRecord(rawRun, {
    ...defaults,
    channel: normalizeChannel(rawRun.channel || defaults.channel, customRegistry),
  });
  const existingIdx = runs.findIndex((r) => r.run_id === normalized.run_id);
  if (existingIdx >= 0) {
    runs[existingIdx] = normalized;
  } else {
    runs.push(normalized);
  }
  const saved = saveStore(dataDir, leads, seenPosts, runs, { skipCsv: true, retro });
  return {
    run: normalized,
    runs_count: saved.runs_count,
    json_path: saved.jsonPath,
  };
}

export function summarizeKeywordHistory(runs, channel = '') {
  const targetChannel = channel ? normalizeChannel(channel) : '';
  const filteredRuns = targetChannel
    ? runs.filter((r) => normalizeChannel(r.channel) === targetChannel)
    : runs;

  const termMap = new Map();
  for (const run of filteredRuns) {
    const kws = Array.isArray(run.keywords) ? run.keywords : [];
    for (const kw of kws) {
      const term = String(kw.term || '').trim();
      if (!term) continue;
      const prev = termMap.get(term) || {
        term,
        uses: 0,
        total_added: 0,
        has_added_metric: false,
        last_used: '',
        noise_note: '',
      };
      prev.uses += 1;
      if (kw.added !== null && kw.added !== undefined && Number.isFinite(Number(kw.added))) {
        prev.total_added += Number(kw.added);
        prev.has_added_metric = true;
      }
      if (run.date && run.date >= prev.last_used) {
        prev.last_used = run.date;
      }
      if (kw.noise_note) {
        prev.noise_note = kw.noise_note;
      }
      termMap.set(term, prev);
    }
  }

  const allTerms = Array.from(termMap.values());
  const effective = allTerms
    .filter((t) => t.total_added > 0)
    .sort((a, b) => (b.total_added !== a.total_added ? b.total_added - a.total_added : b.uses - a.uses))
    .slice(0, 15)
    .map(({ term, total_added, uses, last_used }) => ({ term, total_added, uses, last_used }));

  const zeroYield = allTerms
    .filter((t) => t.has_added_metric && t.total_added === 0)
    .sort((a, b) => b.uses - a.uses)
    .slice(0, 15)
    .map(({ term, uses, last_used, noise_note }) => ({ term, uses, last_used, noise_note }));

  const suggestedSet = new Set();
  for (const run of filteredRuns.slice(-2).reverse()) {
    for (const nk of run.next_keywords || []) {
      if (nk && !termMap.has(nk)) suggestedSet.add(nk);
    }
  }

  return {
    effective_keywords: effective,
    zero_yield_keywords: zeroYield,
    suggested_next_keywords: Array.from(suggestedSet).slice(0, 12),
  };
}

export function getDedupKeys(dataDir, options = {}) {
  const { leads: allLeads, seenPosts: allSeenPosts, runs: allRuns, retro } = loadStore(dataDir);
  const customRegistry = loadCustomChannels(dataDir);
  const channelFilter = options.channel ? normalizeChannel(options.channel, customRegistry) : '';
  const seenLimit =
    options.seenLimit !== undefined && options.seenLimit !== null
      ? Number(options.seenLimit)
      : DEFAULT_SEEN_LIMIT;

  const leads = channelFilter
    ? allLeads.filter((l) => normalizeChannel(l.channel, customRegistry) === channelFilter)
    : allLeads;
  const seenPosts = channelFilter
    ? allSeenPosts.filter((s) => normalizeChannel(s.channel, customRegistry) === channelFilter)
    : allSeenPosts;
  const runs = channelFilter
    ? allRuns.filter((r) => normalizeChannel(r.channel, customRegistry) === channelFilter)
    : allRuns;

  const uniqueSeenUrls = Array.from(new Set([...seenPosts].reverse().map((s) => s.canonical_url)));
  const boundedSeenUrls = seenLimit > 0 ? uniqueSeenUrls.slice(0, seenLimit) : uniqueSeenUrls;
  const retroStatus = computeRetroStatus(allLeads, allRuns, retro);

  return {
    channel: channelFilter || 'all',
    total: leads.length,
    total_all_channels: allLeads.length,
    keys: leads.map((l) => l.dedup_key),
    buyer_names: Array.from(
      new Set(leads.map((l) => l.buyer_name).filter(isSpecificBuyerName)),
    ),
    canonical_urls: Array.from(
      new Set(
        leads
          .flatMap((l) => {
            const extraStrip = getChannelStripParams(l.channel, customRegistry);
            return [l.author_url, l.post_url]
              .filter(isValidHttpUrl)
              .map((u) => canonicalizeUrl(u, extraStrip));
          }),
      ),
    ),
    seen_posts_count: seenPosts.length,
    seen_posts_returned: boundedSeenUrls.length,
    seen_post_urls: boundedSeenUrls,
    runs_count: runs.length,
    keyword_history: summarizeKeywordHistory(allRuns, channelFilter),
    runs_since_last_retro: retroStatus.runs_since_last_retro,
    unreviewed_invalid_count: retroStatus.unreviewed_invalid_count,
    retro_suggested: retroStatus.retro_suggested,
    retro_reasons: retroStatus.retro_reasons,
  };
}

export function getLedgerStats(dataDir, options = {}) {
  const { leads: allLeads, seenPosts, runs, retro } = loadStore(dataDir);
  const customRegistry = loadCustomChannels(dataDir);
  const channelFilter = options.channel ? normalizeChannel(options.channel, customRegistry) : '';
  const leads = channelFilter
    ? allLeads.filter((l) => normalizeChannel(l.channel, customRegistry) === channelFilter)
    : allLeads;

  const byChannel = {};
  const byTier = { A: 0, B: 0 };
  const byStatus = {};
  const bySourceType = {
    buyer_post: 0,
    competitor_comment: 0,
    public_listing: 0,
    tender_notice: 0,
  };

  for (const l of leads) {
    const ch = normalizeChannel(l.channel);
    byChannel[ch] = (byChannel[ch] || 0) + 1;
    const tier = l.tier === 'A' ? 'A' : 'B';
    byTier[tier] = (byTier[tier] || 0) + 1;
    const st = String(l.status || '待联系').trim() || '待联系';
    byStatus[st] = (byStatus[st] || 0) + 1;
    const src = normalizeSourceType(l.source_type);
    bySourceType[src] = (bySourceType[src] || 0) + 1;
  }

  const retroStatus = computeRetroStatus(allLeads, runs, retro);

  return {
    channel: channelFilter || 'all',
    total_leads: leads.length,
    by_channel: byChannel,
    by_tier: byTier,
    by_status: byStatus,
    by_source_type: bySourceType,
    seen_posts_count: channelFilter
      ? seenPosts.filter((s) => normalizeChannel(s.channel) === channelFilter).length
      : seenPosts.length,
    runs_count: channelFilter
      ? runs.filter((r) => normalizeChannel(r.channel) === channelFilter).length
      : runs.length,
    keyword_history: summarizeKeywordHistory(runs, channelFilter),
    retro_status: retroStatus,
    retro_suggested: retroStatus.retro_suggested,
    retro_reasons: retroStatus.retro_reasons,
  };
}

export function getInvalidLeads(dataDir) {
  const leads = loadLeads(dataDir);
  return leads.filter((l) => isInvalidLeadStatus(l.status));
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

function renderRunRecapSection(run) {
  const lines = [];
  const modeTag = run.browser_mode ? ` · ${run.browser_mode}` : '';
  lines.push(`## 本轮巡航复盘（${run.date}${modeTag}）`);
  lines.push('');

  if (run.keywords && run.keywords.length > 0) {
    const formattedKws = run.keywords.map((k) => {
      const parts = [];
      if (k.added !== null && k.added !== undefined) parts.push(`新增 ${k.added}`);
      if (k.scanned !== null && k.scanned !== undefined) parts.push(`扫 ${k.scanned}`);
      if (k.noise_note) parts.push(k.noise_note);
      return parts.length > 0 ? `\`${k.term}\`（${parts.join('，')}）` : `\`${k.term}\``;
    });
    lines.push(`- **实际搜索词（${run.keywords.length} 组）**：${formattedKws.join('、')}`);
  }

  if (run.stats && Object.keys(run.stats).length > 0) {
    const statLabels = {
      scanned_posts: '扫描帖子',
      scanned_comments: '读取评论',
      added: '净增真买家',
      filtered_competitor: '过滤同行/KOL',
      filtered_cend: '过滤纯C端',
      filtered_expired: '拦截超期',
      skipped_duplicate: '跳过历史重复',
      seen_marked: '新增老帖缓存',
    };
    const parts = Object.entries(run.stats).map(([k, v]) => `${statLabels[k] || k} ${v}`);
    lines.push(`- **巡航漏斗**：${parts.join(' ｜ ')}`);
  }

  if (run.observations && run.observations.length > 0) {
    lines.push('- **生态与筛选观察**：');
    for (const obs of run.observations) {
      lines.push(`  - ${obs}`);
    }
  }

  if (run.next_keywords && run.next_keywords.length > 0) {
    lines.push(`- **下轮建议扩展词**：${run.next_keywords.map((k) => `\`${k}\``).join('、')}`);
  }

  return lines;
}

export function generateReport(dataDir, options = {}) {
  const { reportsDir, csvPath } = getLedgerPaths(dataDir);
  const customRegistry = loadCustomChannels(dataDir);
  const channel = options.channel ? normalizeChannel(options.channel, customRegistry) : '';
  const dateStr = options.date || todayDateString();
  const runId = options.runId || '';

  let runSummary = null;
  if (options.runSummary && typeof options.runSummary === 'object') {
    runSummary = recordRun(dataDir, options.runSummary, {
      channel: channel || undefined,
      run_id: runId || undefined,
      date: dateStr,
    }).run;
  }

  const { leads: allLeads, seenPosts, runs, retro } = loadStore(dataDir);
  const saved = saveStore(dataDir, allLeads, seenPosts, runs, {
    csvWriter: options.csvWriter,
    customRegistry,
    retro,
  });
  const retroStatus = computeRetroStatus(allLeads, runs, retro);

  if (!runSummary && runId) {
    runSummary = runs.find((r) => r.run_id === runId) || null;
  }

  let selected = allLeads.filter((l) => {
    if (runId) return l.run_id === runId;
    if (channel && normalizeChannel(l.channel, customRegistry) !== channel) return false;
    return l.found_date === dateStr;
  });

  selected = [...selected].sort((a, b) => {
    if (a.tier !== b.tier) return a.tier === 'A' ? -1 : 1;
    return String(a.buyer_name).localeCompare(String(b.buyer_name));
  });

  const tierACount = selected.filter((l) => l.tier === 'A').length;
  const tierBCount = selected.filter((l) => l.tier === 'B').length;
  const channelSlug = channel || 'all';
  const channelTitle = channel ? getChannelLabel(channel, customRegistry) : '全渠道';
  const reportPath = resolveUniqueReportPath(reportsDir, `${dateStr}-${channelSlug}`);

  const xhsTip =
    channel === 'xiaohongshu'
      ? '- **小红书链接提示**：若隔天打开原帖因 `xsec_token` 时效过期，请直接点「打开买家主页」快速定位该买家。'
      : null;

  const lines = [
    `# 寻客清单 · ${dateStr} · ${channelTitle}`,
    '',
    `- **本次入库**：共 **${selected.length}** 条真买家（**A 级 ${tierACount} 条** / **B 级 ${tierBCount} 条**）`,
    `- **累计总表**：\`${csvPath}\`（Excel / WPS 直接双击打开，已做 UTF-8 BOM、防同名误杀去重与 90 天防过期拦截）`,
    runId ? `- **批次 ID**：\`${runId}\`` : null,
    `- **使用提醒**：请按「打开原帖/主页 → 复制话术微调 → 人工粘贴回车发送 → 回 \`leads.csv\` 更新状态」执行；${COMMENT_POACH_GUARD_NOTE}，仅发 1 对 1 私信。`,
    xhsTip,
    retroStatus.retro_suggested
      ? `- **🔁 复盘提醒**：${retroStatus.retro_reasons.join('；')}——建议按 \`references/retro-sop.md\` 执行复盘，提炼经验并更新 \`learnings.md\`。`
      : null,
    saved.csvLocked ? `- **⚠️ 表格占锁提醒**：${saved.csvWarning}` : null,
    '',
    '---',
    '',
  ].filter((x) => x !== null);

  if (selected.length === 0) {
    lines.push('> 本次筛选条件下暂无新增入库线索。');
    lines.push('');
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
      } else if (lead.source_type === 'competitor_comment') {
        lines.push(`> ℹ️ **评论区提醒**：${COMMENT_POACH_GUARD_NOTE}，请直接发下方 1 对 1 私信。`);
        lines.push('');
      }

      if (lead.dm_draft) {
        const draftHeading =
          lead.source_type === 'public_listing'
            ? '**冷邮件 / 主动建联破冰草稿：**'
            : lead.source_type === 'tender_notice'
              ? '**招中标电联 / 商务对接破冰草稿：**'
              : '**1 对 1 私信草稿：**';
        lines.push(draftHeading);
        lines.push('```text');
        lines.push(lead.dm_draft);
        lines.push('```');
        lines.push('');
      }
      if (idx < selected.length - 1) {
        lines.push('---');
        lines.push('');
      }
    });
  }

  if (runSummary) {
    lines.push('---');
    lines.push('');
    lines.push(...renderRunRecapSection(runSummary));
    lines.push('');
  }

  fs.writeFileSync(reportPath, lines.join('\n'), 'utf8');
  return {
    report_path: reportPath,
    csv_path: csvPath,
    count: selected.length,
    tier_a: tierACount,
    tier_b: tierBCount,
    has_run_recap: Boolean(runSummary),
    runs_since_last_retro: retroStatus.runs_since_last_retro,
    unreviewed_invalid_count: retroStatus.unreviewed_invalid_count,
    retro_suggested: retroStatus.retro_suggested,
    retro_reasons: retroStatus.retro_reasons,
    csv_locked: saved.csvLocked,
    ...(saved.pendingCsvPath ? { pending_csv_path: saved.pendingCsvPath, csv_warning: saved.csvWarning } : {}),
  };
}

export function getInputSchemas() {
  return {
    append_batch_example: [
      {
        channel: 'xiaohongshu',
        tier: 'A',
        signal_date: '2026-12-18',
        region: '华南 / 马来西亚（仅填原文或公开业务资料自行披露的采购区域，不采 IP 属地）',
        buyer_name: '真实买家名称或品牌名',
        source_type: 'buyer_post | competitor_comment | public_listing | tender_notice',
        evidence_quote: '原文痛点/求购证据原句（来自公开讨论的短句请带《原帖标题》讨论：前缀；官网/标讯写明需求或项目要点）',
        angle: '简短切入建议',
        public_reply_draft: '仅 buyer_post 填 20~45 字纯干货软回复；其余 3 种场景留空自动填护栏提示',
        dm_draft: '差异化 1 对 1 私信 / 英文冷邮件 / 招中标电联破冰草稿（同批次错开句式，仅用白名单筹码）',
        post_url: 'https://www.xiaohongshu.com/explore/<id>?xsec_token=...',
        author_url: 'https://www.xiaohongshu.com/user/profile/<id>',
        notes: '补充观察备注（可选）',
        run_id: 'xhs-20261219-1',
      },
    ],
    mark_seen_example: [
      {
        channel: 'xiaohongshu',
        url: 'https://www.xiaohongshu.com/explore/<id>?xsec_token=...',
        reason: 'competitor_ad | cend | expired | irrelevant',
      },
    ],
    summary_file_example: {
      run_id: 'xhs-20261219-1',
      date: '2026-12-19',
      channel: 'xiaohongshu',
      browser_mode: 'Ego Lite',
      keywords: [{ term: '小批量 彩盒 定制 求推荐', scanned: 30, added: 2, noise_note: '可选噪音说明' }],
      stats: {
        scanned_posts: 15,
        scanned_comments: 120,
        added: 4,
        filtered_competitor: 8,
        filtered_cend: 2,
        filtered_expired: 1,
        skipped_duplicate: 0,
        seen_marked: 11,
      },
      observations: ['本轮生态与过滤观察'],
      next_keywords: ['下轮建议扩展词1', '下轮建议扩展词2'],
    },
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
  const rootDir = opts.dir ? String(opts.dir) : path.resolve(process.cwd(), 'lead-hunter-data');

  try {
    if (command === 'profiles') {
      console.log(JSON.stringify(listProfiles(rootDir), null, 2));
      return;
    }
    if (command === 'schema') {
      console.log(JSON.stringify(getInputSchemas(), null, 2));
      return;
    }

    const dataDir = resolveDataDir(rootDir, opts.profile ? String(opts.profile) : '');

    if (command === 'channels') {
      console.log(JSON.stringify(listChannels(dataDir), null, 2));
      return;
    }
    if (command === 'init') {
      console.log(JSON.stringify(initLedger(dataDir), null, 2));
      return;
    }
    if (command === 'keys') {
      const seenLimit =
        opts['seen-limit'] !== undefined ? Number(opts['seen-limit']) : DEFAULT_SEEN_LIMIT;
      console.log(
        JSON.stringify(
          getDedupKeys(dataDir, {
            channel: opts.channel ? String(opts.channel) : '',
            seenLimit: Number.isFinite(seenLimit) ? seenLimit : DEFAULT_SEEN_LIMIT,
          }),
          null,
          2,
        ),
      );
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
    if (command === 'record-run') {
      let rawText = '';
      if (opts.file) {
        rawText = fs.readFileSync(String(opts.file), 'utf8');
      } else if (opts.stdin) {
        rawText = fs.readFileSync(0, 'utf8');
      } else {
        throw new Error('record-run 命令必须提供 --file <summary.json> 或 --stdin');
      }
      const parsed = JSON.parse(rawText);
      const result = recordRun(dataDir, parsed, {
        channel: opts.channel ? String(opts.channel) : undefined,
        run_id: opts['run-id'] ? String(opts['run-id']) : undefined,
        date: opts.date ? String(opts.date) : undefined,
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    if (command === 'report') {
      let runSummary = null;
      if (opts['summary-file']) {
        runSummary = JSON.parse(fs.readFileSync(String(opts['summary-file']), 'utf8'));
      }
      const result = generateReport(dataDir, {
        channel: opts.channel ? String(opts.channel) : '',
        runId: opts['run-id'] ? String(opts['run-id']) : '',
        date: opts.date ? String(opts.date) : '',
        runSummary,
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    if (command === 'sync') {
      console.log(JSON.stringify(syncLedger(dataDir), null, 2));
      return;
    }
    if (command === 'stats') {
      console.log(
        JSON.stringify(
          getLedgerStats(dataDir, { channel: opts.channel ? String(opts.channel) : '' }),
          null,
          2,
        ),
      );
      return;
    }
    if (command === 'invalid') {
      const items = getInvalidLeads(dataDir);
      console.log(JSON.stringify({ count: items.length, leads: items }, null, 2));
      return;
    }
    if (command === 'mark-retro') {
      const result = markRetro(dataDir, {
        note: opts.note ? String(opts.note) : '',
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    console.error(
      '用法: node ledger.mjs <profiles|channels|schema|init|keys|append|mark-seen|record-run|report|sync|stats|invalid|mark-retro> --dir <rootDir> [--profile <slug>] [--channel <name>] [--file <json>|--stdin|--url <url>] [--summary-file <json>] [--max-age-days 90] [--seen-limit 200] [--run-id <id>] [--date YYYY-MM-DD] [--note <text>]',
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
