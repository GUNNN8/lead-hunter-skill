# 渠道实战攻略：Facebook（海外 B2B 品牌方与买家挖掘）

Facebook 是海外中小消费品品牌主、Shopify/DTC 独立站卖家、Amazon FBA 卖家、跨境礼品及商用设备采购商非常活跃的社区阵地，尤其是各类垂直 **Facebook Groups（专业群组）** 与 **公开求购帖**。

---

## 1. 买方视角英文反向扩词心法

**硬规则**：
- **不要泛搜 `"packaging"` 或 `"packaging manufacturer"`**（满屏都是巴基斯坦/南亚/中国同行打广告）；
- **避免裸搜易混入家庭消费者的词**（如 `"oven review"`），必须绑定 B 端场景词（`commercial`, `bakery startup`, `custom brand`, `wholesale`, `MOQ`, `supplier`, `private label`）；
- 优先搜**「买家口吻求助句式 + 具体产品/细分品类」**，并重点切到 **Posts（帖子）** 和 **Groups（群组）**，打开 **Recent Posts（最新帖子）** 或 **Date Posted（今年/近 3 个月）** 筛选；
- 优先结合 `ledger.mjs keys --channel facebook` 返回的 `keyword_history` 复用高产出词、避开历史零产出词；
- **90 天（3 个月内）防过期规则**：`buyer_post` 必须提取帖子时间（如 `3d`、`2w`、`Nov 18, 2026`）写入 `signal_date`，超过 90 天直接忽略；若是老热门求购讨论帖，只收最近 **90 天内** 新发表的买家评论（以该评论自身时间为 `signal_date`）；已确认过期或同行广告帖顺手调 `ledger.mjs mark-seen` 缓存跳过。

按 `my-profile.md` 细分产品与目标海外买家，组合以下 **4 类英文反向词**（每次短跑选 3~5 组）：

1. **显性求供应商推荐词**：
   - `looking for custom box supplier`
   - `recommend packaging manufacturer low MOQ`
   - `anyone know a good cosmetic box printer`
   - `need custom rigid gift box for my brand`
2. **垂直品类创业 / 新品上线词**：
   - `launching skincare brand packaging`
   - `small batch supplement box packaging`
   - `custom chocolate gift box supplier`
   - `opening bakery commercial oven recommendation`
3. **吐槽 / 换供应商痛点词**：
   - `packaging supplier delay alternative`
   - `custom box printing color mismatch`
   - `packaging MOQ too high`
4. **高价值垂直群组关键词**（先在已加入或公开群组内搜 `packaging` / `box supplier` / `MOQ` / `equipment`）：
   - `Shopify Entrepreneurs` / `Ecommerce Brand Owners`
   - `Skincare & Cosmetics Business Owners` / `Indie Beauty Founders`
   - `Private Label Cosmetics` / `Packaging Design & Sourcing`

---

## 2. Facebook 真机实操与链接保留规范

1. **网络与登录门禁**：
   - 进入 `facebook.com` 先检查是否能正常访问且处于工作账号登录态；
   - 若遇到未登录、账号安全检查（Checkpoint）、双因素验证或人机确认，立即暂停并移交用户在可见浏览器里手动处理，绝不绕过。
2. **可见讨论区与纯图帖核对（遵守群规与数据最小化）**：
   - 优先关注买家自发的公开求购主帖；若在同主题求购帖当前首屏可见讨论中看到明确 B2B 询盘（如 *"Following! I need 1,000 units too"*），可轻量记录（不批量翻滚抓取评论库，不采集非公开个人信息）；
   - 遇到以大图/彩底字卡片形式发布的求购帖（正文 DOM 文字极短时），查看首图核对公开需求文字后再判定。
3. **链接完整保留与匿名成员处理**：
   - 尽量捕获**帖子直达链接**（如 `/groups/<groupId>/posts/<postId>/` 或 `/permalink/...`）与**发帖人/评论者个人主页或品牌专页链接**；
   - 若遇到按钮折叠的相对时间链接（如 `2d` / `3w`），提取其 `href` 作为稳定原帖直达链接；
   - 若群组帖发帖人为 `Anonymous member` / `Anonymous participant`：这类账号无法直达私信主页，但可以保留 `post_url` 供用户在原帖下留一条纯干货无硬广公开软回复（`buyer_post`），`ledger.mjs` 不会把不同帖子的 `Anonymous member` 误判重复；
   - 写入台账时，`ledger.mjs` 会自动在去重键中剥离 `fbclid` / `__cft__` / `__tn__` 等追踪参数，但展示链接保留安全可点击跳转。
4. **顺手核验公开线索价值（不深挖隐私）**：
   - 如果发帖人挂了自己的品牌专页（Page）或主页简介里有公开官网 URL / 商务邮箱，可顺手记在 `备注` 中方便用户多渠道触达（如同时发英文开发信）；
   - **绝不编造**主页上没出现的邮箱或 WhatsApp 号码。

---

## 3. 净水鉴真规则（剔除海外高频假线索）

Facebook 包装与设备类搜索最大的噪音是 **大量巴基斯坦/南亚/中国贸易商与同行刷屏**，遇到以下特征一律一票否决：
1. **同行卖方广告帖**：正文出现 `We offer custom boxes`, `Free shipping worldwide`, `DM for quote`, `WhatsApp +92 / +86`, `Custom packaging at wholesale prices`, `100% customizable`；
2. **评论区同行抢单**：评论里狂发 `Inbox me`, `We are direct manufacturer`, `Check DM`, `WhatsApp me for best rate`；
3. **纯设计接单 freelancer / 视觉作品集**：只卖刀版设计或 3D 渲染图，不采购实物产品。

**真正的高意向海外买家特征**：
- 帖子以第一人称品牌主/采购视角发问：*"Hi everyone, launching my organic serum line next month and need 1,000 custom tuck boxes with foil stamping — Alibaba quotes are either huge MOQs or slow replies. Any reliable printer recommendations?"*（`buyer_post` · A 级）
- 群组讨论评论区跟问（入库带原帖上下文）：*"[Custom Rigid Box Recommendations] Comment: Following! I'm also looking for a reliable rigid box supplier for our holiday gift sets (around 500–1000 units to start)."*（`competitor_comment` · A 级）

---

## 4. 英文破冰提醒（联动 `outreach-rules.md`）

- Facebook 触达一律用**简短、平等、地道英文**（2~4 句），且**同批次多条 DM 必须错开句式与开场**（`ledger.mjs` 会自动检测垃圾模板腔与高相似度）；
- 买家在群组自发求推荐帖 → 可生成 1 句无硬广纯干货评论（若群规可见“No self-promotion”，公开评论栏只给客观工艺/选型建议，不提自家工厂）+ 1 条低摩擦 Messenger 私信；
- 他人帖评论区跟问买家（`competitor_comment`）→ 仅生成 1 对 1 私信，不在原帖楼下公开抢评。
