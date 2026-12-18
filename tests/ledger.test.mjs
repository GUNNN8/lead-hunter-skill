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
  parseCsv,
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

test('Dedup prioritizes author_url, preserves full clickable xsec_token URL, and enforces competitor comment guardrail', () => {
  const tmp = makeTempDir();
  try {
    const fullXhsPostUrl =
      'https://www.xiaohongshu.com/explore/6760abcd1234567890abcdef?xsec_token=VALID_TOKEN_123&xsec_source=pc_search';
    const res1 = appendLeads(tmp, [
      {
        channel: '小红书',
        tier: 'A',
        region: '海外 · IP:马来西亚',
        buyer_name: '林小姐护肤品牌',
        source_type: 'buyer_post',
        evidence_quote: '自创护肤第一批只要 800 个彩盒，求推荐能小批打样的纸盒厂',
        angle: '切入无起订量+美妆彩盒实拍',
        public_reply_draft: '小批量可以先拿现成刀版打白样测松紧，能省开模费。',
        dm_draft: '哈喽，看到你在找小批美妆彩盒，我们在广州做源头彩盒印刷且支持小批打样。',
        post_url: fullXhsPostUrl,
        author_url: 'https://www.xiaohongshu.com/user/profile/5f112233445566778899aabb?xsec_token=AAA',
        run_id: 'run-001',
      },
      {
        channel: 'xiaohongshu',
        tier: 'B',
        region: '广东',
        buyer_name: '滋补礼盒采购小陈',
        source_type: 'competitor_comment',
        evidence_quote: '蹲一个靠谱纸盒厂，我们下月出阿胶礼盒也怕色差',
        angle: '直接私信给工艺建议',
        public_reply_draft: '模型不小心生成的评论回复，应该被强行拦截掉！',
        dm_draft: '哈喽，看到你在避坑帖里提到担心礼盒色差，我们可以发几张同类印刷实拍供参考。',
        post_url: 'https://www.xiaohongshu.com/explore/676099998888777766665555?xsec_token=TOK2',
        author_url: 'https://www.xiaohongshu.com/user/profile/5f99887766554433221100ff',
        run_id: 'run-001',
      },
    ]);

    assert.equal(res1.added_count, 2);
    assert.equal(res1.rejected_count, 0);

    const leads = loadLeads(tmp);
    assert.equal(leads[0].post_url, fullXhsPostUrl);
    assert.equal(leads[1].public_reply_draft, COMPETITOR_NO_COMMENT_NOTE);

    // Same author on a different post with rotated xsec_token must dedup!
    const res2 = appendLeads(tmp, [
      {
        channel: 'xiaohongshu',
        tier: 'A',
        buyer_name: '林小姐护肤品牌',
        source_type: 'buyer_post',
        evidence_quote: '又发了一条求彩盒打样推荐',
        post_url: 'https://www.xiaohongshu.com/explore/6760ffffffffffffffffffff?xsec_token=NEW_TOKEN',
        author_url: 'https://www.xiaohongshu.com/user/profile/5f112233445566778899aabb?xsec_token=BBB',
        run_id: 'run-002',
      },
    ]);
    assert.equal(res2.added_count, 0);
    assert.equal(res2.duplicate_count, 1);

    const keys = getDedupKeys(tmp);
    assert.equal(keys.total, 2);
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

    // Verify UTF-8 BOM and simulate user editing CSV in Excel/WPS
    const rawCsv = fs.readFileSync(first.csv_path, 'utf8');
    assert.equal(rawCsv.startsWith(CSV_BOM), true);
    const updatedCsv = rawCsv.replace(',待联系,,fb-1', ',无效,塑料瓶采购非纸盒,fb-1');
    fs.writeFileSync(first.csv_path, updatedCsv, 'utf8');

    // Append a new lead and confirm Sarah's manual status & notes survived!
    const second = appendLeads(tmp, [
      {
        channel: 'facebook',
        tier: 'B',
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

    // Confirm multi-line DM draft survives CSV round-trip cleanly
    const parsedRows = parseCsv(fs.readFileSync(second.csv_path, 'utf8'));
    assert.equal(parsedRows.length, 3);
    assert.match(parsedRows[1][10], /Hey Sarah[\s\S]*Happy to share photos!/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Generates sorted Markdown reports without overwriting same-day reports and works via CLI', () => {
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
      execFileSync(process.execPath, [LEDGER_CLI, 'append', '--dir', tmp, '--file', batchPath], {
        encoding: 'utf8',
      }),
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
    assert.match(md, /同行帖下勿留评/);
    assert.match(md, /xsec_token=T2/);

    // Second report on same day creates -2 instead of overwriting
    const rep2 = generateReport(tmp, { channel: 'xiaohongshu', runId: 'r1', date: '2026-12-18' });
    assert.notEqual(rep2.report_path, rep1.report_path);
    assert.match(rep2.report_path, /2026-12-18-xiaohongshu-2\.md$/);

    // Dedup key helper check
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
