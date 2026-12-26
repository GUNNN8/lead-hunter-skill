# 渠道实战攻略：Google Maps（`google_maps` · 海外本地/区域实体门店定向拓客）

Google Maps 是面向**海外实体门店 B2B 供货**（咖啡馆、奶茶店、烘焙房、精品礼品店、美妆工作室、独立零售店、诊所/酒店）的极低风控拓客金矿：几乎不封号，能直接拿到**门店名、官网 URL、公开座机/电话、详细地址、评分及近期开业/评价活跃度**。

---

## 1. 信息源获取方式（Mode 4：Ego Lite 地图检索 + 官网顺手富化）

1. **关键词 + 目标城市组合（绝不全国泛搜）**：
   - 在 Ego Lite 打开 `https://www.google.com/maps/search/<encoded_query>`；
   - 按目标出口国家/城市细切，每次选 2~3 个城市商圈组合（避免被同一大区连锁店占满）：
     - 餐饮耗材/设备：`"specialty coffee shop" "Kuala Lumpur"`、`"artisan bakery" "Melbourne"`、`"bubble tea shop" "Toronto"`
     - 精品包装/礼品：`"chocolate boutique" "London"`、`"organic skincare boutique" "Sydney"`、`"gift shop" "Singapore"`
2. **提取结构与防重规范（仅取公开门店商业信息）**：
   - 仅查看当前页前 15~20 家门店列表（控频低速，不批量爬取），点进符合画像的**独立中小品牌/精品门店**公开信息面板，提取：
     - `buyer_name`：门店/品牌名；
     - `post_url`：Google Maps 门店直达链接（`ledger.mjs` 会自动剥离易变的 `@lat,lng,zoom` 视口坐标段用于去重！）；
     - `author_url`：门店自有官网 URL（若面板挂了官网则必填，便于跨渠道去重并顺手取邮箱！）；
     - `region`：城市/国家（如 `海外 · Kuala Lumpur, Malaysia`）；
     - `signal_date`：查看最新一条顾客评价日期（如 `2 weeks ago`），验证门店处于**真实营业活跃期**（超过 90 天无任何新评价或标 `Temporarily/Permanently closed` 直接跳过）；
     - `notes`：记录公开电话、地址、评分与评价数（评价数 10~300 且近期刚开业/高好评的独立店转化率通常远高于跨国连锁巨头！）。
3. **可选官网 1 步富化**：
   - 对带官网链接的高意向门店，顺手访问其官网首页或 `/contact` 提取公开商务邮箱（`hello@` / `info@`）或 Instagram 主页，写入 `notes`。

---

## 2. 净水鉴真规则（剔除 3 类低价值门店）

1. **已歇业 / 长期无新评价的死店**（`Permanently closed` / `Temporarily closed` 或最近评价在半年前）；
2. **大型跨国连锁品牌分店**（如 Starbucks、McDonald's、Sephora 等总部统采门店，单店店长没有采购权）；
3. **同行业竞争对手或批发商城**（本身就是卖设备、卖包材的批发商）。

---

## 3. 台账写入与破冰话术规范

- `channel`：固定填 `google_maps`；
- `source_type`：固定填 **`public_listing`**（`ledger.mjs` 自动标注 `非帖文渠道无需评论`，报告渲染为「冷邮件 / 主动建联破冰草稿」）；
- `evidence_quote`：写清门店特征与匹配理由（例：`Active specialty coffee shop in Kuala Lumpur (4.7★, 85 reviews, latest review 1w ago), independent brand using custom takeaway cups`）；
- **英文破冰草稿（`dm_draft`，40~80 words）**：
  - 优先面向**官网公开邮箱 / Instagram DM / 电话简短开场**；
  - 呼应对方门店名、所在城市与你观察到的特色（如手冲咖啡/精品甜品/新开业口碑），用 1~2 条白名单筹码提出零压力微动作（如发 2~3 张同类杯型/礼盒实拍或小批量起订参考），绝不群发模板腔。
