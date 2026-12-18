import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  COMPETITOR_NO_COMMENT_NOTE,
  CSV_BOM,
  appendLeads,
  canonicalizeUrl,
  computeDedupKey,
  generateReport,
  getDedupKeys,
  getInvalidLeads,
  initLedger,
  loadLeads,
  markSeenPosts,
  parseCsv,
  parseSignalDate,
} from '../skills/lead-hunter/scripts/ledger.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const SKILL_ROOT = path.join(REPO_ROOT, 'skills', 'lead-hunter');
const LEDGER_CLI = path.join(SKILL_ROOT, 'scripts', 'ledger.mjs');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lead-hunter-test-'));
}

test('Skill bundle has valid SKILL.md frontmatter and all required references', () => {
  const skillMd = fs.readFileSync(path.join(SKILL_ROOT, 'SKILL.md'), 'utf8');
  assert.match(skillMd, /^---\r?\n[\s\S]*?name:\s*lead-hunter[\s\S]*?description:/);

  const requiredFiles = [
    'SKILL.md',
    'references/browser-sop.md',
    'references/outreach-rules.md',
    'references/channels/xiaohongshu.md',
    'references/channels/facebook.md',
    'templates/profile-packaging.md',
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
  assert.equal(xhs1, xhs2);
  assert.equal(xhs1, 'xiaohongshu.com/explore/6760abcd1234567890abcdef');

  const fb1 = canonicalizeUrl(
    'https://m.facebook.com/groups/12345/posts/98765/?fbclid=xyz123&__cft__[0]=abc&__tn__=%2CO%2CP-R',
  );
  const fb2 = canonicalizeUrl('https://www.facebook.com/groups/12345/posts/98765');
  assert.equal(fb1, fb2);
  assert.equal(fb1, 'facebook.com/groups/12345/posts/98765');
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
  // Future MM-DD rolls back to previous year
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
          evidence_quote: '同问！我这个月要做 1000 个护肤彩盒求推荐厂',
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
    assert.equal(leads[0].public_reply_draft, COMPETITOR_NO_COMMENT_NOTE);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Multi-dimensional dedup catches missing-to-present author_url, backfills author_url, and avoids placeholder collision', () => {
  const tmp = makeTempDir();
  try {
    // 1. First run captures buyer WITHOUT author_url
    const first = appendLeads(tmp, [
      {
        channel: '小红书',
        tier: 'A',
        region: '海外 · IP:马来西亚',
        buyer_name: '林小姐护肤品牌',
        source_type: 'buyer_post',
        signal_date: '3天前',
        evidence_quote: '自创护肤第一批只要 800 个彩盒，求推荐能小批打样的纸盒厂',
        post_url: 'https://www.xiaohongshu.com/explore/6760abcd1234567890abcdef?xsec_token=VALID_TOKEN_123',
        run_id: 'run-001',
      },
    ]);
    assert.equal(first.added_count, 1);
    assert.equal(loadLeads(tmp)[0].author_url, '');

    // 2. Second run sees the same buyer on a DIFFERENT post WITH author_url -> dedup + backfill!
    const second = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        tier: 'A',
        buyer_name: '林小姐护肤品牌',
        source_type: 'buyer_post',
        signal_date: '1天前',
        evidence_quote: '又发了一条求护肤礼盒印刷厂',
        post_url: 'https://www.xiaohongshu.com/explore/6760ffffffffffffffffffff?xsec_token=NEW_TOK',
        author_url: 'https://www.xiaohongshu.com/user/profile/5f112233445566778899aabb?xsec_token=AAA',
        run_id: 'run-002',
      },
    ]);
    assert.equal(second.added_count, 0);
    assert.equal(second.duplicate_count, 1);
    assert.equal(second.duplicates[0].reason, 'buyer_name');
    assert.equal(second.duplicates[0].backfilled_author_url, true);
    assert.match(loadLeads(tmp)[0].author_url, /5f112233445566778899aabb/);

    // 3. Third run sees the SAME author_url even after buyer renamed their handle -> dedup by author_url!
    const third = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        tier: 'A',
        buyer_name: '林小姐已改名新账号',
        source_type: 'buyer_post',
        signal_date: '今天',
        evidence_quote: '再发一条找保健品盒子打样',
        post_url: 'https://www.xiaohongshu.com/explore/6760eeee1111222233334444?xsec_token=TOK3',
        author_url: 'https://www.xiaohongshu.com/user/profile/5f112233445566778899aabb?xsec_token=BBB',
        run_id: 'run-003',
      },
    ]);
    assert.equal(third.added_count, 0);
    assert.equal(third.duplicate_count, 1);
    assert.equal(third.duplicates[0].reason, 'author_url');

    // 4. Two different unnamed buyers on different posts must NOT collide
    const fourth = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        buyer_name: '未具名买家',
        evidence_quote: '求小批量彩盒厂家推荐',
        post_url: 'https://www.xiaohongshu.com/explore/676011110000111100001111?xsec_token=U1',
      },
      {
        channel: 'xiaohongshu',
        buyer_name: '未具名买家',
        evidence_quote: '需要定制保健品礼盒 500 个',
        post_url: 'https://www.xiaohongshu.com/explore/676022220000222200002222?xsec_token=U2',
      },
    ]);
    assert.equal(fourth.added_count, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('seen_posts cache stores skipped competitor/expired URLs without duplicates and returns via keys CLI', () => {
  const tmp = makeTempDir();
  try {
    const r1 = markSeenPosts(tmp, [
      {
        channel: 'xiaohongshu',
        url: 'https://www.xiaohongshu.com/explore/6760deadbeef000011112222?xsec_token=TOK_A',
        reason: 'competitor_ad',
      },
      {
        channel: 'xiaohongshu',
        url: 'https://www.xiaohongshu.com/explore/6760deadbeef000011112222?xsec_token=TOK_B',
        reason: 'competitor_ad',
      },
    ]);
    assert.equal(r1.added_count, 1);
    assert.equal(r1.seen_posts_count, 1);

    // Also test via CLI mark-seen and keys
    execFileSync(
      process.execPath,
      [
        LEDGER_CLI,
        'mark-seen',
        '--dir',
        tmp,
        '--channel',
        'facebook',
        '--url',
        'https://www.facebook.com/groups/99/posts/88/?fbclid=zzz',
        '--reason',
        'expired',
      ],
      { encoding: 'utf8' },
    );

    const keys = JSON.parse(
      execFileSync(process.execPath, [LEDGER_CLI, 'keys', '--dir', tmp], { encoding: 'utf8' }),
    );
    assert.equal(keys.seen_posts_count, 2);
    assert.ok(keys.seen_post_urls.includes('xiaohongshu.com/explore/6760deadbeef000011112222'));
    assert.ok(keys.seen_post_urls.includes('facebook.com/groups/99/posts/88'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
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

test('Preserves manual Excel/WPS edits to status and notes in leads.csv across subsequent appends', () => {
  const tmp = makeTempDir();
  try {
    const first = appendLeads(tmp, [
      {
        channel: 'facebook',
        tier: 'A',
        signal_date: '2w',
        buyer_name: 'Sarah Skincare',
        source_type: 'buyer_post',
        evidence_quote: 'Looking for low MOQ custom skincare box supplier for Q1 launch',
        dm_draft: 'Hey Sarah, saw your post about skincare boxes.\nHappy to share photos!',
        post_url: 'https://www.facebook.com/groups/111/posts/222',
        author_url: 'https://www.facebook.com/sarah.skincare',
        run_id: 'fb-1',
      },
    ]);
    assert.equal(first.added_count, 1);

    const rawCsv = fs.readFileSync(first.csv_path, 'utf8');
    assert.equal(rawCsv.startsWith(CSV_BOM), true);
    const updatedCsv = rawCsv.replace(',待联系,,fb-1', ',无效,塑料瓶采购非纸盒,fb-1');
    fs.writeFileSync(first.csv_path, updatedCsv, 'utf8');

    const second = appendLeads(tmp, [
      {
        channel: 'facebook',
        tier: 'B',
        signal_date: '5d',
        buyer_name: 'Tom Supplements',
        source_type: 'buyer_post',
        evidence_quote: 'Need 2000 custom rigid boxes for supplement gift set',
        dm_draft: 'Hey Tom, saw your post about supplement gift boxes.',
        post_url: 'https://www.facebook.com/groups/111/posts/333',
        author_url: 'https://www.facebook.com/tom.supplements',
        run_id: 'fb-2',
      },
    ]);
    assert.equal(second.added_count, 1);

    const leads = loadLeads(tmp);
    const sarah = leads.find((l) => l.buyer_name === 'Sarah Skincare');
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

test('Generates sorted Markdown reports with signal_date without overwriting same-day reports via CLI', () => {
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
          evidence_quote: '求问做茶叶礼盒大概起订量多少',
          dm_draft: '哈喽，看到你在问茶叶礼盒起订量，我们支持小批打样。',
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
          dm_draft: '哈喽，刚看到你下周要打样护肤彩盒，我们在广州有海德堡UV印刷线可发实拍参考。',
          post_url: 'https://www.xiaohongshu.com/explore/6760aaaa1111222233334444?xsec_token=T2',
          author_url: 'https://www.xiaohongshu.com/user/profile/5f0000111122223333445566',
          found_date: '2026-12-18',
          run_id: 'r1',
        },
      ]),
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
        [LEDGER_CLI, 'report', '--dir', tmp, '--channel', 'xiaohongshu', '--run-id', 'r1', '--date', '2026-12-18'],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(rep1.count, 2);
    assert.equal(rep1.tier_a, 1);
    assert.equal(rep1.tier_b, 1);

    const md = fs.readFileSync(rep1.report_path, 'utf8');
    const posA = md.indexOf('A级护肤品牌主');
    const posB = md.indexOf('B级茶礼买家');
    assert.ok(posA > 0 && posB > posA, 'A-tier leads should appear before B-tier leads');
    assert.match(md, /发布:2026-12-16/);
    assert.match(md, /同行帖下勿留评/);
    assert.match(md, /xsec_token=T2/);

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
