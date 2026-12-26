import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  COMMENT_POACH_GUARD_NOTE,
  COMPETITOR_NO_COMMENT_NOTE,
  CSV_BOM,
  NON_POST_NO_COMMENT_NOTE,
  RETRO_INVALID_THRESHOLD,
  RETRO_RUN_THRESHOLD,
  TENDER_NO_COMMENT_NOTE,
  appendLeads,
  canonicalizeUrl,
  computeDedupKey,
  computeRetroStatus,
  computeTextSimilarity,
  generateReport,
  getDedupKeys,
  getInvalidLeads,
  getInputSchemas,
  getLedgerStats,
  initLedger,
  isSpecificBuyerName,
  lintLeadDrafts,
  listChannels,
  listProfiles,
  loadCustomChannels,
  loadLeads,
  loadStore,
  markRetro,
  markSeenPosts,
  normalizeChannel,
  parseCsv,
  parseSignalDate,
  parseSimpleFrontmatter,
  recordRun,
  resolveDataDir,
  sanitizeProfileSlug,
  syncLedger,
} from '../skills/lead-hunter/scripts/ledger.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const SKILL_ROOT = path.join(REPO_ROOT, 'skills', 'lead-hunter');
const RETRO_SKILL_ROOT = path.join(REPO_ROOT, 'skills', 'workflow-retro');
const LEDGER_CLI = path.join(SKILL_ROOT, 'scripts', 'ledger.mjs');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lead-hunter-test-'));
}

test('Skill bundle has valid v0.5 frontmatter for lead-hunter and workflow-retro with all required files', () => {
  const skillMd = fs.readFileSync(path.join(SKILL_ROOT, 'SKILL.md'), 'utf8');
  assert.match(skillMd, /^---\r?\n[\s\S]*?name:\s*lead-hunter[\s\S]*?version:\s*0\.5\.0/);
  assert.match(skillMd, /workflow-retro/);
  assert.match(skillMd, /learnings\.md/);

  const retroSkillMd = fs.readFileSync(path.join(RETRO_SKILL_ROOT, 'SKILL.md'), 'utf8');
  assert.match(retroSkillMd, /^---\r?\n[\s\S]*?name:\s*workflow-retro[\s\S]*?version:\s*0\.5\.0/);
  assert.match(retroSkillMd, /本次提炼清单/);
  assert.match(retroSkillMd, /mark-retro/);
  assert.equal(fs.existsSync(path.join(RETRO_SKILL_ROOT, 'templates/learnings-template.md')), true);

  const requiredFiles = [
    'SKILL.md',
    'references/browser-sop.md',
    'references/outreach-rules.md',
    'references/channels/xiaohongshu.md',
    'references/channels/facebook.md',
    'references/channels/reddit.md',
    'references/channels/shopify-web.md',
    'references/channels/tender.md',
    'references/channels/douyin.md',
    'references/channels/linkedin.md',
    'references/channels/google-maps.md',
    'references/channels/zhihu.md',
    'references/channels/instagram-tiktok.md',
    'references/channels/_custom-template.md',
    'templates/profile-packaging.md',
    'templates/profile-equipment.md',
    'scripts/ledger.mjs',
  ];
  for (const rel of requiredFiles) {
    assert.equal(fs.existsSync(path.join(SKILL_ROOT, rel)), true, `Missing ${rel}`);
  }
});

test('URL canonicalization strips volatile tracking params while keeping identity', () => {
  const xhs1 = canonicalizeUrl(
    'https://www.xiaohongshu.com/explore/6760abcd1234567890abcdef?xsec_token=AAA111&xsec_source=pc_search',
  );
  const xhs2 = canonicalizeUrl(
    'https://xiaohongshu.com/explore/6760abcd1234567890abcdef?xsec_token=BBB222&utm_source=copy',
  );
  const xhs3 = canonicalizeUrl(
    'https://www.xiaohongshu.com/search_result/6760abcd1234567890abcdef?xsec_token=CCC333&xsec_source=',
  );
  const xhs4 = canonicalizeUrl(
    'https://www.xiaohongshu.com/discovery/item/6760abcd1234567890abcdef?xsec_token=DDD444',
  );
  assert.equal(xhs1, xhs2);
  assert.equal(xhs1, xhs3);
  assert.equal(xhs1, xhs4);
  assert.equal(xhs1, 'xiaohongshu.com/explore/6760abcd1234567890abcdef');

  const fb1 = canonicalizeUrl(
    'https://m.facebook.com/groups/12345/posts/98765/?fbclid=xyz123&__cft__[0]=abc&__tn__=%2CO%2CP-R',
  );
  const fb2 = canonicalizeUrl('https://www.facebook.com/groups/12345/posts/98765');
  assert.equal(fb1, fb2);
  assert.equal(fb1, 'facebook.com/groups/12345/posts/98765');

  // Reddit old/www/.json/slug and /u/ -> /user/
  const rd1 = canonicalizeUrl('https://old.reddit.com/r/smallbusiness/comments/1abcde/looking_for_box_supplier/.json');
  const rd2 = canonicalizeUrl('https://www.reddit.com/r/smallbusiness/comments/1abcde/?utm_source=share');
  assert.equal(rd1, rd2);
  assert.equal(rd1, 'reddit.com/r/smallbusiness/comments/1abcde');
  assert.equal(canonicalizeUrl('https://old.reddit.com/u/SkincareFounder'), 'reddit.com/user/skincarefounder');

  // Google Maps strips volatile @lat,lng,zoom viewport
  const gm1 = canonicalizeUrl('https://www.google.com/maps/place/Bean+Roasters/@3.1390,101.6869,17z');
  const gm2 = canonicalizeUrl('https://maps.google.com/maps/place/Bean+Roasters/@3.1400,101.6900,15z');
  assert.equal(gm1, gm2);
  assert.equal(gm1, 'google.com/maps/place/bean+roasters');

  // Douyin keeps modal_id while stripping enter_from; LinkedIn/IG/Shopify strip tracking params
  assert.equal(
    canonicalizeUrl('https://www.douyin.com/search/abc?modal_id=74123456&enter_from=search_result&from_gid=1'),
    'douyin.com/search/abc?modal_id=74123456',
  );
  assert.equal(
    canonicalizeUrl('https://www.linkedin.com/in/jane-founder/?trk=public_profile&lipi=urn%3Ali&rcm=123'),
    'linkedin.com/in/jane-founder',
  );
  assert.equal(
    canonicalizeUrl('https://www.instagram.com/aurabotanical/?igsh=MzRlODBiNWFlZA=='),
    'instagram.com/aurabotanical',
  );
  assert.equal(
    canonicalizeUrl('https://aurabotanical.com/products/serum?srsltid=AfmBOo123&variant=9988'),
    'aurabotanical.com/products/serum',
  );
});

test('parseSignalDate accurately parses ISO, Xiaohongshu Chinese, and Facebook English dates', () => {
  const ref = '2026-12-18';
  assert.equal(parseSignalDate('编辑于 2026-11-18', ref).ageDays, 30);
  assert.equal(parseSignalDate('2025-06-01', ref).ageDays > 365, true);
  assert.equal(parseSignalDate('刚刚', ref).ageDays, 0);
  assert.equal(parseSignalDate('昨天', ref).ageDays, 1);
  assert.equal(parseSignalDate('5天前', ref).ageDays, 5);
  assert.equal(parseSignalDate('2周前', ref).ageDays, 14);
  assert.equal(parseSignalDate('2个月前', ref).ageDays, 60);
  assert.equal(parseSignalDate('4个月前', ref).ageDays, 120);
  assert.equal(parseSignalDate('1年前', ref).ageDays, 365);
  assert.equal(parseSignalDate('半年前', ref).ageDays, 180);
  assert.equal(parseSignalDate('11-18', ref).normalizedDate, '2026-11-18');
  assert.equal(parseSignalDate('11-18', ref).ageDays, 30);
  assert.equal(parseSignalDate('12-25', ref).normalizedDate, '2025-12-25');
  assert.equal(parseSignalDate('3d', ref).ageDays, 3);
  assert.equal(parseSignalDate('2w', ref).ageDays, 14);
  assert.equal(parseSignalDate('4mo', ref).ageDays, 120);
  assert.equal(parseSignalDate('1y', ref).ageDays, 365);
  assert.equal(parseSignalDate('2 months ago', ref).ageDays, 60);
  assert.equal(parseSignalDate('Nov 18, 2026', ref).ageDays, 30);
  assert.equal(parseSignalDate('Oct 2, 2025', ref).ageDays > 400, true);
});

test('90-day freshness gate rejects expired posts/comments while allowing fresh comments', () => {
  const tmp = makeTempDir();
  try {
    const res = appendLeads(
      tmp,
      [
        {
          channel: 'xiaohongshu',
          tier: 'A',
          buyer_name: '一年前老帖主',
          source_type: 'buyer_post',
          signal_date: '1年前',
          evidence_quote: '去年找彩盒厂打样求推荐',
          post_url: 'https://www.xiaohongshu.com/explore/670011112222333344445555?xsec_token=OLD1',
        },
        {
          channel: 'facebook',
          tier: 'A',
          buyer_name: 'Old FB Poster',
          source_type: 'buyer_post',
          signal_date: '4 months ago',
          evidence_quote: 'Looking for rigid cosmetic box supplier',
          post_url: 'https://www.facebook.com/groups/1/posts/old1',
        },
        {
          channel: 'xiaohongshu',
          tier: 'A',
          buyer_name: '爆款旧帖下的新评论买家',
          source_type: 'competitor_comment',
          signal_date: '5天前',
          evidence_quote: '《美妆彩盒避坑指南》评论：同问！我这个月要做 1000 个护肤彩盒求推荐厂',
          post_url: 'https://www.xiaohongshu.com/explore/6500aaaa1111222233334444?xsec_token=FRESH1',
          author_url: 'https://www.xiaohongshu.com/user/profile/5f1234567890abcdef123456',
        },
      ],
      { found_date: '2026-12-18' },
    );

    assert.equal(res.added_count, 1);
    assert.equal(res.expired_count, 2);
    assert.equal(res.rejected_count, 0);
    const leads = loadLeads(tmp);
    assert.equal(leads[0].buyer_name, '爆款旧帖下的新评论买家');
    assert.equal(leads[0].signal_date, '2026-12-13');
    assert.equal(leads[0].public_reply_draft, COMMENT_POACH_GUARD_NOTE);
    assert.equal(COMPETITOR_NO_COMMENT_NOTE, COMMENT_POACH_GUARD_NOTE);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Prevents false-positive dedup on momo, single-emoji handles, and distinct author_urls with identical names', () => {
  assert.equal(isSpecificBuyerName('momo'), false);
  assert.equal(isSpecificBuyerName('😴'), false);
  assert.equal(isSpecificBuyerName('😀😀'), false);
  assert.equal(isSpecificBuyerName('Anonymous member'), false);
  assert.equal(isSpecificBuyerName('小红薯671B612C'), true);
  assert.equal(isSpecificBuyerName('林小姐护肤品牌'), true);

  const tmp = makeTempDir();
  try {
    // 1. Two distinct accounts BOTH named "momo" or "😴" or same business name -> MUST NOT collide!
    const distinctAccounts = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        buyer_name: 'momo',
        evidence_quote: '想开新中式馒头店求商用和面机推荐',
        post_url: 'https://www.xiaohongshu.com/explore/6b0000010000000000000001?xsec_token=A1',
        author_url: 'https://www.xiaohongshu.com/user/profile/5a018f834eacab3dabe5cfc6',
      },
      {
        channel: 'xiaohongshu',
        buyer_name: 'momo',
        evidence_quote: '打算在成都开面包房求商用烤箱品牌对比',
        post_url: 'https://www.xiaohongshu.com/explore/6b0000010000000000000001?xsec_token=A1',
        author_url: 'https://www.xiaohongshu.com/user/profile/5a018f834eacab3dabe59999',
      },
      {
        channel: 'xiaohongshu',
        buyer_name: '😴',
        evidence_quote: '求购一整套烘焙店商用设备',
        post_url: 'https://www.xiaohongshu.com/explore/6b0000020000000000000002?xsec_token=A2',
        author_url: 'https://www.xiaohongshu.com/user/profile/65899d6e000000002200b154',
      },
      {
        channel: 'xiaohongshu',
        buyer_name: '😴',
        evidence_quote: '私房转门店求推荐商用风炉',
        post_url: 'https://www.xiaohongshu.com/explore/6b0000030000000000000003?xsec_token=A3',
        author_url: 'https://www.xiaohongshu.com/user/profile/65899d6e0000000022009999',
      },
      {
        channel: 'xiaohongshu',
        buyer_name: '陈总烘焙店',
        evidence_quote: '华南开分店要增补两台商用烤箱',
        post_url: 'https://www.xiaohongshu.com/explore/6b0000040000000000000004?xsec_token=A4',
        author_url: 'https://www.xiaohongshu.com/user/profile/658900000000000000000001',
      },
      {
        channel: 'xiaohongshu',
        buyer_name: '陈总烘焙店',
        evidence_quote: '东北新店筹备求商用和面机推荐',
        post_url: 'https://www.xiaohongshu.com/explore/6b0000050000000000000005?xsec_token=A5',
        author_url: 'https://www.xiaohongshu.com/user/profile/658900000000000000000002',
      },
    ]);
    assert.equal(distinctAccounts.added_count, 6);
    assert.equal(distinctAccounts.duplicate_count, 0);

    // 2. Two unnamed/generic "momo" or "Anonymous member" WITHOUT author_url on DIFFERENT posts -> MUST NOT collide!
    const genericNoUrl = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        buyer_name: 'momo',
        evidence_quote: '无主页链接的 momo 买家 1',
        post_url: 'https://www.xiaohongshu.com/explore/6b0000060000000000000006?xsec_token=A6',
      },
      {
        channel: 'xiaohongshu',
        buyer_name: 'momo',
        evidence_quote: '无主页链接的 momo 买家 2',
        post_url: 'https://www.xiaohongshu.com/explore/6b0000070000000000000007?xsec_token=A7',
      },
      {
        channel: 'facebook',
        buyer_name: 'Anonymous member',
        evidence_quote: 'Looking for custom rigid gift box supplier in Q1',
        post_url: 'https://www.facebook.com/groups/100/posts/1001',
      },
      {
        channel: 'facebook',
        buyer_name: 'Anonymous member',
        evidence_quote: 'Need 500 cosmetic boxes low MOQ for skincare launch',
        post_url: 'https://www.facebook.com/groups/100/posts/1002',
      },
    ]);
    assert.equal(genericNoUrl.added_count, 4);

    // 3. Missing-to-present author_url backfill STILL works for specific buyer names
    const first = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        buyer_name: '林小姐护肤品牌',
        evidence_quote: '自创护肤第一批只要 800 个彩盒，求推荐能小批打样的纸盒厂',
        post_url: 'https://www.xiaohongshu.com/explore/6760abcd1234567890abcdef?xsec_token=VALID_TOKEN_123',
      },
    ]);
    assert.equal(first.added_count, 1);

    const second = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        buyer_name: '林小姐护肤品牌',
        evidence_quote: '又发了一条求护肤礼盒印刷厂',
        post_url: 'https://www.xiaohongshu.com/explore/6760ffffffffffffffffffff?xsec_token=NEW_TOK',
        author_url: 'https://www.xiaohongshu.com/user/profile/5f112233445566778899aabb?xsec_token=AAA',
      },
    ]);
    assert.equal(second.added_count, 0);
    assert.equal(second.duplicate_count, 1);
    assert.equal(second.duplicates[0].reason, 'buyer_name');
    assert.equal(second.duplicates[0].backfilled_author_url, true);

    // 4. Renamed buyer with same author_url -> caught by author_url
    const third = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        buyer_name: '林小姐已改名新账号',
        evidence_quote: '再发一条找保健品盒子打样',
        post_url: 'https://www.xiaohongshu.com/explore/6760eeee1111222233334444?xsec_token=TOK3',
        author_url: 'https://www.xiaohongshu.com/user/profile/5f112233445566778899aabb?xsec_token=BBB',
      },
    ]);
    assert.equal(third.added_count, 0);
    assert.equal(third.duplicate_count, 1);
    assert.equal(third.duplicates[0].reason, 'author_url');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Excel/WPS CSV file lock (EBUSY) falls back to leads.pending.csv and sync recovers cleanly', () => {
  const tmp = makeTempDir();
  try {
    initLedger(tmp);
    const busyWriter = () => {
      const err = new Error('EBUSY: resource busy or locked');
      err.code = 'EBUSY';
      throw err;
    };

    const res = appendLeads(
      tmp,
      [
        {
          channel: 'xiaohongshu',
          tier: 'A',
          buyer_name: '锁表测试买家',
          evidence_quote: '急找商用揉面机厂家打样看货',
          post_url: 'https://www.xiaohongshu.com/explore/6b9999990000000000000001?xsec_token=LOCK1',
          author_url: 'https://www.xiaohongshu.com/user/profile/6b9999990000000000000099',
        },
      ],
      { csvWriter: busyWriter },
    );

    assert.equal(res.added_count, 1);
    assert.equal(res.csv_locked, true);
    assert.equal(fs.existsSync(res.pending_csv_path), true);
    assert.match(res.csv_warning, /EBUSY/);
    assert.equal(loadLeads(tmp).length, 1);

    // Once user closes Excel, sync writes leads.csv and removes leads.pending.csv
    const synced = syncLedger(tmp);
    assert.equal(synced.synced, true);
    assert.equal(synced.csv_locked, false);
    assert.equal(fs.existsSync(res.pending_csv_path), false);
    const csvRows = parseCsv(fs.readFileSync(synced.csv_path, 'utf8'));
    assert.equal(csvRows.length, 2);
    assert.equal(csvRows[1][6], '锁表测试买家');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Draft & context quality lint emits non-blocking warnings for banned words, spam templates, similarity, short evidence, and generic handles', () => {
  const tmp = makeTempDir();
  try {
    const similarBase =
      '你好呀，刷到你在问烘焙设备的事～我们是做了十几年的烘焙设备源头工厂，揉面机、烤箱都是自己生产的，方便的话可以来厂里现场看货试机，不着急定。';
    const similarCopy =
      '你好呀，刷到你在问商用烤箱的事～我们是做了十几年的烘焙设备源头工厂，揉面机、烤箱都是自己生产的，方便的话可以来厂里现场看货试机，不着急定。';
    assert.ok(computeTextSimilarity(similarBase, similarCopy) >= 0.55);

    const res = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        buyer_name: 'momo',
        source_type: 'buyer_post',
        evidence_quote: '准备开烘焙店求推荐靠谱商用烤箱厂',
        public_reply_draft: '我们源头厂家直供，加V发你报价！',
        dm_draft: similarBase,
        post_url: 'https://www.xiaohongshu.com/explore/6b7000010000000000000001?xsec_token=L1',
      },
      {
        channel: 'xiaohongshu',
        buyer_name: '评论截流短证据买家',
        source_type: 'competitor_comment',
        evidence_quote: '整个下来要多少钱？',
        dm_draft: similarCopy,
        post_url: 'https://www.xiaohongshu.com/explore/6b7000020000000000000002?xsec_token=L2',
        author_url: 'https://www.xiaohongshu.com/user/profile/5f7000020000000000000002',
      },
      {
        channel: 'facebook',
        buyer_name: 'Indie Beauty Brand',
        source_type: 'buyer_post',
        evidence_quote: 'Launching organic skincare line and need 1000 custom rigid boxes',
        dm_draft:
          'Dear Sir/Madam, we are a leading manufacturer in China offering high quality, competitive price for custom boxes.',
        post_url: 'https://www.facebook.com/groups/777/posts/888',
        author_url: 'https://www.facebook.com/indie.beauty.brand',
      },
    ]);

    // All 3 valid leads are saved (warnings are non-blocking!)
    assert.equal(res.added_count, 3);
    const codes = new Set(res.warnings.map((w) => w.code));
    assert.equal(codes.has('xhs_comment_banned_word'), true);
    assert.equal(codes.has('generic_name_missing_author_url'), true);
    assert.equal(codes.has('short_contextless_evidence'), true);
    assert.equal(codes.has('dm_too_similar'), true);
    assert.equal(codes.has('fb_spam_template'), true);

    // Distinct well-crafted lead produces zero warnings
    const cleanWarnings = lintLeadDrafts(
      {
        channel: 'xiaohongshu',
        buyer_name: '杭州甜品工作室主理人',
        source_type: 'competitor_comment',
        evidence_quote: '《45㎡单人面包房设备搭配》评论：这套风炉和平炉加起来大概要配多大功率？',
        dm_draft: '刚看到你在问45平工作室的用电和风炉搭配，单相电还是三相电差别挺大，方便的话按你主打品项帮你核一下清单。',
        author_url: 'https://www.xiaohongshu.com/user/profile/5f7000090000000000000009',
      },
      loadLeads(tmp),
    );
    assert.equal(cleanWarnings.length, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Channel-filtered keys, bounded seen_posts, runs keyword history, and stats CLI', () => {
  const tmp = makeTempDir();
  try {
    appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        tier: 'A',
        buyer_name: '小红书买家1',
        evidence_quote: '开面包店筹备设备清单求商用和面机推荐',
        post_url: 'https://www.xiaohongshu.com/explore/6b8000010000000000000001?xsec_token=X1',
      },
      {
        channel: 'facebook',
        tier: 'B',
        buyer_name: 'FB Buyer 1',
        evidence_quote: 'Need 1000 custom cosmetic tuck boxes low MOQ',
        post_url: 'https://www.facebook.com/groups/1/posts/901',
      },
    ]);

    markSeenPosts(tmp, [
      { channel: 'xiaohongshu', url: 'https://www.xiaohongshu.com/explore/6b8000020000000000000002?xsec_token=S1', reason: 'cend' },
      { channel: 'xiaohongshu', url: 'https://www.xiaohongshu.com/explore/6b8000030000000000000003?xsec_token=S2', reason: 'competitor' },
      { channel: 'xiaohongshu', url: 'https://www.xiaohongshu.com/explore/6b8000040000000000000004?xsec_token=S3', reason: 'expired' },
      { channel: 'facebook', url: 'https://www.facebook.com/groups/1/posts/902?fbclid=xyz', reason: 'competitor' },
    ]);

    recordRun(tmp, {
      run_id: '2026-12-18-xhs-01',
      date: '2026-12-18',
      channel: 'xiaohongshu',
      browser_mode: 'ego-lite',
      keywords: [
        { term: '开烘焙店 设备清单', scanned: 25, added: 4 },
        { term: '和面机 踩坑', scanned: 30, added: 0, noise_note: '90%家用厨师机' },
      ],
      stats: { scanned_posts: 37, scanned_comments: 371, added: 4 },
      observations: ['评论截流占比达到一半'],
      next_keywords: ['私房转门店 设备', '烘焙店 换烤箱'],
    });

    const xhsKeys = JSON.parse(
      execFileSync(
        process.execPath,
        [LEDGER_CLI, 'keys', '--dir', tmp, '--channel', 'xiaohongshu', '--seen-limit', '2'],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(xhsKeys.channel, 'xiaohongshu');
    assert.equal(xhsKeys.total, 1);
    assert.equal(xhsKeys.total_all_channels, 2);
    assert.equal(xhsKeys.seen_posts_count, 3);
    assert.equal(xhsKeys.seen_posts_returned, 2);
    assert.equal(xhsKeys.seen_post_urls.length, 2);
    assert.equal(xhsKeys.seen_post_urls[0], 'xiaohongshu.com/explore/6b8000040000000000000004');
    assert.equal(xhsKeys.keyword_history.effective_keywords[0].term, '开烘焙店 设备清单');
    assert.equal(xhsKeys.keyword_history.zero_yield_keywords[0].term, '和面机 踩坑');
    assert.ok(xhsKeys.keyword_history.suggested_next_keywords.includes('私房转门店 设备'));

    const stats = JSON.parse(
      execFileSync(process.execPath, [LEDGER_CLI, 'stats', '--dir', tmp], { encoding: 'utf8' }),
    );
    assert.equal(stats.total_leads, 2);
    assert.equal(stats.by_channel.xiaohongshu, 1);
    assert.equal(stats.by_channel.facebook, 1);
    assert.equal(stats.runs_count, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Multi-profile isolation keeps default and named profiles separate and blocks path traversal', () => {
  assert.throws(() => sanitizeProfileSlug('../escape'), /非法/);
  assert.throws(() => sanitizeProfileSlug('a/b'), /非法/);
  assert.equal(sanitizeProfileSlug('default'), '');
  assert.equal(sanitizeProfileSlug('packaging'), 'packaging');
  assert.equal(sanitizeProfileSlug('烘焙设备'), '烘焙设备');

  const root = makeTempDir();
  try {
    // Default root profile (backward-compatible)
    initLedger(root);
    fs.writeFileSync(path.join(root, 'my-profile.md'), '# 我的业务画像（烘焙机器）\n', 'utf8');
    appendLeads(root, [
      {
        channel: 'xiaohongshu',
        buyer_name: '默认档案烘焙买家',
        evidence_quote: '准备开面包店求商用烤箱推荐',
        post_url: 'https://www.xiaohongshu.com/explore/6b6000010000000000000001?xsec_token=P1',
      },
    ]);

    // Named profile via CLI --profile packaging
    const pkgDir = resolveDataDir(root, 'packaging');
    execFileSync(process.execPath, [LEDGER_CLI, 'init', '--dir', root, '--profile', 'packaging'], {
      encoding: 'utf8',
    });
    fs.writeFileSync(path.join(pkgDir, 'my-profile.md'), '# 我的业务画像（纸质彩盒礼盒）\n', 'utf8');
    const batchFile = path.join(root, 'pkg-batch.json');
    fs.writeFileSync(
      batchFile,
      JSON.stringify([
        {
          channel: 'facebook',
          buyer_name: 'Packaging Buyer',
          evidence_quote: 'Need 1000 custom rigid cosmetic boxes',
          post_url: 'https://www.facebook.com/groups/5/posts/55',
        },
      ]),
      'utf8',
    );
    execFileSync(
      process.execPath,
      [LEDGER_CLI, 'append', '--dir', root, '--profile', 'packaging', '--file', batchFile],
      { encoding: 'utf8' },
    );

    // Ensure complete isolation
    assert.equal(loadLeads(root).length, 1);
    assert.equal(loadLeads(pkgDir).length, 1);
    assert.equal(loadLeads(root)[0].buyer_name, '默认档案烘焙买家');
    assert.equal(loadLeads(pkgDir)[0].buyer_name, 'Packaging Buyer');

    const listed = JSON.parse(
      execFileSync(process.execPath, [LEDGER_CLI, 'profiles', '--dir', root], { encoding: 'utf8' }),
    );
    assert.equal(listed.count, 2);
    const defProfile = listed.profiles.find((p) => p.slug === 'default');
    const pkgProfile = listed.profiles.find((p) => p.slug === 'packaging');
    assert.equal(defProfile.total_leads, 1);
    assert.match(defProfile.title, /烘焙机器/);
    assert.equal(pkgProfile.total_leads, 1);
    assert.match(pkgProfile.title, /纸质彩盒礼盒/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Rejects hallucinated leads missing evidence quote or valid direct URL', () => {
  const tmp = makeTempDir();
  try {
    const res = appendLeads(tmp, [
      {
        channel: 'facebook',
        buyer_name: 'Missing Evidence',
        evidence_quote: 'hi',
        post_url: 'https://www.facebook.com/groups/123/posts/456',
      },
      {
        channel: 'facebook',
        buyer_name: 'Missing URL',
        evidence_quote: 'Looking for 1000 custom cosmetic boxes with foil stamping',
        post_url: 'not-a-url',
        author_url: '',
      },
    ]);
    assert.equal(res.added_count, 0);
    assert.equal(res.rejected_count, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Preserves manual Excel/WPS edits and smoothly upgrades schema_version 2 stores to v3', () => {
  const tmp = makeTempDir();
  try {
    // Seed a legacy v2 leads.json without runs field
    fs.writeFileSync(
      path.join(tmp, 'leads.json'),
      JSON.stringify({
        schema_version: 2,
        total: 1,
        leads: [
          {
            dedup_key: 'facebook::author::facebook.com/sarah.skincare',
            found_date: '2026-12-18',
            signal_date: '2026-12-04',
            channel: 'facebook',
            tier: 'A',
            region: 'US',
            buyer_name: 'Sarah Skincare',
            source_type: 'buyer_post',
            evidence_quote: 'Looking for low MOQ custom skincare box supplier for Q1 launch',
            angle: '',
            public_reply_draft: '',
            dm_draft: 'Hey Sarah, saw your post about skincare boxes.\nHappy to share photos!',
            post_url: 'https://www.facebook.com/groups/111/posts/222',
            author_url: 'https://www.facebook.com/sarah.skincare',
            status: '待联系',
            notes: '',
            run_id: 'fb-1',
          },
        ],
        seen_posts: [{ channel: 'facebook', canonical_url: 'facebook.com/groups/111/posts/999', reason: 'competitor', seen_at: '2026-12-18' }],
      }),
      'utf8',
    );
    const synced = syncLedger(tmp);
    const rawCsv = fs.readFileSync(synced.csv_path, 'utf8');
    assert.equal(rawCsv.startsWith(CSV_BOM), true);
    const updatedCsv = rawCsv.replace(',待联系,,fb-1', ',无效,塑料瓶采购非纸盒,fb-1');
    fs.writeFileSync(synced.csv_path, updatedCsv, 'utf8');

    const second = appendLeads(tmp, [
      {
        channel: 'facebook',
        tier: 'B',
        signal_date: '5d',
        buyer_name: 'Tom Supplements',
        source_type: 'buyer_post',
        evidence_quote: 'Need 2000 custom rigid boxes for supplement gift set',
        dm_draft: 'Hi Tom, noticed your supplement gift box request — happy to share real rigid box photos.',
        post_url: 'https://www.facebook.com/groups/111/posts/333',
        author_url: 'https://www.facebook.com/tom.supplements',
        run_id: 'fb-2',
      },
    ]);
    assert.equal(second.added_count, 1);

    const store = loadStore(tmp);
    assert.equal(store.seenPosts.length, 1);
    assert.deepEqual(store.runs, []);
    const sarah = store.leads.find((l) => l.buyer_name === 'Sarah Skincare');
    assert.equal(sarah.status, '无效');
    assert.equal(sarah.notes, '塑料瓶采购非纸盒');

    const invalid = getInvalidLeads(tmp);
    assert.equal(invalid.length, 1);
    assert.equal(invalid[0].buyer_name, 'Sarah Skincare');

    const parsedRows = parseCsv(fs.readFileSync(second.csv_path, 'utf8'));
    const dmColIdx = parsedRows[0].indexOf('私信草稿');
    assert.equal(parsedRows.length, 3);
    assert.match(parsedRows[1][dmColIdx], /Hey Sarah[\s\S]*Happy to share photos!/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Generates sorted Markdown reports with native run recap and clean separators via CLI', () => {
  const tmp = makeTempDir();
  try {
    initLedger(tmp);
    const batchPath = path.join(tmp, 'batch.json');
    fs.writeFileSync(
      batchPath,
      JSON.stringify([
        {
          channel: 'xiaohongshu',
          tier: 'B',
          signal_date: '2026-12-10',
          buyer_name: 'B级茶礼买家',
          source_type: 'competitor_comment',
          evidence_quote: '《高端茶礼包装分享》评论：求问做茶叶礼盒大概起订量多少',
          dm_draft: '哈喽，看到你在问茶叶礼盒起订量，我们支持小批打样，方便的话按你盒型发几张实拍参考。',
          post_url: 'https://www.xiaohongshu.com/explore/676011112222333344445555?xsec_token=T1',
          found_date: '2026-12-18',
          run_id: 'r1',
        },
        {
          channel: 'xiaohongshu',
          tier: 'A',
          signal_date: '2026-12-16',
          buyer_name: 'A级护肤品牌主',
          source_type: 'buyer_post',
          evidence_quote: '急找能做烫金UV护肤彩盒的厂，下周要打样',
          public_reply_draft: '烫金加UV建议先确认纸张克重和覆膜工艺，打样不容易起翘。',
          dm_draft: '看到你下周要打样护肤彩盒，烫金和UV对纸张覆膜挺挑的，需要的话我可以先发几款同结构盒型实拍给你核对工艺。',
          post_url: 'https://www.xiaohongshu.com/explore/6760aaaa1111222233334444?xsec_token=T2',
          author_url: 'https://www.xiaohongshu.com/user/profile/5f0000111122223333445566',
          found_date: '2026-12-18',
          run_id: 'r1',
        },
      ]),
      'utf8',
    );

    const summaryPath = path.join(tmp, 'summary.json');
    fs.writeFileSync(
      summaryPath,
      JSON.stringify({
        browser_mode: 'ego-lite',
        keywords: [
          { term: '护肤彩盒 打样 避坑', scanned: 20, added: 1 },
          { term: '茶叶礼盒 起订量', scanned: 18, added: 1 },
        ],
        stats: { scanned_posts: 38, scanned_comments: 210, added: 2, seen_marked: 15 },
        observations: ['评论截流贡献了 50% 线索'],
        next_keywords: ['小批量 彩盒 推荐'],
      }),
      'utf8',
    );

    const cliAppend = JSON.parse(
      execFileSync(
        process.execPath,
        [LEDGER_CLI, 'append', '--dir', tmp, '--file', batchPath, '--max-age-days', '90'],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(cliAppend.added_count, 2);

    const rep1 = JSON.parse(
      execFileSync(
        process.execPath,
        [
          LEDGER_CLI,
          'report',
          '--dir',
          tmp,
          '--channel',
          'xiaohongshu',
          '--run-id',
          'r1',
          '--date',
          '2026-12-18',
          '--summary-file',
          summaryPath,
        ],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(rep1.count, 2);
    assert.equal(rep1.tier_a, 1);
    assert.equal(rep1.tier_b, 1);
    assert.equal(rep1.has_run_recap, true);

    const md = fs.readFileSync(rep1.report_path, 'utf8');
    const posA = md.indexOf('A级护肤品牌主');
    const posB = md.indexOf('B级茶礼买家');
    assert.ok(posA > 0 && posB > posA, 'A-tier leads should appear before B-tier leads');
    assert.match(md, /发布:2026-12-16/);
    assert.match(md, /非本人主帖评论区勿留评/);
    assert.match(md, /xsec_token=T2/);
    assert.match(md, /小红书链接提示/);
    assert.match(md, /## 本轮巡航复盘（2026-12-18 · ego-lite）/);
    assert.match(md, /护肤彩盒 打样 避坑/);
    assert.match(md, /小批量 彩盒 推荐/);
    assert.equal(/---\r?\n\r?\n---/.test(md), false, 'Should not emit duplicate horizontal rules');

    // Run metadata persisted in leads.json for future keyword history
    const keysAfter = getDedupKeys(tmp, { channel: 'xiaohongshu' });
    assert.equal(keysAfter.runs_count, 1);
    assert.equal(keysAfter.keyword_history.effective_keywords.length, 2);

    const rep2 = generateReport(tmp, { channel: 'xiaohongshu', runId: 'r1', date: '2026-12-18' });
    assert.notEqual(rep2.report_path, rep1.report_path);
    assert.match(rep2.report_path, /2026-12-18-xiaohongshu-2\.md$/);

    const key = computeDedupKey({
      channel: 'Facebook',
      post_url: 'https://www.facebook.com/groups/1/posts/2/?fbclid=abc',
      buyer_name: 'Alice',
    });
    assert.equal(key, 'facebook::post::facebook.com/groups/1/posts/2::alice');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('schema CLI outputs complete input examples and keys stays strictly read-only without creating empty dirs', () => {
  const schemaOut = JSON.parse(
    execFileSync(process.execPath, [LEDGER_CLI, 'schema'], { encoding: 'utf8' }),
  );
  assert.deepEqual(schemaOut, getInputSchemas());
  assert.equal(Array.isArray(schemaOut.append_batch_example), true);
  assert.equal(Array.isArray(schemaOut.mark_seen_example), true);
  assert.equal(typeof schemaOut.summary_file_example.stats, 'object');

  const tmp = makeTempDir();
  try {
    const nonexistentProfileDir = resolveDataDir(tmp, 'never-initialized');
    const keysOut = JSON.parse(
      execFileSync(
        process.execPath,
        [LEDGER_CLI, 'keys', '--dir', tmp, '--profile', 'never-initialized', '--channel', 'xiaohongshu'],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(keysOut.total, 0);
    assert.equal(fs.existsSync(nonexistentProfileDir), false, 'keys must not create empty profile dir');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Omni-channel aliases, 4 source_type guardrails (public_listing & tender_notice), Reddit/length lint, and custom channels', () => {
  assert.equal(normalizeChannel('红迪'), 'reddit');
  assert.equal(normalizeChannel('知乎'), 'zhihu');
  assert.equal(normalizeChannel('谷歌地图'), 'google_maps');
  assert.equal(normalizeChannel('ccgp'), 'tender');
  assert.equal(normalizeChannel('ins'), 'instagram');
  assert.equal(normalizeChannel('my_custom_forum'), 'my_custom_forum');

  const tmp = makeTempDir();
  try {
    const longEnglishDm = Array.from({ length: 150 }, (_, i) => `word${i}`).join(' ');
    const res = appendLeads(tmp, [
      {
        channel: 'shopify',
        tier: 'A',
        buyer_name: 'Aura Botanical',
        source_type: 'public_listing',
        evidence_quote: 'Independent organic skincare Shopify store selling 30ml serum gift sets; hello@aurabotanical.com',
        public_reply_draft: 'should be overwritten',
        dm_draft: longEnglishDm,
        post_url: 'https://aurabotanical.com/pages/contact?srsltid=xyz',
        author_url: 'https://aurabotanical.com',
        run_id: 'omni-1',
      },
      {
        channel: '招中标',
        tier: 'A',
        signal_date: '2026-12-10',
        buyer_name: '某某食品礼品有限公司',
        source_type: 'tender_notice',
        evidence_quote: '【中标公告】2026年春节慰问礼盒采购项目｜中标额 68 万元｜含定制精品礼盒',
        dm_draft: '您好，在公开中标公告看到贵司中标春节礼盒项目，我们是源头纸盒印刷厂，支持小批打样与批量供货。',
        post_url: 'https://www.ccgp.gov.cn/cggg/dfgg/zbgg/202612/t20261210_99999.htm',
        run_id: 'omni-1',
      },
      {
        channel: 'reddit',
        tier: 'A',
        signal_date: '2026-12-15',
        buyer_name: 'SkincareFounder',
        source_type: 'buyer_post',
        evidence_quote: 'Looking for low MOQ custom rigid skincare box supplier (500 units first batch)',
        public_reply_draft: 'We are a direct manufacturer, DM me for quotes!',
        dm_draft: 'Hey SkincareFounder, saw your r/shopify post on rigid box MOQs — happy to share real finish photos.',
        post_url: 'https://www.reddit.com/r/shopify/comments/1abcde/looking_for_rigid_box/',
        author_url: 'https://www.reddit.com/user/SkincareFounder',
        run_id: 'omni-1',
      },
    ], { found_date: '2026-12-19' });

    assert.equal(res.added_count, 3);
    const codes = new Set(res.warnings.map((w) => w.code));
    assert.equal(codes.has('reddit_self_promo_comment'), true);
    assert.equal(codes.has('cold_email_too_long'), true);

    const leads = loadLeads(tmp);
    const shopifyLead = leads.find((l) => l.channel === 'shopify');
    const tenderLead = leads.find((l) => l.channel === 'tender');
    assert.equal(shopifyLead.public_reply_draft, NON_POST_NO_COMMENT_NOTE);
    assert.equal(tenderLead.public_reply_draft, TENDER_NO_COMMENT_NOTE);

    const stats = getLedgerStats(tmp);
    assert.equal(stats.by_source_type.public_listing, 1);
    assert.equal(stats.by_source_type.tender_notice, 1);
    assert.equal(stats.by_source_type.buyer_post, 1);

    const rep = generateReport(tmp, { runId: 'omni-1', date: '2026-12-19' });
    const md = fs.readFileSync(rep.report_path, 'utf8');
    assert.match(md, /\*\*冷邮件 \/ 主动建联破冰草稿：\*\*/);
    assert.match(md, /\*\*招中标电联 \/ 商务对接破冰草稿：\*\*/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Custom channel cards drive Chinese labels, alias resolution, default source_type, strip_query_params dedup, and channels CLI', () => {
  const parsedFm = parseSimpleFrontmatter(`---
channel: canton_fair
label: "广交会展商名录"
aliases:
  - 广交会
  - 展商名录
mode: mode1_public
default_source_type: public_listing
strip_query_params: [page, trace_id, from_list]
---
# 广交会展商名录
`);
  assert.equal(parsedFm.channel, 'canton_fair');
  assert.equal(parsedFm.label, '广交会展商名录');
  assert.deepEqual(parsedFm.aliases, ['广交会', '展商名录']);
  assert.deepEqual(parsedFm.strip_query_params, ['page', 'trace_id', 'from_list']);

  const tmp = makeTempDir();
  try {
    const customDir = path.join(tmp, 'custom-channels');
    fs.mkdirSync(customDir, { recursive: true });
    fs.writeFileSync(
      path.join(customDir, 'canton_fair.md'),
      `---
channel: canton_fair
label: 广交会展商名录
aliases: [广交会, 展商名录]
mode: mode1_public
default_source_type: public_listing
strip_query_params: [page, trace_id, from_list]
---
# 广交会展商名录
`,
      'utf8',
    );
    // Underscore-prefixed template files must be ignored
    fs.writeFileSync(path.join(customDir, '_draft.md'), '---\nchannel: ignored\n---\n', 'utf8');

    const registry = loadCustomChannels(tmp);
    assert.equal(registry.list.length, 1);
    assert.equal(normalizeChannel('广交会', registry), 'canton_fair');

    const channelsCli = JSON.parse(
      execFileSync(process.execPath, [LEDGER_CLI, 'channels', '--dir', tmp], { encoding: 'utf8' }),
    );
    assert.deepEqual(channelsCli, listChannels(tmp));
    assert.equal(channelsCli.custom_count, 1);
    assert.equal(channelsCli.custom_channels[0].label, '广交会展商名录');

    // Append using Chinese alias, omitting source_type, and testing custom strip_query_params dedup
    const res = appendLeads(tmp, [
      {
        channel: '广交会',
        tier: 'A',
        buyer_name: 'Nova Skincare Pty Ltd',
        evidence_quote: 'Exhibitor booth B12 looking for rigid cosmetic gift box packaging supplier',
        dm_draft: 'Hi Nova Skincare team, noticed your booth listing — happy to share matte rigid box samples.',
        post_url: 'https://exhibitors.example.com/booth/8842?page=1&trace_id=aaa&from_list=beauty',
        run_id: 'cf-1',
      },
      {
        channel: '展商名录',
        tier: 'A',
        buyer_name: 'Nova Skincare Pty Ltd',
        evidence_quote: 'Duplicate exhibitor on page 3 with different trace_id',
        dm_draft: 'Duplicate entry',
        post_url: 'https://exhibitors.example.com/booth/8842?page=3&trace_id=bbb&from_list=home',
        run_id: 'cf-1',
      },
    ]);

    assert.equal(res.added_count, 1);
    assert.equal(res.duplicate_count, 1);
    const savedLead = loadLeads(tmp)[0];
    assert.equal(savedLead.channel, 'canton_fair');
    assert.equal(savedLead.source_type, 'public_listing');
    assert.equal(savedLead.public_reply_draft, NON_POST_NO_COMMENT_NOTE);

    // CSV shows custom Chinese label
    const csvRows = parseCsv(fs.readFileSync(res.csv_path, 'utf8'));
    const channelIdx = csvRows[0].indexOf('渠道');
    assert.equal(csvRows[1][channelIdx], '广交会展商名录');

    // mark-seen also honors strip_query_params
    const seenRes = markSeenPosts(tmp, [
      { channel: '广交会', url: 'https://exhibitors.example.com/booth/9001?page=1&trace_id=t1', reason: 'competitor' },
      { channel: 'canton_fair', url: 'https://exhibitors.example.com/booth/9001?page=5&trace_id=t2', reason: 'competitor' },
    ]);
    assert.equal(seenRes.added_count, 1);

    // Report resolves Chinese alias and renders custom label & cold-email heading
    const rep = generateReport(tmp, { channel: '广交会', runId: 'cf-1', date: '2026-12-19' });
    assert.equal(rep.count, 1);
    const md = fs.readFileSync(rep.report_path, 'utf8');
    assert.match(md, /# 寻客清单 · 2026-12-19 · 广交会展商名录/);
    assert.match(md, /\*\*冷邮件 \/ 主动建联破冰草稿：\*\*/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Cross-session workflow-retro trigger fires at 5 runs or 5 invalid leads and resets cleanly via mark-retro CLI', () => {
  assert.equal(RETRO_RUN_THRESHOLD, 5);
  assert.equal(RETRO_INVALID_THRESHOLD, 5);

  const tmp = makeTempDir();
  try {
    initLedger(tmp);

    // Record 4 runs -> not yet suggested
    for (let i = 1; i <= 4; i += 1) {
      recordRun(tmp, {
        run_id: `run-${i}`,
        date: '2026-12-26',
        channel: 'xiaohongshu',
        keywords: [{ term: `词${i}`, scanned: 20, added: 1 }],
      });
    }
    const keysBefore = getDedupKeys(tmp, { channel: 'xiaohongshu' });
    assert.equal(keysBefore.runs_since_last_retro, 4);
    assert.equal(keysBefore.retro_suggested, false);

    // 5th run triggers retro_suggested across keys, stats, and report markdown
    recordRun(tmp, {
      run_id: 'run-5',
      date: '2026-12-26',
      channel: 'xiaohongshu',
      keywords: [{ term: '词5', scanned: 20, added: 2 }],
    });
    const keysAt5 = getDedupKeys(tmp, { channel: 'xiaohongshu' });
    assert.equal(keysAt5.runs_since_last_retro, 5);
    assert.equal(keysAt5.retro_suggested, true);
    assert.equal(keysAt5.retro_reasons.length, 1);

    const statsAt5 = getLedgerStats(tmp);
    assert.equal(statsAt5.retro_suggested, true);
    assert.equal(statsAt5.retro_status.runs_since_last_retro, 5);

    const rep = generateReport(tmp, { channel: 'xiaohongshu', runId: 'run-5', date: '2026-12-26' });
    assert.equal(rep.retro_suggested, true);
    const repMd = fs.readFileSync(rep.report_path, 'utf8');
    assert.match(repMd, /复盘提醒.*workflow-retro/);

    // mark-retro via CLI resets the counter without touching leads.csv
    const retroCli = JSON.parse(
      execFileSync(
        process.execPath,
        [LEDGER_CLI, 'mark-retro', '--dir', tmp, '--note', '沉淀前5轮小红书提速经验'],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(retroCli.marked, true);
    assert.equal(retroCli.retro.retro_count, 1);
    assert.equal(retroCli.retro.last_note, '沉淀前5轮小红书提速经验');
    assert.equal(retroCli.retro_status.retro_suggested, false);
    assert.equal(retroCli.retro_status.runs_since_last_retro, 0);

    // 5 new invalid leads should also trigger retro_suggested independently
    const invalidBatch = Array.from({ length: 5 }, (_, idx) => ({
      channel: 'xiaohongshu',
      buyer_name: `误伤测试买家${idx + 1}`,
      evidence_quote: `求小批量包装定制厂家推荐 ${idx + 1}`,
      post_url: `https://www.xiaohongshu.com/explore/6b000000000000000000000${idx + 1}?xsec_token=INV${idx}`,
      author_url: `https://www.xiaohongshu.com/user/profile/5f000000000000000000000${idx + 1}`,
      status: '无效',
      notes: '同行伪装',
    }));
    appendLeads(tmp, invalidBatch);

    const afterInvalid = getLedgerStats(tmp);
    assert.equal(afterInvalid.retro_suggested, true);
    assert.equal(afterInvalid.retro_status.unreviewed_invalid_count, 5);

    // markRetro snapshots reviewed invalid keys so those 5 don't re-trigger
    const secondRetro = markRetro(tmp, { note: '已把5条误伤特征补入画像黑名单' });
    assert.equal(secondRetro.retro.retro_count, 2);
    assert.equal(secondRetro.retro_status.unreviewed_invalid_count, 0);
    assert.equal(secondRetro.retro_status.retro_suggested, false);

    // Verify computeRetroStatus works safely on legacy null retro metadata
    const legacyCheck = computeRetroStatus([], [], null);
    assert.equal(legacyCheck.retro_suggested, false);
    assert.equal(legacyCheck.retro_count, 0);

    // Profile listing reports has_learnings_md accurately
    fs.writeFileSync(path.join(tmp, 'learnings.md'), '# 执行经验\n', 'utf8');
    const listed = listProfiles(tmp);
    assert.equal(listed.profiles[0].has_learnings_md, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
