# 渠道实战攻略：Instagram & TikTok（`instagram` / `tiktok` · 出海视觉品牌 Bio 与评论挖掘）

Instagram 与 TikTok 是海外独立消费品品牌（美妆护肤、饰品、潮牌服饰、精品烘焙/咖啡、宠物用品、家居香薰）最密集的公开橱窗。两者都对高频站内翻页风控敏感，因此主战法为：**「外围搜索引擎初筛垂直品牌 → Ego Lite 精选核验主页 Bio（官网/Linktree/商务邮箱）与近 90 天活跃度」**。

---

## 1. 信息源获取方式（Mode 3 外围初筛 + 精选核验）

### Step 1：用 Google / Bing 外围定位垂直品牌账号（零风控消耗）
每次精选 3~4 组外围检索式，避开大牌与纯穿搭博主：
- **Instagram 独立品牌**：
  - `site:instagram.com "<niche e.g. organic skincare / artisan chocolate>" ("linktree" OR "shopify" OR "shop now" OR "worldwide shipping")`
  - `site:instagram.com "<niche>" ("@gmail.com" OR "hello@" OR "inquiries@" OR "wholesale")`
  - `site:instagram.com "<niche>" ("small batch" OR "handmade" OR "launching soon")`
- **TikTok 创业小品牌 / 打包日常（Small Business Pack With Me）**：
  - `site:tiktok.com "@"` + `"small business" "<niche>" ("packaging" OR "restock" OR "launching")`
  - 或在 Ego Lite 登录后低频搜 `#smallbusinesspackaging`、`#skincarebrandowner`、`#clothingbrandstartup`（按近期筛选，兼看视频发布者品牌主页与评论区同行创业者互问）。

### Step 2：Ego Lite 低频核验主页 Bio 与活跃度（单轮 ≤ 15 个主页）
点开初筛命中的品牌主页，只抓 4 个关键信息：
1. **近 90 天活跃度**：确认最新一条帖子/Reels 发布时间在最近 **90 天内**（排除僵尸号，并把最新帖时间写入 `signal_date`）；
2. **主页 Bio 公开联系方式**：提取官网链接、Linktree 跳转官网、或 Bio 中公开展示的商务邮箱（**绝不编造未公开邮箱**）；
3. **产品视觉与包装/工艺观察**：看 1~2 条最新产品图或打包视频（如是否正在用牛皮纸盒、贴纸简包想升级精品礼盒、或正在推新款卫衣/咖啡杯），作为高度定制化破冰证据；
4. **粉丝量级定位**：优先 **1k ~ 100k 粉丝的成长期独立品牌**（既有真实复购需求，又能直接触达创始人本人！百万大牌反而极难回私信）。

---

## 2. 净水鉴真规则（剔除 4 类噪音）

1. **纯探店/测评/穿搭 KOL 与个人生活号**（没有自有品牌或商品链接）；
2. **同行工厂/批发商账号**（Bio 写 `OEM/ODM Manufacturer`、`Factory Direct`、`WhatsApp +86/+92`、`Worldwide wholesale`）；
3. **停更超 90 天的僵尸号**；
4. **无任何官网/邮箱且关闭私信的空壳账号**。

---

## 3. 台账写入与触达规范

- `channel`：分别填 `instagram` 或 `tiktok`；
- `source_type`：
  - 主页 Bio 主动建联品牌方 → **`public_listing`**（`ledger.mjs` 自动标注 `非帖文渠道无需评论`，报告渲染为「冷邮件 / 主动建联破冰草稿」）；
  - 在创业打包视频评论区抓到问“Where do you get your boxes/manufacturer?”的近期买家 → **`competitor_comment`**（带原视频主题前缀，仅发 1 对 1 私信）；
- `post_url`：填具体参考帖/视频 URL（或主页 URL）；`author_url`：填品牌主页 URL（`ledger.mjs` 自动剥离 `igsh`/`igshid`/`is_from_webapp` 等参数去重）；
- `notes`：记下粉丝量级、Bio 里的官网与公开商务邮箱、以及看到的最新具体产品名；
- **英文破冰草稿（`dm_draft`，35~70 words）**：
  - 像审美在线的业内伙伴一样轻巧自然（若 Bio 有商务邮箱则优先按 Cold Email 写，否则按简短 IG/TikTok DM 写）：先夸一句你在对方最新帖里看到的**具体细节**，点出 1 个最贴合的白名单筹码，低摩擦提出可发几张同类实拍参考，绝不发长篇模板广告。
