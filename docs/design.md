# Lead Hunter Skill — 产品与架构设计规格（v0.3）

> **设计原则**：Doc-First、Agent-Native、零重型依赖、工具解耦、公私物理隔离、合规只读、越跑越准。

---

## 1. 产品定位与核心目标

### 1.1 为什么从独立 Web 工作台转向通用 Agent Skill？
- **宿主普及化趋势**：大众桌面办公 Agent（如 WorkBuddy、Claude Cowork）与开发者 Agent（Antigravity、DeepSeek Harness、Cursor）正在成为统一的本地运行底座；重复造前后端 UI 与定时任务轮子维护成本过高。
- **对抗平台 DOM 脆弱性**：传统硬编码爬虫脚本在小红书、Facebook 等社媒前端微调选择器后即失效；改由通用 Agent 结合真实浏览器现场语义理解页面，配合轻量化 SOP 与防坑提示，跨平台泛化能力更强、维护成本降一个量级。
- **单人高杠杆提效**：优先服务“单人单机轻量减负”场景——无需多人团队权限或服务器，只需打开 Agent 对话，10~20 分钟跑出一批可直接触达的高净值真买家清单。

### 1.2 核心非目标（明确不做）
- ❌ 不做独立前后端 Web 服务、不做重型数据库、不引入第三方 npm 依赖；
- ❌ 不做自动批量评论、自动群发私信（规避社媒 Shadowban 幽灵吞评与封号风险）；
- ❌ 不做任何绕过登录墙或自动破解滑块/验证码（CAPTCHA）的能力；
- ❌ 不在 Skill 内部耦合定时调度器（定时运行交由宿主原生调度能力承载）。

---

## 2. 数据、多业务档案与隐私隔离架构

Skill 代码本体与用户私有数据**严格物理分离**，并支持**多业务档案隔离**（向后兼容单目录模式）：

| 层次 | 目录位置 | 内容 | 是否进入公开仓库 |
|---|---|---|---|
| **Skill 程序本体** | `skills/lead-hunter/`（或宿主 `~/.workbuddy/skills/lead-hunter/`） | `SKILL.md`、`references/`、`templates/`、`scripts/ledger.mjs` | ✅ 100% 通用脱敏，可公开分发 |
| **默认用户数据目录（单业务兼容）** | 固定全局优先目录（`用户显式指定 > ~/lead-hunter-data/ > 桌面/找客户台账/ > <cwd>/lead-hunter-data/`） | `my-profile.md`、`leads.json`（v3：含 `leads` + `seen_posts` + `runs`）、`leads.csv`、`reports/*.md` | ❌ 严禁提交，升级 Skill 不丢失 |
| **多业务命名档案目录（可选）** | `<ROOT_DATA_DIR>/profiles/<slug>/`（通过 `--profile <slug>` 切换） | 每条产品线/行业独立的 `my-profile.md`、`leads.json`、`leads.csv`、`reports/*.md` | ❌ 严禁提交，避免跨行业混表 |

- **路径安全校验**：`<slug>` 仅允许字母、数字、中文、下划线与连字符，严格禁止 `..` 与路径分隔符，防止目录穿越。
- **隐私门禁**：`scripts/check-privacy.mjs` 扫描公开区是否存在常见密钥/Token、硬编码个人绝对路径、`my-profile.md` / `leads.csv` / `leads.json` 误放、以及可选本地屏蔽词表（`.local-docs/privacy-blocklist.txt`）中的私密实体。

---

## 3. 端到端执行工作流（4 阶段状态机）

### 阶段 0：首次建档与多业务防混表（仅当目标档案无 `my-profile.md` 时触发）
1. 先用 `ledger.mjs profiles --dir <ROOT_DATA_DIR>` 检查已有业务档案：
   - 若已存在另一行业的档案，而用户本次要找的是**不同产品线/行业**客户，主动建议新建独立业务档案（如 `--profile packaging` / `--profile bakery`），严禁把两套行业的线索写进同一张 `leads.csv`。
2. 建档时参考 `templates/profile-packaging.md`（消费品供应链）或 `templates/profile-equipment.md`（商用/工业设备）的结构，一屏提出 **4 个白话短问**（用户第一句话已提供的字段自动预填）：
   - 具体卖什么产品？（若填“包装/建材/器械/设备”等过宽大类，追问一次细分品类）
   - 所在地、接单范围（同城/全国/出口）与体量/起订量门槛？（未提供城市时明确标出，防止话术乱约到厂看货）
   - 允许写进话术的 2~4 条真实优势筹码？（白名单机制：未写明的不允许 AI 编造）
   - 本次先跑哪个平台（首发精调：小红书 / Facebook）、目标抓满条数（默认 10~15 条），以及数据目录/业务档案名？
3. Agent 自动反推出四组清单：`重点找哪类买家`、`见到直接踢掉谁（同行/二手/上游/C端）`、`高噪避坑词（不要裸搜的词）`、`真实筹码白名单`，写入白话 Markdown `my-profile.md`。

### 阶段 1：启动对齐与复利选词（每次必走，确认后再开浏览器）
1. 读取当前档案的 `my-profile.md` 与本次渠道专属攻略（按需加载 `references/channels/xiaohongshu.md` 或 `facebook.md`）。
2. 加载按渠道过滤的历史去重键与词库记忆（优先调用 `ledger.mjs keys --dir <ROOT_DATA_DIR> [--profile <slug>] --channel <ch>`，无 Node 环境时直接读取 `leads.csv` 链接列）。
3. 结合 `keys` 返回的 `keyword_history`（历史高效词、连续零产出/高噪词、上轮待测建议词）生成 **3~5 组买方视角反向搜索词**（强 C 端干扰品类必须绑定「开店/商用/工作室/批量/采购/避坑」等 B 端场景锚词，严禁裸搜大词）。
4. 向用户发送 **1 条精简对齐卡**（本次业务档案、平台、细分侧重、目标条数/时长上限、拟搜反向词预览；已说清项直接预填），用户确认或微调后再启动浏览器。

### 阶段 2：浏览器自适应探测与边逛边筛短跑（10~20 分钟）
1. **浏览器能力解耦优先级与评论读取前置探针**：
   - Priority 1：**Ego Lite (`ego-browser`)** — 复用单次任务 `TaskSpace`，保留用户登录态，支持完整正文与评论区滚动读取，遇登录墙或滑块调用 `task.handOff()` 移交人工；
   - Priority 2：**宿主内置浏览器 / Chrome DevTools MCP / Playwright MCP** — 在未装 Ego Lite 的电脑上平滑接管；
   - **评论读取能力前置校验**：社媒实战中评论截流常占真买家的 50% 以上；若探测到当前浏览器工具无法读取评论区文本（例如仅提供简化按钮快照、无法滚动评论弹窗），应在开跑前或首帖验证后**立刻坦诚提醒用户**（建议切 Ego Lite 或带 JS/DOM 能力的浏览器工具），避免盲跑空转；
   - Priority 3：**无浏览器降级** — 仅当执行公开网页渠道时通过联网搜索/抓页兜底；若任务为小红书/Facebook 且无可用浏览器，直接坦诚告知用户前置条件并停止。
2. **省 Token 观察策略 + 纯图求购帖兜底**：
   - 优先通过页面精简文本/可访问性树/轻量 DOM 提取列表卡片标题、真实链接（如小红书必须带 `xsec_token=`）、正文与前 20~30 条评论；
   - **纯封面图求购帖必截首图**：若列表标题包含明确求购/转让/开店信号，但进帖后正文 < 20 字或仅剩 `#话题` 标签，**必须截取/查看首图核对图内文字**，防止漏掉把需求写在封面图里的高意向买家。
3. **双轨捕获与 4 条硬门槛鉴真**：
   - 列表页跳过明显同行广告帖、二手商刷屏帖与 `seen_post_urls` 老帖缓存；优先启用平台「最新 / 半年内 / Recent」时间筛选；
   - 进帖同时核查**发帖人**与**评论区**：**按帖型分流评论预算**——买家自发求购帖评论区多为工厂抢单，浅扫前 10~15 条即可；高热避坑/清单/KOL 案例帖再深滚 1~2 屏做评论截流。遇到 `momo`、纯表情等高频公共昵称时务必提取买家主页 `author_url`；
   - 入池 4 条硬门槛：① 原文明确求购/痛点证据原句（短评论须拼上原帖标题上下文）；② 至少一个真实可直达链接（原帖 URL 或买家主页 URL）；③ **90 天（3 个月）时效门禁**——`buyer_post` 卡发帖时间，`competitor_comment` 卡该条评论自身发布时间；④ 非同行/C 端黑名单且不在历史去重集中。
4. **即时落盘 + 质检修复 + 已扫帖缓存 + 止损护栏**：
   - 每命中 1~3 条真买家，按 `references/outreach-rules.md` 生成差异化去硬广草稿并立即调用 `ledger.mjs append` 落盘；
   - 关注 `append` 返回的 `warnings`（敏感词、模板腔、私信高相似度、短证据缺上下文、公共昵称缺主页），如有明显问题当场微调；
   - 对已确认属于同行广告、纯 C 端或全员超期的帖子，顺手调用 `ledger.mjs mark-seen` 记入老帖缓存；
   - 满足任一条件即停止：**抓满目标条数** / **达到时长上限（默认 15~20 分钟）** / **连续 2 组词空跑或高频风控验证**。

### 阶段 3：收工复盘、原生出报与跟进闭环
- 调用 `ledger.mjs report --dir <ROOT_DATA_DIR> [--profile <slug>] --channel <ch> --run-id <id> [--summary-file <summary.json>]` 一步同步更新两份产物并持久化本轮 `runs` 复盘数据：
  1. **`leads.csv`**（UTF-8 BOM，Excel / WPS 双击不乱码）：累计去重总表，默认 `跟进状态 = 待联系`，每次写入前先回读保留用户手改的 `跟进状态` 与 `备注`；若检测到 Excel 正占用文件（`EBUSY/EPERM`），安全写入 `leads.json` 并导出 `leads.pending.csv` 提示关表后 `sync`，绝不丢数据；
  2. **`reports/YYYY-MM-DD-<channel>.md`**：本次新增线索精选清单（按 A → B 排序，带可点击链接、代码块草稿、小红书 `xsec_token` 失效回退提示，以及由 `runs` 元数据原生渲染的「本轮巡航复盘」区块）。
- 不自动在浏览器批量弹出新标签页，仅在聊天窗口输出极简战报与文件路径。
- **复盘优化闭环**：支持 `ledger.mjs invalid` 导出被标为 `无效` 的记录反向收紧画像，支持 `ledger.mjs stats` 查看全盘状态与高效词排行。

---

## 4. `scripts/ledger.mjs` 确定性引擎与 CLI 规格（v0.3）

零外部依赖（仅用 `node:fs`、`node:path`、`node:url`），兼容 Node.js 18+。

### 4.1 多维联合去重（防同名误杀）与 90 天防过期硬门禁
- **四道精确判重**（同渠道下命中任一条即判为重复）：
  1. `dedup_key` 相同；
  2. 双方均有合法 `author_url` 且归一化相同（跨帖识别同一买家）；
  3. **仅当至少一方缺少 `author_url` 时**：`post_url` 归一化相同 **且** `buyer_name` 归一化相同；
  4. **仅当至少一方缺少 `author_url` 时**：非占位/非公共通用名的精确 `buyer_name` 相同（按 Unicode 字形数 ≥ 2、排除纯表情/符号及 `momo`、`小红薯`、`已注销`、`Anonymous member`、`Facebook user` 等高频通用名；若旧记录缺少 `author_url` 而新候选携带有效 `author_url`，顺手回填 `author_url` 且保留原 `dedup_key` 以保护 CSV 手改状态映射）。
  - **关键保护**：若双方均携带了**不同的有效 `author_url`**，则明确属于两个不同账号，**绝不因同名（如两个 `momo`、两个 `😴` 或同名店主）触发误杀**！
- **URL 归一化规则**：
  - 小红书 `/explore/<id>`、`/search_result/<id>` 与 `/discovery/item/<id>` 统一规整为 `xiaohongshu.com/explore/<id>`，同时保留 `/user/profile/<id>` 主路径，剥离 `xsec_token`、`xsec_source`、`spm`、`utm_*` 仅用于去重键与老帖缓存；原始带 `xsec_token=` 链接完整保留在展示字段 `post_url` 中。
  - 保留 Facebook `/groups/<gid>/posts/<pid>`、`/permalink/<pid>`、`story_fbid`、`id`，剥离 `fbclid`、`__cft__*`、`__tn__`。
- **90 天（3 个月）代码级防过期拦截**：
  - 支持绝对日期与中英文相对时间解析；`append` 默认 `max_age_days = 90`（`--max-age-days 0` 关闭），超期直接代码层拒收并计入 `expired`。

### 4.2 非阻断代码级质检（Draft & Context Lint Warnings）
`append` 在不丢弃合法线索的前提下，对每条通过硬门槛的线索与整批结果返回 `warnings`：
1. `xhs_comment_banned_word`：中文 `buyer_post` 的 `public_reply_draft` 含吞评高危引流/硬广词（`加V/vx/微信/私我/滴我/源头厂家直供/全网最低价/欢迎询价/工厂直销` 等）；
2. `fb_spam_template`：英文草稿含垃圾开发信模板腔（`Dear Sir/Madam`、`leading manufacturer in China`、`high quality, competitive price`、`WhatsApp me for best rate` 等）；
3. `dm_too_similar`：同批次或与同渠道近期记录的 `dm_draft` 字符 3-gram Jaccard 相似度 `>= 0.55`，提醒差异化改写防平台相似私信风控；
4. `short_contextless_evidence`：`competitor_comment` 的 `evidence_quote` 过短（< 14 字）且缺少原帖主题上下文（如未用 `《...》` 或 `[...]` 标明原帖话题）；
5. `generic_name_missing_author_url`：买家昵称为公共/占位名（如 `momo`、`😴`）却未采集 `author_url`，提醒补录主页防 `xsec_token` 过期后失联。

### 4.3 Windows Excel/WPS 占锁安全与状态保留
- 每次 `append` / `report` / `sync` 前先回读 `leads.csv` 中用户手改的 `跟进状态` 与 `备注` 同步回 `leads.json`；
- `leads.json` 采用临时文件 + `renameSync` 原子写盘，避免中途损坏；
- 写 `leads.csv` 若遇到 `EBUSY` / `EPERM` / `EACCES`（常见于 Windows Excel 正在打开表格），降级写入 `leads.pending.csv` 并返回 `csv_locked: true` 与提示，用户关闭 Excel 后跑 `ledger.mjs sync` 即可无损回刷。

### 4.4 `runs` 巡航日志与词库复利（`schema_version: 3`）
- `leads.json` 新增 `runs` 数组，记录每次巡航的 `run_id`、渠道、浏览器模式、搜索词表现、漏斗统计、生态观察与下轮建议词；
- `keys --channel <ch>` 默认按渠道过滤，限制 `seen_post_urls` 返回条数（默认最近 200 条，防上下文膨胀），并返回 `keyword_history`（高效词、零产出词、待测建议词）。

### 4.5 CLI 子命令一览
所有数据子命令均支持 `--dir <rootDir> [--profile <slug>]`：
- `profiles --dir <rootDir>`：列出默认目录与 `profiles/` 下全部业务档案及其统计；
- `schema`：输出 `append`、`mark-seen` 与 `summary.json` 的标准 JSON 字段模板，供 Agent 零翻源码直接构造入参；
- `init`：初始化目标档案目录与空台账（新建档案时显式调用）；
- `keys [--channel <ch>] [--seen-limit 200]`：纯只读输出按渠道过滤的去重键、买家名、已抓 URL、老帖缓存与 `keyword_history`（不会副作用新建空目录）；
- `append (--file <batch.json> | --stdin) [--max-age-days 90] [--channel <ch>] [--run-id <id>]`：硬门槛校验 + 90 天拦截 + 四道防误杀去重 + 质检 `warnings` + 安全写盘；
- `mark-seen --channel <ch> (--url <url> [--reason <text>] | --file <urls.json> | --stdin)`：写入已排查跳过老帖缓存；
- `record-run (--file <summary.json> | --stdin)`：独立记录本轮巡航复盘与词库表现；
- `report --channel <ch> [--run-id <id>] [--date YYYY-MM-DD] [--summary-file <summary.json>]`：生成带原生复盘区的 Markdown 清单（同日重名自动递增编号不覆盖）；
- `sync`：将 `leads.json` 与 `leads.csv` 重新双向对齐同步（解决 Excel 占锁后的 pending 合并）；
- `stats [--channel <ch>]`：输出台账总览（渠道/等级/状态分布、巡航轮次、高效词排行）；
- `invalid`：导出标为 `无效` 的线索供复盘优化 `my-profile.md`。

---

## 5. 场景智能与反同质化去硬广话术规范

详见 `skills/lead-hunter/references/outreach-rules.md`，核心硬约束：
1. **场景分流**：
   - `buyer_post`（买家自发求助/避坑/筹备帖）：同时输出「公开评论区软回复（1~2 句，零违禁硬广词）」+「1 对 1 私信草稿」；
   - `competitor_comment`（在同行帖、KOL 推广帖或他人求助帖评论区抓到的买家）：**仅输出「1 对 1 私信草稿」**，评论软回复列固定留空并标注 `非本人主帖评论区勿留评`。
2. **筹码白名单 + 地理约束校验**：只能引用 `my-profile.md` 明确写出的优势；强地理依赖筹码（如“到厂现场看货试机”）在画像未写明城市或买家明显跨省异地时，不生硬硬推，优先切入线上配置思路或实拍参考。
3. **同批次反同质化防风控**：同批次多条私信禁止套用同一句式模板，至少错开 3 种切入结构，每条仅挑 1~2 个最贴合对方痛点的白名单筹码，规避平台相似私信限流。
4. **跨语种适配**：小红书走自然克制的业内熟人口吻（严禁吞评高危词）；Facebook 走简短地道的英文 B2B 口语（2~4 句，严禁垃圾开发信模板腔）。
