# Lead Hunter Skill — 产品与架构设计规格（v0.2）

> **设计原则**：Doc-First、Agent-Native、零重型依赖、工具解耦、公私物理隔离、合规只读。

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

## 2. 数据与隐私隔离架构

Skill 代码本体与用户私有数据**严格物理分离**：

| 层次 | 目录位置 | 内容 | 是否进入公开仓库 |
|---|---|---|---|
| **Skill 程序本体** | `skills/lead-hunter/`（或宿主 `~/.workbuddy/skills/lead-hunter/`） | `SKILL.md`、`references/`、`templates/`、`scripts/ledger.mjs` | ✅ 100% 通用脱敏，可公开分发 |
| **用户私有数据目录** | 固定全局优先目录（按 `用户显式指定 > ~/lead-hunter-data/ > 桌面/找客户台账/ > <cwd>/lead-hunter-data/` 解析，防止跨工作区散落多份台账） | `my-profile.md`（真实业务与筹码）、`leads.json`（含 `seen_posts` 缓存）、`leads.csv`、`reports/*.md` | ❌ 严禁提交，升级 Skill 不丢失 |

- **隐私门禁**：`scripts/check-privacy.mjs` 扫描公开区是否存在常见密钥/Token、硬编码个人绝对路径、`my-profile.md` 误放、以及可选本地屏蔽词表（`.local-docs/privacy-blocklist.txt`）中的私密实体。

---

## 3. 端到端执行工作流（4 阶段状态机）

### 阶段 0：首次建档（仅当数据目录无 `my-profile.md` 时触发）
1. 一屏提出 **4 个白话短问**（用户第一句话已提供的字段自动预填）：
   - 具体卖什么产品？（若填“包装/建材/器械”等过宽大类，追问一次细分品类）
   - 所在地、接单范围（同城/全国/出口）与体量/起订量门槛？
   - 允许写进话术的 2~4 条真实优势筹码？（白名单机制：未写明的不允许 AI 编造）
   - 本次先跑哪个平台（首发精调：小红书 / Facebook）、目标抓满条数（默认 10~15 条），以及台账保存目录？
2. Agent 自动反推出三组清单：`重点找哪类买家`、`见到直接踢掉谁（同行/无关）`、`真实筹码白名单`，写入白话 Markdown `my-profile.md`。

### 阶段 1：启动对齐与前置准备（每次必走，确认后再开浏览器）
1. 读取 `my-profile.md` 与本次渠道专属攻略（按需加载 `references/channels/xiaohongshu.md` 或 `facebook.md`）。
2. 加载已有去重键集合（优先调用 `ledger.mjs keys`，无 Node 环境时直接读取 `leads.csv` 链接列）。
3. 生成 **3~5 组买方视角反向搜索词**（严禁直接搜“包装/印刷”等 99% 同行广告大词）。
4. 向用户发送 **1 条精简对齐卡**（本次渠道、细分侧重、目标条数/时长上限、拟搜反向词预览；已说清项直接预填），用户确认或微调后再启动浏览器。

### 阶段 2：浏览器自适应探测与边逛边筛短跑（10~20 分钟）
1. **浏览器能力解耦优先级**：
   - Priority 1：**Ego Lite (`ego-browser`)** — 复用单次任务 `TaskSpace`，保留用户登录态，遇登录墙或滑块调用 `task.handOff()` 移交人工；
   - Priority 2：**宿主内置浏览器 / Chrome DevTools MCP / Playwright MCP** — 在 WorkBuddy、Claude Cowork 等未装 Ego Lite 的电脑上平滑接管；
   - Priority 3：**无浏览器降级** — 仅当执行公开网页渠道时通过联网搜索/抓页兜底；若任务为小红书/Facebook 且无可用浏览器，直接坦诚告知用户前置条件并停止。
2. **省 Token 观察策略**：
   - 优先通过页面精简文本/可访问性树/轻量 DOM 评估获取列表卡片标题、真实链接（如小红书必须带 `xsec_token=`）、正文与前 20~30 条评论；
   - 仅在结构异常、怀疑存在弹窗遮挡或需要辨别图片关键信息时才截图。
3. **双轨捕获与 4 条硬门槛鉴真**：
   - 列表页跳过明显同行广告帖与已在 `seen_posts` 缓存中标记过的老帖；小红书/Facebook 优先启用平台「最新 / 半年内 / Recent」时间筛选；
   - 进帖同时核查**发帖人**（买家求助/筹备）与**评论区**（高意向提问买家，屏蔽评论区同行抢单）；
   - 入池 4 条硬门槛：① 原文明确求购/痛点证据原句；② 至少一个真实可直达链接（原帖 URL 或买家主页 URL）；③ **90 天（3 个月）时效门禁**——`buyer_post` 卡**发帖时间**，`competitor_comment` 卡**该条评论本身的发布时间**（允许从 1 年前的老爆款避坑帖里捞出最近 90 天内的新求购评论，但超期旧帖发帖人与超期旧评论一律拒收）；④ 不命中同行黑名单且不在多维历史去重集中。
4. **即时落盘 + 已扫帖缓存 + 止损护栏**：
   - 每命中 1~3 条真买家，立即按场景生成去硬广草稿并调用 `ledger.mjs append`（默认 `--max-age-days 90`）落盘；
   - 对已确认属于同行广告、纯 C 端或全员超期的帖子，调用 `ledger.mjs mark-seen` 记入 `seen_posts` 缓存，下次搜到直接跳过不二次点开；
   - 满足任一条件即停止：**抓满目标条数** / **达到时长上限（默认 15~20 分钟）** / **连续 2 组词空跑或高频风控验证**。

### 阶段 3：收工交付与文档化跟进闭环
- 调用 `ledger.mjs report`（或纯文本降级）同步更新两份产物：
  1. **`leads.csv`**（UTF-8 BOM，Excel / WPS 双击不乱码）：累计去重总表，默认 `跟进状态 = 待联系`，用户人工修改状态（如 `已私信`、`已回复`、`无效`）在后续增量追加时**必须完整保留，绝不覆盖用户手改的状态与备注**。
  2. **`reports/YYYY-MM-DD-<channel>.md`**：本次新增线索精选清单（按 A → B 意向排序，带可点击原帖/主页链接与代码块草稿）。
- 不自动在浏览器批量弹出新标签页，仅在聊天窗口输出极简战报与文件路径。
- **可选复盘优化**：支持根据 `leads.csv` 中用户标记为 `无效` 的记录，反向补充 `my-profile.md` 的剔除规则。

---

## 4. `scripts/ledger.mjs` 确定性去重与 CLI 规格

零外部依赖（仅用 `node:fs`、`node:path`、`node:url`），兼容 Node.js 18+。

### 4.1 多维联合去重与 90 天防过期硬门禁
- **三道联合判重**（同渠道下命中任一条即判为重复，杜绝“第一次缺主页、第二次补上主页”漏网）：
  1. `author_url` 归一化相同（跨帖识别同一买家）；
  2. `post_url` 归一化相同 **且** `buyer_name` 归一化相同；
  3. 非占位符的精确 `buyer_name` 相同（当 `buyer_name` 非 `未具名买家` 且长度 ≥ 2 时同平台精确匹配；若旧记录缺少 `author_url` 而新候选携带有效 `author_url`，顺手回填补全旧记录主页链接且不新建重复行）。
- **URL 归一化规则**：
  - 保留小红书 `/explore/<id>` 与 `/user/profile/<id>` 主路径，剥离易过期查询参数（如 `xsec_token`、`xsec_source`、`spm`、`utm_*`）**仅用于去重键与已扫帖缓存计算**；**原始可访问带 `xsec_token=` 链接完整保留在展示字段 `post_url` 中**，确保用户点击原帖不会跳 `/404/sec_`！
  - 保留 Facebook 群组帖 `/groups/<gid>/posts/<pid>`、`/permalink/<pid>`、`story_fbid`、`id` 查询参数用于去重，剥离 `fbclid`、`__cft__*`、`__tn__` 等追踪参数。
- **90 天（3 个月）代码级防过期拦截**：
  - 线索新增 `signal_date`（CSV 列：`线索发布时间`），支持绝对日期（`2026-11-20`、`2025/08/01`、`10月12日`）及中英文相对时间（`刚刚`、`3天前`、`2周前`、`2个月前`、`1年前`、`5d`、`3w`、`4mo`、`1y`、`2 months ago`）；
  - `append` 默认启用 `max_age_days = 90`（可通过 `--max-age-days <N>` 覆盖，传 `0` 关闭）；凡解析后距发现日超过阈值者直接在代码层拒收并记入 `expired` 统计。
- **已扫帖缓存（`seen_posts`）**：
  - 存放于 `leads.json` 的 `seen_posts` 数组，记录已检查并排除的同行帖、C 端帖或过期旧帖归一化 URL；`keys` 命令统一输出 `seen_post_urls`，让 Agent 下次巡航在搜索结果页直接跳过老帖。

### 4.2 数据保留规则（保护用户手工编辑）
- `leads.csv` 是用户最常手改 `跟进状态` 与 `备注` 的文件；
- 每次运行 `ledger.mjs append` 或 `report` 前，脚本先回读现有 `leads.csv` 中的 `跟进状态` 和 `备注` 同步回 `leads.json`，确保**绝不回滚用户在 Excel/WPS 里的跟进修改**。

### 4.3 CLI 子命令
- `node ledger.mjs init --dir <dataDir>`：初始化目录与空台账；
- `node ledger.mjs keys --dir <dataDir>`：输出已有去重键、买家昵称、已抓 URL 与 `seen_post_urls`（JSON）；
- `node ledger.mjs append --dir <dataDir> (--file <batch.json> | --stdin) [--max-age-days 90]`：校验必填字段、执行 90 天防过期拦截、三道多维去重与主页回填、回读保留 CSV 状态、重写 UTF-8 BOM `leads.csv` 并返回新增/重复/过期/拒收统计；
- `node ledger.mjs mark-seen --dir <dataDir> --channel <ch> (--url <url> [--reason <text>] | --file <urls.json>)`：将已跳过/已排查的同行帖或过期老帖记入 `seen_posts` 缓存；
- `node ledger.mjs report --dir <dataDir> --channel <xiaohongshu|facebook|...> [--run-id <id>] [--date YYYY-MM-DD]`：生成当次 `reports/YYYY-MM-DD-<channel>.md`（若有重名自动附加序号避免覆盖）；
- `node ledger.mjs invalid --dir <dataDir>`：导出用户在 `leads.csv` 中标为 `无效` 的记录，供 Agent 复盘优化 `my-profile.md`。

---

## 5. 场景智能去硬广话术规范

详见 `skills/lead-hunter/references/outreach-rules.md`，核心硬约束：
1. **场景分流**：
   - `buyer_post`（买家自发求助/避坑/筹备帖）：同时输出「公开评论区软回复（1~2 句，零违禁硬广词）」+「1 对 1 私信草稿」；
   - `competitor_comment`（在同行帖/避坑帖评论区抓到的买家）：**仅输出「1 对 1 私信草稿」**，评论软回复列明确留空并标注“同行帖下勿留评”。
2. **筹码白名单**：只能引用 `my-profile.md` 明确写出的优势，严禁编造认证、工厂规模、交期或死价格。
3. **跨语种适配**：小红书走自然克制的业内熟人口吻（禁“加V/报价/源头厂家直供”等吞评高危词）；Facebook 走简短地道的英文 B2B 口语（2~4 句，禁“Dear Sir/Madam, we are a leading manufacturer in China...”模板腔）。
