# 渠道实战攻略：Reddit（免登录公开 JSON/RSS · 海外高意向长文求购）

Reddit 是海外中小品牌创始人、Shopify/Amazon 卖家、餐饮/零售店主与采购人员倾诉供应链痛点、求靠谱供应商推荐的超高信噪比阵地：**几乎无国内同行刷屏，且支持免登录直接读取结构化 JSON 与 RSS**。

---

## 1. 信息源获取方式（Mode 1：免登录优先，零封号风险）

1. **优先方式：原生公开 `.json` / `.rss`（无需登录、无需开浏览器）**
   - 任意搜索结果 URL 加 `.json` 即可拉取结构化帖子列表（含精确 `created_utc` 时间戳、标题、正文 `selftext`、作者 `author`、原帖 `permalink`）：
     - 全站按新搜：`https://www.reddit.com/search.json?q=<encoded_query>&sort=new&t=month&limit=25`
     - 指定子版块搜：`https://www.reddit.com/r/<subreddit>/search.json?q=<encoded_query>&restrict_sr=1&sort=new&t=month&limit=25`
     - 读单帖正文与评论：`https://www.reddit.com/r/<subreddit>/comments/<postId>.json?limit=30&sort=new`
   - **请求纪律**：带上清晰无伪装的 `User-Agent`（如 `LeadHunterResearch/0.4`），每次请求间隔 2~4 秒，绝不高频并发。
2. **兜底方式（若 `.json` 返回 `429` 或 `403`）**：
   - 先用宿主 Web Search 跑 `site:reddit.com/r/<sub1> OR site:reddit.com/r/<sub2> "<query>"` 定位近 90 天帖子；
   - 或切 **Ego Lite** 打开 `https://old.reddit.com/r/<subreddit>/search?q=...&restrict_sr=on&sort=new&t=month`（`old.reddit.com` 是极简纯 HTML，结构稳定极易提取，不需登录也能读完整正文与评论）。

---

## 2. 高价值垂直子版块与英文反向词

按行业在目标子版块内用**买方求助与换厂吐槽词**检索（每次精选 3~5 组）：

- **高频创业与电商板块**：`r/Entrepreneur`、`r/smallbusiness`、`r/shopify`、`r/ecommerce`、`r/FulfillmentByAmazon`、`r/dropship`
- **垂直行业板块示例**：
  - 包装/消费品：`r/PackagingDesign`、`r/SkincareAddiction`（配合 brand/launch）、`r/Indiemakeupandmore`、`r/candlemaking`、`r/Supplements`
  - 服装小单：`r/streetwearstartup`、`r/ClothingStartups`、`r/fashionstartup`、`r/Apparel`
  - 餐饮/咖啡/烘焙：`r/coffee`、`r/barista`、`r/restaurantowners`、`r/Baking`、`r/foodtrucks`
- **高命中买方搜索词**：
  - `"looking for" ("manufacturer" OR "supplier") "low MOQ"`
  - `"recommend" "<product>" ("factory" OR "printer" OR "vendor")`
  - `"Alibaba" ("MOQ too high" OR "quality issue" OR "alternative") "<product>"`
  - `"launching my" "<niche>" ("packaging" OR "boxes" OR "manufacturer")`

---

## 3. 净水鉴真与 90 天防过期

- **时间精准**：`created_utc` 转成 `YYYY-MM-DD` 写入 `signal_date`；默认 `t=month` 或 `t=year` 配合 90 天拦截（老高热求助帖里的近 90 天新评论“Following / I also need this”同样可收为 `competitor_comment`）。
- **直接剔除**：
  - 标明 `[For Hire]` / `[Promo]` / `We offer` / `DM me for wholesale` 的同行贴；
  - 仅做概念作业的学生贴（`for my university project`）或纯 C 端单件定制（`just need 1 box for a gift`）；
  - 账号已注销的 `[deleted]` 发帖人（无主页且无法私信）。
- **链接保留**：
  - `post_url` 存人类可点击网页链接 `https://www.reddit.com/r/<sub>/comments/<id>/`（不要存 `.json` 链接！）；
  - `author_url` 存 `https://www.reddit.com/user/<author>`（`ledger.mjs` 会自动统一归一化 `old.reddit.com`、`.json` 与 `/u/`）。

---

## 4. Reddit 社区铁律（零自推红线！）

- **公开评论 (`buyer_post`) 严禁任何自推与引流**：Reddit 板块版主和社区用户对营销号零容忍——评论区绝对不能写 `DM me`、`check my profile`、`we are a manufacturer`、`our factory`、`WhatsApp`（`ledger.mjs` 已内置 `reddit_self_promo_comment` 高危报警！）；
- **正确姿势**：公开评论只给 1~2 句极其扎实的中立避坑/工艺/结构经验；把“我们是做这个的、可以发实拍或核对结构”放在 **1 对 1 Reddit Chat / PM (`dm_draft`)**，控制在 **40~85 英文词**、语气平等克制。
