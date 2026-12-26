# Lead Hunter Skill — 产品与架构设计规格（v0.5.1）

> **设计原则**：Doc-First、Agent-Native、零重型依赖、工具解耦、公私物理隔离、全渠道可插拔、合规只读、越跑越准。

---

## 1. 产品定位与核心目标

### 1.1 为什么从独立 Web 工作台转向通用 Agent Skill？
- **宿主普及化趋势**：大众桌面办公 Agent（如 WorkBuddy、Claude Cowork）与开发者 Agent（Antigravity、DeepSeek Harness、Cursor）正在成为统一的本地运行底座；重复造前后端 UI 与定时任务轮子维护成本过高。
- **对抗平台 DOM 脆弱性**：传统硬编码爬虫脚本在社媒与网站改版后极易失效；改由通用 Agent 结合公开接口/搜索引擎/真实浏览器现场语义理解页面，配合轻量化渠道 SOP 与防坑提示，跨平台泛化能力更强、维护成本降一个量级。
- **全渠道统一台账 + 面向自定义扩展**：无论是社媒显性求购（小红书/Facebook/Reddit/抖音/知乎）、外围搜索主动建联（海外独立站/LinkedIn/IG/TikTok）、本地商业地图（Google Maps）还是国内招中标公告（`tender`），最终都沉淀进同一套去重、防过期、质检与复盘体系；并为后续用户自定义私有渠道预留 `<DATA_DIR>/custom-channels/<slug>.md` 插槽。

### 1.2 核心非目标与合规底线（明确不做）
- ❌ 不做独立前后端 Web 服务、不做重型数据库、不引入第三方 npm 依赖；
- ❌ 不做自动批量评论、自动群发私信或自动发冷邮件（规避社媒 Shadowban、封号与邮箱进垃圾箱风险）；
- ❌ 不做任何绕过登录墙或自动破解滑块/验证码（CAPTCHA）的能力；
- ❌ 不做未经平台许可的批量评论区滚屏爬取，**不采集 IP 属地等个人隐私数据**（遵循数据最小化原则，仅在用户可见窗口与平台服务条款及频率限制下，辅助整理公开发布的 B2B 采购需求与公开业务联络信息，并完整留存来源链接与用途）；
- ❌ 不在 Skill 内部耦合定时调度器（定时运行交由宿主原生调度能力承载）。

---

## 2. 数据、多业务档案、自定义渠道与隐私隔离架构

Skill 代码本体与用户私有数据**严格物理分离**，并支持**多业务档案隔离**与**用户自定义渠道卡**：

| 层次 | 目录位置 | 内容 | 是否进入公开仓库 |
|---|---|---|---|
| **Skill 程序本体（单包自包含）** | `skills/lead-hunter/`（或宿主全局技能目录） | 寻客执行 SOP、10 渠道攻略、按需复盘手册（`references/retro-sop.md`）与 `ledger.mjs`，零外部依赖 | ✅ 100% 通用脱敏，可公开分发 |
| **默认用户数据目录（单业务兼容）** | 固定全局优先目录（`用户显式指定 > ~/lead-hunter-data/ > 桌面/找客户台账/ > <cwd>/lead-hunter-data/`） | `my-profile.md`、`learnings.md`（执行经验）、`leads.json`（v3）、`leads.csv`、`reports/*.md`、`custom-channels/*.md`（可选） | ❌ 严禁提交，升级 Skill 不丢失 |
| **多业务命名档案目录（可选）** | `<ROOT_DATA_DIR>/profiles/<slug>/`（通过 `--profile <slug>` 切换） | 每条产品线/行业独立的 `my-profile.md`、`learnings.md`、`leads.json`、`leads.csv`、`reports/*.md`、`custom-channels/*.md` | ❌ 严禁提交，避免跨行业混表 |

- **用户自定义渠道扩展槽（AI 自动踩点建卡 + 声明式 Frontmatter 驱动）**：
  - 用户无需手写规则：只需在对话中给出一个目标网址（或站点名）与要找哪类客户，Agent 先**只读踩点 1~2 页**（探测获取模式 Mode 1~4、登录/风控情况、链接杂参、日期、噪音特征及**是否具备站内私信功能**——若无站内 DM 需走外链官网邮箱/表单，优先将 `default_source_type` 设为 `public_listing`；强验证码/纯手机封闭端直接劝退），自动起草 `<DATA_DIR>/custom-channels/<channel-slug>.md`（模板见 `references/channels/_custom-template.md`）交用户确认；
  - 自定义渠道卡顶部支持轻量 YAML Frontmatter（零第三方依赖解析）：
    - `channel`：唯一英文/数字/下划线标识（如 `hacker_news`、`canton_fair`）；
    - `label`：展示在 `leads.csv`「渠道」列与报告标题中的可读中文/显示名；
    - `mode`：所属采集模式（`mode1_public` / `mode2_serp` / `mode3_browser` / `mode4_maps`）；
    - `default_source_type`：当写入线索未显式传 `source_type` 时自动套用的场景（`buyer_post` / `competitor_comment` / `public_listing` / `tender_notice`）；
    - `strip_query_params`：该站特有的易变翻页/会话/追踪参数列表（如 `[page, spm, trace_id]`），`ledger.mjs` 在 URL 归一化去重与 `seen_posts` 缓存中自动剥离；
  - `SKILL.md` 阶段 1 路由遵循：**用户 `<DATA_DIR>/custom-channels/<slug>.md` 优先 > Skill 内置 `references/channels/<slug>.md` > 触发自动踩点建卡 SOP**；
  - `ledger.mjs channels` 可一键列出全部 10 个内置渠道 + 当前档案已建自定义渠道。
- **隐私门禁**：`scripts/check-privacy.mjs` 扫描公开区是否存在密钥/Token、硬编码个人绝对路径、`my-profile.md` / `learnings.md` / `leads.csv` / `leads.json` 误放、以及可选本地屏蔽词表（`.local-docs/privacy-blocklist.txt`）中的私密实体。

---

## 3. 全渠道信息源获取矩阵（4 大获取模式 · 10 大内置渠道）

为保持上下文轻盈，采用**渐进披露**：每次只按本次目标渠道加载 1 份攻略文件。

| 获取模式 | 覆盖渠道 | 攻略文件 | 核心获取方式 | 封号/验证风险 | 默认场景类型 (`source_type`) |
|---|---|---|---|---|---|
| **Mode 1：免登录公开源** | **Reddit** (`reddit`) | `channels/reddit.md` | 原生免登录 `.json` / `.rss` / `site:reddit.com`；限流时切 Ego Lite 读 `old.reddit.com` | 极低 | `buyer_post` / `competitor_comment` |
| **Mode 1：免登录公开源** | **国内公开招中标** (`tender`) | `channels/tender.md` | 中国政府采购网 `search.ccgp.gov.cn`、公共资源交易平台与搜索引擎聚合中标/采购公告 | 零 | `tender_notice` |
| **Mode 2：外围 SERP + 富化** | **海外独立站 / 品牌官网** (`shopify` / `website`) | `channels/shopify-web.md` | Google/Bing Dorks 发现垂直品牌 + 轻量抓取首页与 `/contact` `/about` `/wholesale` 公开商务邮箱 | 零 | `public_listing` |
| **Mode 2：外围 SERP + 极低频核验** | **LinkedIn** (`linkedin`) | `channels/linkedin.md` | 先用 `site:linkedin.com/posts` 或 `/in` 外围初筛，再精选 ≤15 页用 Ego Lite 慢速核验 | 高（严禁站内狂翻） | `buyer_post` / `public_listing` |
| **Mode 3：强登录社媒深挖** | **小红书** (`xiaohongshu`) | `channels/xiaohongshu.md` | 用户可见浏览器辅助阅读，B 端场景锚词 + 纯图帖核对 + 仅看首屏公开 B2B 询盘（不采 IP 属地） | 中 | `buyer_post` / `competitor_comment` |
| **Mode 3：强登录社媒深挖** | **Facebook** (`facebook`) | `channels/facebook.md` | Ego Lite 搜 Groups / Recent Posts，过滤巴基斯坦/南亚同行刷屏与匿名成员处理 | 中 | `buyer_post` / `competitor_comment` |
| **Mode 3：强登录社媒深挖** | **抖音** (`douyin`) | `channels/douyin.md` | 遵守平台条款与频控，用户可见窗口轻量浏览公开开店/设备求购主帖与首屏公开询盘（≤5 条/轮，不采 IP 属地） | 中高（严格控速） | `buyer_post` / `competitor_comment` |
| **Mode 3：外围直达 + 浏览器补充** | **知乎** (`zhihu`) | `channels/zhihu.md` | `site:zhihu.com/question` 外围直达高意向选型问答 + Ego Lite 按时间排序看近期回答与评论追问 | 低 | `buyer_post` / `competitor_comment` |
| **Mode 3：外围初筛 + 主页 Bio** | **Instagram / TikTok** (`instagram` / `tiktok`) | `channels/instagram-tiktok.md` | 外围搜索初筛垂直品牌 + Ego Lite 核验 Bio 官网/Linktree/商务邮箱与近 90 天发帖活跃度 | 中 | `public_listing` / `competitor_comment` |
| **Mode 4：本地商业地图** | **Google Maps** (`google_maps`) | `channels/google-maps.md` | Ego Lite 地图搜索 `<品类门店> <城市>`，提取门店名、官网、公开电话、地址与近期评价活跃度 | 低 | `public_listing` |
| **Custom：自定义渠道** | 任意 `<slug>` | `<DATA_DIR>/custom-channels/<slug>.md`（模板见 `channels/_custom-template.md`） | 按用户自定义规则选择 Mode 1~4 | 视目标站而定 | 按规则指定 4 场景之一 |

---

## 4. 端到端执行工作流（4 阶段状态机）

### 阶段 0：首次建档与多业务防混表（仅当目标档案无 `my-profile.md` 时触发）
1. 先用 `ledger.mjs profiles --dir <ROOT_DATA_DIR>` 检查已有业务档案；若换不同行业/产品线，主动建议新建独立业务档案（`--profile <slug>`）。
2. 参考 `templates/profile-packaging.md`（消费品供应链）或 `templates/profile-equipment.md`（商用/工业设备）一屏提出 **4 个白话短问**，生成含「重点买家 / 排除黑名单 / 高噪避坑词 / 真实筹码白名单」的 `my-profile.md`。

### 阶段 1：启动对齐与复利选词（每次必走，红线 1 不可跳过）
1. 路由并按需加载本次目标渠道攻略（优先 `<DATA_DIR>/custom-channels/<slug>.md`，其次内置 `references/channels/<slug>.md`）；若 `<DATA_DIR>/learnings.md` 存在，一并加载作为本机最高优先级的本地提速与防坑规则。
2. 新建档案先显式执行 `ledger.mjs init`，再执行只读 `ledger.mjs keys --dir <ROOT_DATA_DIR> [--profile <slug>] --channel <ch>` 加载按渠道过滤的历史去重键与 `keyword_history`。
3. 结合历史词库与渠道攻略生成 3~5 组买方视角反向词/检索式（社媒用买方口语反向词，外围 SERP 用 `site:` / `inurl:` 检索式，招中标用产品+中标/采购组合词）。
4. 输出 **1 条精简「开工对齐卡」并结束本轮回复等待用户确认**（**即使用户首句已给齐产品、平台与条数，也严禁同一轮自问自答直接开跑**）。

### 阶段 2：按模式自适应采集与边逛边筛短跑
1. **能力按模式路由**：
   - Mode 1（Reddit JSON/RSS、公开招中标）与 Mode 2 外围初筛（Shopify/官网/LinkedIn SERP/知乎外围）：**优先用免登录轻量网络请求 / Web Search / Web Fetch，零封号风险且无需浏览器即可启动**，仅在遇限流、JS 渲染或需深看评论/Bio 时升级至 Ego Lite；
   - Mode 3/4（小红书/Facebook/抖音/Google Maps）：按 `references/browser-sop.md` 优先 Ego Lite（临时脚本放系统临时目录覆写复用、收工清理），无浏览器工具时坦诚停止绝不编造。
2. **4 条硬门槛鉴真 + 即时落盘**：
   - 原文/官网/标讯明确证据 + 至少一个真实直达链接 + 默认 90 天时效门禁（官网/地图若无发布日则核近期活跃度/评价日）+ 非同行/黑名单与防误杀去重；
   - **严禁攒满全部目标条数才写盘**：每确认 1~2 条真买家即调用 `ledger.mjs append` 落盘并检查 `warnings`；排除帖调用 `mark-seen`。

### 阶段 3：原生复盘出报与跟进闭环
- 一步运行 `ledger.mjs report --dir <ROOT_DATA_DIR> [--profile <slug>] --channel <ch> --run-id <id> --summary-file <summary.json>`：更新 UTF-8 BOM `leads.csv`（保留用户手改状态与备注 + `EBUSY` 占锁降级写 `leads.pending.csv`）并输出带原生「本轮巡航复盘」的 `reports/YYYY-MM-DD-<channel>.md`。

---

## 5. `scripts/ledger.mjs` 确定性引擎与 CLI 规格（v0.5）

零外部依赖（仅用 `node:fs`、`node:path`、`node:url`），兼容 Node.js 18+，向后 100% 兼容 v2/v3 台账与 17 列 CSV。

### 5.1 全渠道 URL 归一化与精准防误杀去重
- **多渠道 URL 归一化**：
  - **小红书**：`/explore/<id>`、`/search_result/<id>`、`/discovery/item/<id>` 统一规整为 `xiaohongshu.com/explore/<id>`；剥离 `xsec_token`、`xsec_source` 等易变参数（原展示链接保留 `xsec_token=`）；
  - **Facebook**：保留 `/groups/<gid>/posts/<pid>`、`/permalink/<pid>`、`story_fbid`、`id`，剥离 `fbclid`、`__cft__*`、`__tn__`；
  - **Reddit**：`old.reddit.com` / `np.reddit.com` 归一化为 `reddit.com`，剥离 `.json`/`.rss`，`/r/<sub>/comments/<id>/<slug>` 规整为 `/r/<sub>/comments/<id>`，`/u/<name>` 规整为 `/user/<name>`；
  - **抖音 / TikTok / Instagram / LinkedIn / 知乎 / Shopify 官网**：剥离各平台追踪参数（`enter_from`、`from_gid`、`is_from_webapp`、`sender_device`、`igsh`、`igshid`、`trk`、`trkInfo`、`lipi`、`lici`、`srsltid`、`gclid`、`variant` 等），保留核心实体标识（如抖音 `modal_id`、知乎 `question`/`answer`）；
  - **Google Maps**：剥离易变的 `@lat,lng,zoom` 视口坐标段，保留 `/maps/place/<name>` 或 `cid` / `place_id`。
- **四道防误杀判重**：同渠道内 `dedup_key`、`author_url`、以及仅当至少一方缺少 `author_url` 时的 `post_and_name` 与非通用 `buyer_name`（屏蔽 `momo`、`😴`、`Anonymous member`、`Facebook user` 等；双方有不同有效 `author_url` 时绝不按昵称误杀）。

### 5.2 四场景分流（`source_type`）与报告草稿标签
| `source_type` | CSV 中文标签 | `public_reply_draft` 规则 | 报告中 `dm_draft` 区块标题 | 典型渠道 |
|---|---|---|---|---|
| `buyer_post` | `自发求购` | 生成 1~2 句无硬广软回复 | `1 对 1 私信草稿` | 小红书 / FB / Reddit / 知乎 / LinkedIn 求购帖 |
| `competitor_comment` | `公开讨论询盘` | 强制填 `非本人主帖评论区勿留评` | `1 对 1 私信草稿` | 小红书 / FB / 抖音 / 知乎 / Reddit 公开讨论中的 B2B 询盘 |
| `public_listing` | `官网/名录建联` | 强制填 `非帖文渠道无需评论` | `冷邮件 / 主动建联破冰草稿` | 海外独立站 / 品牌官网 / Google Maps / LinkedIn 主页 / IG & TikTok Bio |
| `tender_notice` | `招中标公告` | 强制填 `招中标公告无需评论` | `招中标电联 / 商务对接破冰草稿` | 中国政府采购网 / 公共资源交易平台 / 招标公告 |

### 5.3 非阻断代码级质检（Draft & Context Lint Warnings）
1. `xhs_comment_banned_word`：中文 `buyer_post` 公开评论含吞评高危引流/硬广词；
2. `reddit_self_promo_comment`：Reddit `buyer_post` 公开评论含直接自推/引流词（`DM me`、`check my profile`、`we are a manufacturer`、`our factory`、`whatsapp` 等），易被版主秒删封号；
3. `fb_spam_template`：英文草稿含中式垃圾开发信模板腔（`Dear Sir/Madam`、`leading manufacturer in China`、`high quality, competitive price` 等）；
4. `cold_email_too_long`：英文主动建联/社媒 DM 超过 140 英文词，提醒精简至 40~100 词提升回复率；
5. `dm_too_similar`：同渠道同批/近期 `dm_draft` 字符 3-gram Jaccard 相似度 `>= 0.55`；
6. `short_contextless_evidence`：`competitor_comment` 短证据（< 14 字）未带原帖主题前缀；
7. `generic_name_missing_author_url`：高频公共/占位昵称缺失 `author_url`。

### 5.4 CLI 子命令一览
所有数据子命令支持 `--dir <rootDir> [--profile <slug>]`：
- `profiles` / `channels` / `schema` / `init` / `keys [--channel <ch>] [--seen-limit 200]` / `append` / `mark-seen` / `record-run` / `report [--summary-file <json>]` / `sync` / `stats` / `invalid` / `mark-retro [--note <text>]`。

---

## 6. 按需加载的复盘与自我迭代模块（`references/retro-sop.md`）

将“业务执行（`SKILL.md`）”与“经验复盘（`references/retro-sop.md`）”在**同一个 `lead-hunter` 单包内按需解耦**：平时寻客不加载复盘规则（零上下文浪费），仅在达到触发条件或会话收尾时按需读取，同时让 SkillHub 分发与用户安装保持单包开箱即用：

### 6.1 双轨防遗忘触发机制
1. **跨会话确定性硬计数（`ledger.mjs` 驱动）**：
   - `leads.json` 记录 `retro` 元数据：`{ last_retro_at, last_retro_runs_count, last_retro_invalid_keys, retro_count, last_note }`（向后兼容无该字段的旧台账）；
   - `keys` / `stats` / `report` 自动计算 `runs_since_last_retro`（距离上次复盘的新增巡航轮次）与 `unreviewed_invalid_count`（用户新标为 `无效` 且尚未复盘的线索数）；
   - 当 **`runs_since_last_retro >= 5`** 或 **`unreviewed_invalid_count >= 5`** 时返回 `retro_suggested: true` 与具体 `retro_reasons`，驱动 Agent 主动暂停并提醒进入复盘。
2. **会话内实时软触发（`SKILL.md` 末尾 2 行提醒）**：
   - 本会话累计处理超过 **20 个目标线索**，或完成 **5 次完整获客闭环**；
   - 连续遇到 **2 次以上同类报错/反爬拦截**，或摸索出明显更快的新路径时，解决当前步骤后立即提醒按 `references/retro-sop.md` 复盘。

### 6.2 三层隔离落盘与硬约束
1. **仅提取跨会话增量经验（拒绝一次性流水）**：围绕 3 个维度（仅写有变化的项）：**提速捷径** / **踩坑与规避** / **规则修正**；每条严格 **1~2 句话**并带 `(YYYY-MM-DD)` 日期戳。
2. **三层物理隔离落盘（绝不污染 Skill 安装目录）**：
   - 执行捷径、宿主/浏览器防坑、反爬规律、规则修正 → 写入 `<DATA_DIR>/learnings.md`；
   - 行业黑名单新增、高噪词剔除（含 `ledger.mjs invalid` 证据）→ 提案更新 `<DATA_DIR>/my-profile.md`（或自定义渠道卡 `<DATA_DIR>/custom-channels/<slug>.md`）；
   - 通用 SOP 源码改进 → 普通使用仅记入 `learnings.md` 覆盖生效，绝不直接改写全局已安装的 Skill 目录（除非用户明确处于源码仓库开发中并同意修改）。
3. **冲突直替 + 容量封顶**：
   - 新规则与旧规则冲突时**直接替换旧条目**，严禁叠加废话；
   - `<DATA_DIR>/learnings.md` 硬容量上限 **≤ 30 条（约 120 行）**，接近上限时强制在提案中合并或淘汰失效老规则。
4. **先出提案、确认后再改文件 + 会话交接备忘**：
   - Step 1：输出《本次提炼清单》（标明目标文件与 `新增 / 替换 / 合并淘汰`），停止等待用户确认；
   - Step 2：确认后写入文件，并调用 `ledger.mjs mark-retro` 归零跨会话复盘计数器；
   - Step 3：输出极简「会话交接备忘」（仅写当前进度、待办未完线索与下轮起点），方便开新会话无缝接着干。
