# 渠道实战攻略：海外独立站与品牌官网（`shopify` / `website` · 外围 Dorks + 商务邮箱）

本渠道属于**主动建联品牌库（`source_type: public_listing`）**：不依赖任何社媒账号、零封号风险，通过搜索引擎精准定位正在运营的海外中小品牌独立站，再从公开页面提取品牌特征与官方商务邮箱，生成高度定制化的英文 Cold Email。

---

## 1. 两步获取法（Mode 2：搜索引擎发现 + 官网公开页富化）

### Step 1：用 Google / Bing Dorks 外围发现精准独立站
严禁泛搜大词，用**建站指纹 + 细分品类 + 商业意图词**组合检索（每次选 3~5 组）：
- **Shopify 垂直品牌**：
  - `site:myshopify.com "<niche>" ("serum" OR "skincare" OR "supplement")`
  - `inurl:/collections/all "<niche>" "free shipping" -"amazon" -"etsy"`
  - `inurl:/pages/wholesale "<niche>" ("custom" OR "brand" OR "founded")`
- **独立品牌官网（不限 Shopify）**：
  - `"stockists" OR "wholesale" "<niche>" ("organic" OR "artisan" OR "small batch")`
  - `"our story" "<niche>" "contact us" "@gmail.com" OR "hello@"`
  - `"powered by shopify" "<niche>" "<target country e.g. Australia / UK / USA>"`

### Step 2：轻量访问官网公开页富化（Web Fetch 优先，JS 渲染站切 Ego Lite）
对初筛出的独立站，仅访问 2~3 个公开页面（**绝不深爬整站、绝不绕过防爬**）：
1. **首页 / `/collections`**：确认品牌真实在售产品、视觉风格、包装或成衣档次（如是否用硬质天地盖礼盒、哑光烫金盒、极简咖啡袋、小众设计师卫衣），记下 1 个具体真实 SKU 名称作为破冰锚点；
2. **`/pages/contact`、`/pages/about`、`/pages/wholesale` 或页脚**：提取**官网公开展示的商务邮箱**（如 `hello@brand.com`、`wholesale@`、`info@`）、品牌所在国家/城市，以及 Instagram/LinkedIn 公开链接。

---

## 2. 净水鉴真规则（踢掉 4 类低价值站）

一票否决直接跳过并记 `mark-seen`：
1. **已停运 / 密码页 / 僵尸测试站**：显示 `Opening soon`、`Password required`、商品售罄且版权/博客停留在 2 年前；
2. **大型跨国巨企或纯分销杂货铺**：大集团（如欧莱雅/雅诗兰黛级）小厂极难直达决策人；纯综合卖场/Dropshipping 搬运杂货站不做自有品牌包装或代工；
3. **同行供应商/代理商官网**：本身就是卖包装、卖设备、卖批发耗材的 B2B 网站；
4. **完全无公开联系方式且无社媒入口的空壳站**。

---

## 3. 台账写入与时效说明

- `channel`：Shopify 站填 `shopify`，通用品牌官网填 `website`；
- `source_type`：固定填 **`public_listing`**（`ledger.mjs` 自动标注 `非帖文渠道无需评论`，报告中自动渲染为「冷邮件 / 主动建联破冰草稿」）；
- `buyer_name`：填**品牌名**（如 `Aura Botanical Skincare`，不要把网址或括号塞进名字）；
- `post_url`：填具体产品页或 `/contact` 页 URL；`author_url`：填品牌官网首页根域名 `https://brand.com`（便于跨页去重同一品牌！）；
- `signal_date`：若官网有近期博客/上新/评论日期可填（验证活跃度）；若为常青官网未标日期可留空（不触发 90 天误拒）；
- `evidence_quote`：写明从官网观察到的**具体在售产品与匹配理由**（例：`Shopify skincare brand selling 30ml glass serum & holiday gift sets; active store with public contact hello@xxx.com`）；
- `notes`：记录提取到的**公开商务邮箱**、所在国家、公开社媒链接及具体参考 SKU（**严禁编造官网未展示的邮箱！**）。

---

## 4. 英文 Cold Email 草稿规范（高回复率防进垃圾箱）

- **结构（45~90 words，3~4 句，含 1 行极简 Subject）**：
  - `Subject:` 3~6 个词、极朴素（如 `Quick packaging note for [Brand]`，绝不全大写、不加感叹号）；
  - 第 1 句：点出你在对方官网看到的**1 个真实具体产品/细节**（证明不是群发机器人）；
  - 第 2 句：用 1~2 条 `my-profile.md` 白名单筹码说明相关性；
  - 第 3 句：零压力微行动呼吁（问要不要发 2~3 张同类实拍参考，**绝不在首封信附带一堆外链或长篇工厂吹嘘**）；
- 严禁触发 `Dear Sir/Madam`、`leading manufacturer in China`、`high quality, competitive price` 等垃圾模板腔（`ledger.mjs` 会自动报警）。
