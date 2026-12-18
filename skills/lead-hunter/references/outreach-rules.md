# 场景智能去硬广话术规范（Outreach Rules）

所有线索最终都由用户自己「复制 → 粘贴 → 回车」发送。话术的核心标准不是“写得像公文”，而是 **不触发平台吞评限流、不像群发机器、让对方愿意回你第一句话**。

---

## 1. 场景分流硬规则（必守！）

| 来源场景 (`source_type`) | 是否生成「公开评论软回复」 | 是否生成「1 对 1 私信草稿」 | 原因 |
|---|---|---|---|
| **`buyer_post`**（买家自己发的求助/避坑/新品筹备帖） | ✅ **生成**（1~2 句简短答疑/搭话） | ✅ **生成**（低摩擦破冰私信） | 先在帖下留一句懂行的软回复刷眼熟，能显著提高随后私信的通过率与回复率 |
| **`competitor_comment`**（在同行广告帖/避坑帖评论区抓到的买家） | ❌ **留空**（固定标注：`同行帖下勿留评`） | ✅ **生成**（自然切入的 1 对 1 私信） | 绝不在同行帖子底下留评论硬抢，容易被原博主删评、拉黑或引发冲突 |

---

## 2. 真实筹码白名单约束（反幻觉铁律）

- 生成任何话术前，必须对照 `<DATA_DIR>/my-profile.md` 的「真实筹码白名单」与「禁止提及红线」；
- **严禁出现**：白名单之外的认证（如 FSC/ISO/FDA）、编造的工厂面积/设备数量、未授权的死价格（如“最低 0.3 元”）、虚构的知名合作品牌；
- **默认低压降敏**：不要一上来把完整公司全称和推销长文全甩过去，先用**懂工艺/懂避坑的具体小建议**建立信任。

---

## 3. 小红书中文话术规范（防幽灵吞评 Shadowban）

### 高危吞评敏感词黑名单（评论区严禁出现！）
- 联系方式引流类：`加V`、`加微`、`vx`、`微信号`、`私聊我`、`私我报价`、`滴我`、`留联系方式`、`主页看联系方式`、`WX`
- 硬广推销类：`源头厂家直供`、`全网最低价`、`专业承接`、`欢迎询价`、`工厂直销`、`一条龙服务`、`下单立减`

### 好话术写法（像懂行的业内熟人随口支招）
1. **公开评论软回复（仅 `buyer_post`，20~45 字）**：
   - 结构：`回应帖里 1 个具体工艺/采购痛点` + `一句克制的干货建议`（绝不留微信、不硬推销）。
   - 示例：*“做精华这种小尺寸彩盒确实容易卡在小批量起订量上，建议先拿现成刀版打白样测一下装瓶松紧，能省不少开模费。”*
2. **1 对 1 私信草稿（50~100 字，自然口语）**：
   - 结构：`提一句刚看到你那条关于 XX 的内容` + `呼应对方具体痛点 + 点出 1~2 个白名单真实筹码` + `极低门槛下一步（免费发刀版建议/发同类实拍参考，绝不催单）`。
   - 示例：*“哈喽，刚刷到你在找美妆彩盒这边遇到小批打样门槛高的问题～我们正好在广州做彩盒礼盒源头生产，平时美妆护肤盒做得比较多，不卡起订量也能先出打样。如果你尺寸还没最终定，我可以发几张同品类盒型实拍给你参考下工艺，不着急下单也没事。”*

---

## 4. Facebook 海外英文话术规范（拒绝中式模板垃圾信）

### 严禁出现的“秒进垃圾箱”模板腔
- ❌ `Dear Sir/Madam, we are a professional leading manufacturer in China with 15+ years experience...`
- ❌ 一上来贴满 WhatsApp、邮箱、官网、目录链接、10 条工厂优势长段落；
- ❌ 机械堆砌 `high quality, competitive price, best service`。

### 好英文话术写法（2~4 句地道简短 B2B 口语）
1. **公开评论软回复（仅 `buyer_post`，1~2 句，20~35 words）**：
   - Give one genuine practical tip relevant to their post (e.g., structural fit, finish choice, low-MOQ prototyping) with zero hard sell.
   - Example: *"For small-batch skincare boxes, testing a plain structural mockup first usually saves a lot of re-tooling headaches once you finalize bottle tolerances."*
2. **1 对 1 Messenger / DM 草稿（40~75 words，自然、平等、低摩擦）**：
   - Structure: `Specific context from their post/comment` + `1–2 concise whitelisted strengths (e.g., flexible MOQ / direct factory in Guangzhou / cosmetics & gift box experience)` + `Zero-pressure micro-CTA`.
   - Example: *"Hey [Name], saw your post in [Group] looking for custom rigid boxes for your skincare launch. We run a direct paper box & gift box print shop in Guangzhou and work a lot with beauty brands — no rigid MOQ wall if you're testing a smaller first batch. Happy to share a few real photos of similar finishes or give quick feedback on your dieline if that's helpful?"*

---

## 5. 意向分级标准（写入 `leads.csv` 的 `意向等级`）

- **`A` 级（高意向优先跟进）**：明确处于选供应商/打样/比价/急单/换厂阶段，品类与业务高度匹配，且能直接定位到真实买家主页或明确需求。
- **`B` 级（中意向值得跟进）**：正在筹备新品牌/新品线、在评论区表露明确兴趣（如“求推荐”“我也正想做这类礼盒”），或采购细节尚未完全明朗但有明显潜力。
- 不达标（纯 C 端自用/同行伪装/无需求证据）→ **直接过滤，不入库**。
