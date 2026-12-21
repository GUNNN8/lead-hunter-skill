# 渠道实战攻略：LinkedIn（`linkedin` · 外围 SERP 防封初筛 + 站内极低频核验）

LinkedIn 是海外中大 B 端品牌方、供应链经理（Head of Supply Chain / Packaging Manager / Sourcing Manager）与 DTC 品牌创始人密度最高的平台，但**反爬与高频搜索风控极其严格**，必须严格采用「**外围搜索引擎初筛 → 站内极低频核验**」两段式策略。

---

## 1. 铁律：严禁在 LinkedIn 站内高频翻搜索页！

- ❌ **禁止行为**：直接在 LinkedIn 站内连续搜十几个词、疯狂翻页浏览几十个个人主页或自动发 Connect 邀请（极易触发账号受限、安全核验甚至封号）；
- ✅ **正确两步法（Mode 2）**：
  1. **Step 1 外围 SERP 初筛（零风控，主消耗放这里）**：用 Google / Bing 搜索语法在站外精准捞出公开帖文与决策人链接：
     - **显性求供应商公开帖（意向最高！）**：
       - `site:linkedin.com/posts ("looking for" OR "recommendations" OR "anyone know") "<product>" ("supplier" OR "manufacturer" OR "packaging")`
       - `site:linkedin.com/posts ("launching" OR "new line" OR "rebranding") "<niche>" ("packaging" OR "MOQ" OR "manufacturer")`
     - **精准决策人主页（主动建联）**：
       - `site:linkedin.com/in ("Founder" OR "Head of Packaging" OR "Sourcing Manager" OR "Procurement") "<niche>" ("USA" OR "UK" OR "Australia" OR "Singapore")`
  2. **Step 2 站内极低频核验（单次短跑 ≤ 12~15 页）**：
     - 从外围结果中先人工/语义精挑出 **最匹配的 8~12 条 URL**；
     - 用 **Ego Lite**（工作账号登录态）慢速点开（每页间隔 5~8 秒），核实发帖真实时间（是否 ≤ 90 天）、公司官网 URL 与真实业务匹配度；
     - **顺手看公司官网**：拿到决策人所在公司后，优先去其公开品牌官网查业务与官方邮箱，避免全部依赖 LinkedIn InMail 额度！

---

## 2. 净水鉴真规则（剔除 3 类噪音）

1. **同行销售 / 外贸业务员 / 货代**：Title 含 `Sales Manager at ... Packaging`、`Manufacturer`、`OEM/ODM Factory`、`Freight Forwarder`、`Alibaba`；
2. **猎头 / 营销代理 / 自由设计师**：只卖咨询或设计、不采购实物产品；
3. **长期无动态僵尸号或超 90 天旧求购帖**。

---

## 3. 台账写入与场景分流

- `channel`：固定填 `linkedin`；
- `source_type`：
  - 公开求供应商帖 → **`buyer_post`**（可生成 1 句极其专业克制的公开评论 + 1 条简短英文私信/连接附言）；
  - 决策人主页主动建联 → **`public_listing`**（`ledger.mjs` 自动标注 `非帖文渠道无需评论`，`dm_draft` 输出 2~3 句简短连接附言 / 冷邮件）；
- `post_url` / `author_url`：保留真实 LinkedIn 帖文或 `/in/<slug>` 链接（`ledger.mjs` 自动剥离 `trk`/`lipi`/`rcm` 等追踪参数去重）；
- `notes`：顺手记下对方**职位、公司名、所在国家与公司官网 URL**。

---

## 4. LinkedIn 英文破冰规范（严守 300 字符连接附言纪律）

- **LinkedIn Connect 附言上限仅 300 字符（约 40~50 英文词）**！必须短小精悍、平等同行口吻：
  - 示例（求购帖切入）：*"Hi [Name], saw your post on custom rigid boxes for your upcoming skincare launch. We run a direct paper box print shop supporting smaller pilot runs — happy to share a couple of real finish photos as a benchmark if helpful."*
  - 示例（主页主动建联）：*"Hi [Name], admired [Brand]'s new serum line. I work with indie beauty brands on small-batch custom boxes & prototyping — would love to connect and share relevant structural samples whenever you're next reviewing suppliers."*
- 严禁长篇大论推销、严禁 `Dear Sir/Madam` 套话，单轮若遇到 LinkedIn 安全检查立即停手收工。
