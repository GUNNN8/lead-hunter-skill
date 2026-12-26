# 全渠道场景智能与反同质化去硬广话术规范（Outreach Rules）

所有线索最终都由用户自己「复制 → 粘贴 → 回车（或发邮件/拨号）」完成触达。话术的核心标准不是“写得像公文”，而是 **不触发平台吞评/相似私信限流/邮箱垃圾箱、不像群发机器、让对方愿意回你第一句话**。

---

## 1. 四场景分流硬规则（必守！与 `ledger.mjs` 联动）

| 来源场景 (`source_type`) | 适用渠道 | 公开评论软回复 (`public_reply_draft`) | 1 对 1 破冰草稿 (`dm_draft`) | 原因与护栏 |
|---|---|---|---|---|
| **`buyer_post`**（买家自发求助/避坑/筹备帖） | 小红书 / FB / Reddit / 知乎 / LinkedIn 求购帖 | ✅ **生成**（1~2 句简短干货答疑；Reddit 零自推） | ✅ **生成**（低摩擦 1 对 1 私信） | 先在帖下留一句懂行的软回复刷眼熟，能显著提高随后私信回复率 |
| **`competitor_comment`**（在公开行业帖/问答/视频首屏讨论中出现的明确 B2B 询盘） | 小红书 / FB / 抖音 / 知乎 / Reddit / TikTok 公开讨论询盘 | ❌ **留空**（代码自动填：`非本人主帖评论区勿留评`） | ✅ **生成**（自然切入的 1 对 1 私信） | 绝不在他人帖子/视频下留推销评论，尊重原帖主与社区规范 |
| **`public_listing`**（官网/独立站/地图门店/LinkedIn与IG主页主动建联） | Shopify / 官网 / Google Maps / LinkedIn `/in` / IG & TikTok Bio | ❌ **留空**（代码自动填：`非帖文渠道无需评论`） | ✅ **生成**（英文 Cold Email / 300 字符连接附言 / 品牌 DM） | 主动建联无帖文评论区，报告自动渲染为「冷邮件 / 主动建联破冰草稿」 |
| **`tender_notice`**（政府采购/企业招中标公告） | 中国政府采购网 / 公共资源交易平台 / 招投标网 | ❌ **留空**（代码自动填：`招中标公告无需评论`） | ✅ **生成**（30 秒电联开场白 + 商务邮件/微信首句） | 政企标讯走电话/商务对接，报告自动渲染为「招中标电联 / 商务对接破冰草稿」 |

---

## 2. 真实筹码白名单 + 地理约束校验（反幻觉铁律）

1. **严格白名单**：生成任何话术前，必须对照当前档案 `my-profile.md` 的「真实筹码白名单」与「禁止提及红线」；
   - **严禁出现**：白名单之外的认证（如 FSC/ISO/FDA/欧盟标准）、编造的工厂面积/设备数量、未授权的死价格、虚构的知名合作品牌、或画像里未提供的所在城市。
2. **地理/实体强约束筹码校验（实战防尴尬！）**：
   - 像 **“到厂现场看货试机 / 上门量尺 / 同城配送”** 这类强依赖地理距离的筹码：
     - 如果 `my-profile.md` **未填写具体城市**，或买家在原文中自述的采购区域明显跨省异地 → **第一条破冰私信不要生硬邀约“到厂看货”**；
     - 优先改为零距离门槛的动作：**“按你主打品类/尺寸帮你捋一下配置思路” / “发几张同品类实拍或试机视频给你参考”**，聊热后再沟通实地看厂。
3. **默认低压降敏**：不要一上来把完整公司全称和推销长文全甩过去，先用**懂工艺/懂选型/懂避坑的具体细节**建立信任。

---

## 3. 同批次反同质化防风控规则（与 `ledger.mjs` 质检联动）

平台风控不仅盯敏感词，更会拦截**短时间内连续发出的高度相似私信或冷邮件**！同一批次（如 4~15 条）生成草稿时必须遵守：

1. **严禁复用同一套模板骨架**：不要每条都用一模一样的开头与收尾套话；
2. **至少轮换 3 种自然切入结构**：
   - **A. 先答痛点再亮身份型**：先一句话回应对方最关心的具体技术/预算/踩坑点，再顺带提 1 个白名单筹码；
   - **B. 同场景参考切入型**：直接呼应对方门店/品类/SKU/批量，提一句平时给类似客户做配置时最容易忽略的坑，问需不需要发份参考思路；
   - **C. 极简轻问型（35~60 字 / 35~65 words）**：像同行熟人一样简短问一句核心变量（如主打品项/尺寸/排期），零压迫感；
3. **每条只选 1~2 个最贴合的筹码**：不要把白名单 3~4 条优势机械塞进每条草稿；
4. **`ledger.mjs` 自动护栏**：`append` 会检测字符 3-gram 相似度（≥ 55% 触发 `dm_too_similar` 警告）及英文长度（> 140 词触发 `cold_email_too_long` 警告）。

---

## 4. 公开讨论询盘短证据上下文规范

当 `source_type = competitor_comment` 且买家原回复较短（如“整套大概什么预算？”“求推荐”“Following!”）时，写入 `evidence_quote` **必须带原帖/视频主题前缀**，例如：
- ✅ 中文：`《45㎡私房工作室设备搭配》讨论：整套下来大概什么预算？`
- ✅ 英文：`[Custom Rigid Box Recommendations] Inquiry: Following! Need 500–1000 units for Q1.`

---

## 5. 国内中文社媒/问答话术规范（小红书 / 抖音 / 知乎）

### 高危吞评敏感词黑名单（公开评论区严禁出现！`ledger.mjs` 自动检测报警）
- 联系方式引流类：`加V`、`加微`、`vx`、`微信号`、`私聊我`、`私我报价`、`滴我`、`留联系方式`、`主页看联系方式`、`WX`
- 硬广推销类：`源头厂家直供`、`全网最低价`、`专业承接`、`欢迎询价`、`工厂直销`、`一条龙服务`、`下单立减`

### 好话术写法（不同买家错开句式）
1. **公开评论软回复（仅 `buyer_post`，20~45 字）**：
   - 示例：*“做精华这种小尺寸彩盒确实容易卡在刀版和开机费上，建议先拿现成刀版打白样测装瓶松紧，能省不少开模费。”*
2. **1 对 1 私信草稿（45~95 字，自然克制）**：
   - 示例 A：*“看到你这批 1000 个烫金礼盒一周内要完工还得先打样，烫金版排期最容易被挤。我们平时美妆保健品礼盒做得比较多，可以先帮你核一下版费和打样排期能不能合上，方便发下盒型尺寸吗？”*
   - 示例 B：*“哈喽～看到你在那条开店清单视频下问纸杯起订量。我们是做餐饮包装耗材的，1000 个起也能印 logo 试单。你这边主要是热饮纸杯还是冷饮杯？我可以先发几张厚薄实拍给你对比。”*

---

## 6. 海外英文社媒话术规范（Facebook / Reddit / IG / TikTok）

### 严禁出现的两类雷区（`ledger.mjs` 自动检测报警）
1. **中式垃圾开发信模板腔**：`Dear Sir/Madam`、`leading manufacturer in China`、`high quality, competitive price`、`WhatsApp me for best rate`、`100% customizable`、`free shipping worldwide`；
2. **Reddit 公开评论零自推红线**：在 Reddit 帖子下留公开评论时，**绝对不能出现** `DM me`、`PM me`、`check my profile`、`we are a manufacturer`、`our factory`、`WhatsApp`——评论只给纯中立干货，合作切入只放 1 对 1 私信！

### 好英文社媒话术（40~80 words，简短平等）
- **公开评论（`buyer_post`，1~2 句，零自推）**：*"For 500–1,000 rigid skincare boxes, checking a plain white structural mockup before locking foil tooling usually saves a full revision cycle."*
- **1 对 1 DM（`dm_draft`，40~75 words）**：*"Hey [Name], noticed your post on r/shopify about high MOQs for your serum boxes. We run a direct paper box shop and often help indie beauty launches with smaller pilot runs first. Happy to send 2–3 real finish photos or quick dieline feedback if that's useful—no rush at all."*

---

## 7. 非社媒主动建联话术规范（Cold Email / LinkedIn / 招中标电联）

1. **海外独立站 / Google Maps 英文 Cold Email（`public_listing`，45~95 words）**：
   - 格式包含极简 `Subject:`（3~6 词，无感叹号、不全大写）+ 3~4 句正文：
     - 第 1 句必须点出你在对方官网/门店看到的**1 个具体真实产品或特色**；
     - 第 2 句点出 1~2 条白名单筹码；
     - 第 3 句极轻微动作（问是否方便发 2~3 张同类实拍参考，首封不塞附件与一堆外链）。
   - Example:
     ```text
     Subject: Packaging note for Aura Botanical
     Hi Aura Botanical team, loved the minimalist matte look on your 30ml Botanical Serum line. We run a direct paper box print shop working with indie skincare brands on smaller pilot batches and custom rigid gift sets. If you're reviewing packaging options for upcoming sets, happy to share 2–3 real photos of similar matte finishes for reference—would that be helpful?
     ```
2. **LinkedIn 决策人连接附言（`public_listing`，严控 ≤ 300 字符 / ~45 words）**：
   - Example: *"Hi [Name], admired [Brand]'s new serum launch. I work with indie beauty brands on low-MOQ custom boxes & prototyping—would love to connect and share structural samples whenever you're next reviewing suppliers."*
3. **国内招中标电联 & 商务首句（`tender_notice`）**：
   - 严禁冒充政府或招标代理；直奔主题、克制专业：
     ```text
     【30秒电话开场白】您好，请问是 XX 公司负责《XX 礼盒/设备采购项目》的王经理吗？我在政府采购网公开中标公告看到贵司刚中标这个项目，祝贺一下！我们是做 XX 的源头工厂（仅提白名单 1~2 条筹码），想顺便问下这个项目的配套供货厂家是否已经定妥？如果还需要备选厂家比价或看实拍样，方便加个微信把同类案例和报价单发您留个底吗？
     【加微信/邮件首句】王经理您好，在公开中标公告看到贵司中标《XX 项目》，我们是做 XX 的源头厂家，发几款同品类实拍供您配套选型备选参考，打扰勿怪。
     ```

---

## 8. 意向分级标准（写入 `leads.csv` 的 `意向等级`）

- **`A` 级（高意向优先跟进）**：明确处于选供应商/选型比价/打样/急单/换厂阶段，或刚中标高匹配大额项目，或海外成长期独立品牌且有直达邮箱/主页、高度匹配业务。
- **`B` 级（中意向值得跟进）**：筹备早期、评论区表露明确询价兴趣、存在部分品类/体量/认证缺口待确认，或有待进一步核实需求细节的潜在门店/品牌。
- 不达标（纯 C 端/同行伪装/僵尸站/大集团无切入口/超 90 天旧需求）→ **直接过滤，不入库**。
