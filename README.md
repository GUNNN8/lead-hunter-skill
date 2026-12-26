# Lead Hunter Skill — 通用全渠道 Agent 自动寻客技能包

> **Agent-Native · 零服务器 · 跨宿主通用 · 全渠道可插拔 · 多业务隔离 · 越跑越准**  
> 一套遵循开放 `SKILL.md` 规范的轻量级 B2B 自动寻客技能包：兼容 **DeepSeek Harness (`dsh`)**、**WorkBuddy（腾讯桌面办公）**、**豆包工作（DoubaoWork）**、**Antigravity**、**Claude Code / Cowork**、**Cursor**、**Codex** 等主流桌面与命令行 Agent。

---

## 为什么做成 Skill 而不是重型独立软件？

1. **零前后端部署、零爬虫维护**：按渠道自动匹配最低成本、最低风控的获取方式（免登录公开 JSON/政务网 → 外围 SERP Dorks + 官网富化 → **Ego Lite** 真实浏览器深挖社媒与商业地图），告别脆弱的硬编码爬虫。
2. **公私物理隔离 + 多业务档案 + 自定义渠道扩展**：Skill 本体 100% 通用脱敏；个人业务画像（`my-profile.md`）、去重台账（`leads.csv` + `leads.json`）及私有自定义渠道卡（`custom-channels/*.md`）存于独立本地目录，多产品线用 `--profile <slug>` 彻底隔离不混表。
3. **只读不写、人工最后 1 秒回车**：严禁自动刷评论、严禁批量群发私信/冷邮件、严禁破解滑块/绕过登录墙；遇门禁自动移交人工在可见浏览器确认，最大程度规避封号与幽灵吞评（Shadowban）。

---

## 全渠道信息源获取矩阵（v0.4 · 4 大模式 · 10 大内置渠道 + 自定义扩展）

| 获取模式 | 覆盖渠道 | 核心信息源获取方式 | 封号/验证风险 | 默认场景 |
|---|---|---|---|---|
| **Mode 1：免登录公开源** | **Reddit** (`reddit`) | 原生免登录 `.json` / `.rss` / `site:reddit.com`（限流切 `old.reddit.com`） | 极低 | 自发求购 / 评论截流 |
| **Mode 1：免登录公开源** | **国内招中标** (`tender`) | 中国政府采购网 `search.ccgp.gov.cn`、公共资源交易平台与搜索聚合中标/采购公告 | 零 | 招中标公告（电联/商务对接） |
| **Mode 2：外围 SERP + 富化** | **海外独立站 / 官网** (`shopify` / `website`) | Google/Bing Dorks 发现垂直品牌 + 抓取首页与 `/contact` 公开商务邮箱 | 零 | 官网/名录建联（英文 Cold Email） |
| **Mode 2：外围 SERP + 极低频核验** | **LinkedIn** (`linkedin`) | `site:linkedin.com/posts` 或 `/in` 外围初筛 + Ego Lite 慢速核验（≤15 页/轮） | 高（严禁站内狂翻） | 自发求购 / 官网名录建联 |
| **Mode 3：社媒深挖** | **小红书** (`xiaohongshu`) | Ego Lite + B 端场景锚词 + 卡片直取 + 纯封面图兜底 + 按帖型分流评论 | 中 | 自发求购 / 评论截流 |
| **Mode 3：社媒深挖** | **Facebook** (`facebook`) | Ego Lite 搜 Groups / Recent Posts，过滤海外同行刷屏与匿名成员处理 | 中 | 自发求购 / 评论截流 |
| **Mode 3：社媒深挖** | **抖音** (`douyin`) | Ego Lite 搜近期高热避坑/测评视频，主抓评论区近期询价买家与 `sec_uid` 主页 | 中高（≤8 视频/轮） | 评论截流 / 自发求购 |
| **Mode 3：外围直达 + 浏览器** | **知乎** (`zhihu`) | `site:zhihu.com/question` 外围直达 + 按时间排序看近期回答与高赞评论追问 | 低 | 自发求购 / 评论截流 |
| **Mode 3：外围初筛 + 主页 Bio** | **Instagram / TikTok** | 外围初筛成长期垂直品牌 + 核验主页 Bio 官网/Linktree/邮箱与 90 天活跃度 | 中 | 官网/名录建联 / 评论截流 |
| **Mode 4：本地商业地图** | **Google Maps** (`google_maps`) | Ego Lite 按城市商圈搜独立实体门店，提官网、电话、地址与最新评价活跃度 | 低 | 官网/名录建联 |
| **Custom：自定义渠道** | 任意 `<slug>` | 丢一个网址，Agent 自动只读踩点 1~2 页生成 `<DATA_DIR>/custom-channels/<slug>.md`（Frontmatter 自动驱动中文名、专属去重参数与默认场景） | 视目标站而定 | 零手写、零改代码即插即用 |

---

## 核心工作流（v0.5 · 寻客执行 + 自我迭代双技能闭环）

1. **首次建档与多业务隔离**：一屏 4 个白话短问，参考脱敏行业模板（消费品包装 / 商用设备）生成 `my-profile.md`，含重点买家、排除黑名单、**高噪避坑词**与真实筹码白名单；换行业用 `--profile <slug>` 建独立档案不混表。
2. **启动先对齐 + 渐进披露加载 + 本地经验优先**：每次仅按需加载本次目标渠道的 1 份攻略与 `<DATA_DIR>/learnings.md`（如有），按渠道读取 `keys` 与 `runs` 词库记忆，发 1 条精简「开工对齐卡」并等待确认后再动手（哪怕首句信息已齐也绝不抢跑）。
3. **边逛边筛 + 防过期 + 精准防重 + 7 类质检落盘**：
   - 默认 90 天双层时效拦截、全渠道 URL 归一化（自动合并小红书 `/search_result` 与 `/explore`、Reddit `old.`/`.json`、Google Maps 坐标段等）、防 `momo`/纯表情/同名不同账号误杀；
   - 每确认 1~2 条即刻落盘 `append`，自动执行 **7 类代码级质检 Warnings**（中文吞评词、Reddit 自推禁词、FB/冷邮件垃圾模板腔、英文超 140 词提醒、同批私信相似度 ≥55%、无上下文短证据、通用名缺主页）；
   - Windows Excel/WPS 占锁自动降级 `leads.pending.csv`，关表后 `sync` 一键回刷。
4. **文档化原生复盘交付**：自动更新累计总表 **`leads.csv`**（UTF-8 BOM，完整保留用户手改的 `跟进状态` 与 `备注`）与带原生「本轮巡航复盘」区块的 **`reports/YYYY-MM-DD-<channel>.md`**（按 4 场景自动切换评论软回复 / 1 对 1 私信 / 英文冷邮件 / 招中标电联模板）。
5. **联动复盘自我迭代（`workflow-retro`）**：
   - **双轨防遗忘触发**：跨会话硬计数（`ledger.mjs` 累计未复盘巡航 ≥ 5 轮或新标 `无效` 线索 ≥ 5 条自动返回 `retro_suggested: true`）+ 会话内软触发（单会话处理 > 20 条线索、连续 2 次同类报错/反爬或发现明显更快路径）；
   - **先提案、确认再落盘**：`workflow-retro` 仅从「提速捷径 / 踩坑与规避 / 规则修正」三个维度提炼 1~2 句话增量规则，冲突直接替换旧条（硬控 `learnings.md` ≤ 30 条防膨胀），用户确认后写入 `<DATA_DIR>/learnings.md`（按需联动更新画像/自定义渠道卡）、调用 `ledger.mjs mark-retro` 归零计数，并输出极简「下一轮会话交接备忘」。

---

## 快速安装

### 方式一：本机一键同步安装（推荐，需 Node.js >= 18）

```powershell
# 自动检测并一键安装仓库内全部技能（lead-hunter + workflow-retro）至已存在的 DSH / WorkBuddy / Antigravity / ~/.agents/skills / Claude 目录
node scripts/install-local.mjs

# 或仅安装到指定目标/指定技能（支持 --targets dsh,workbuddy,antigravity,agents,claude,all 与 --skills lead-hunter,workflow-retro）
node scripts/install-local.mjs --targets dsh,workbuddy,antigravity
```

### 方式二：小白零环境手动拷贝（适用于纯办公 Windows 电脑）

直接将本仓库内的 `skills/lead-hunter` 与 `skills/workflow-retro` 两个技能文件夹复制到你所使用 Agent 的技能目录即可（**无需安装 Node.js 也能运行**，无脚本环境时 Agent 会自动降级为直接读写 CSV 与 Markdown）：

| Agent 宿主 | 用户级全局技能目录 |
|---|---|
| **DeepSeek Harness (`dsh`)** | `~/.dsh/skills/{lead-hunter,workflow-retro}/` |
| **WorkBuddy（腾讯）** | `~/.workbuddy/skills/{lead-hunter,workflow-retro}/`（Windows：`C:\Users\<用户名>\.workbuddy\skills\`） |
| **豆包工作（DoubaoWork）** | 客户端「技能 · 连接器 · 伙伴」→「我的技能」→「上传技能」，依次拖入 `skills/lead-hunter` 与 `skills/workflow-retro` 文件夹 |
| **Antigravity** | `~/.gemini/config/skills/{lead-hunter,workflow-retro}/` |
| **通用 Agents 标准目录** | `~/.agents/skills/{lead-hunter,workflow-retro}/` |
| **Claude Code / Cowork** | `~/.claude/skills/{lead-hunter,workflow-retro}/` |

---

## 快速使用示例

安装后，直接在 DSH / WorkBuddy / Antigravity 对话框里用自然语言启动：

- *“启动 lead-hunter，帮我去小红书找 10 个找美妆彩盒小批量打样的买家”*
- *“用 lead-hunter 去 Reddit 找 10 个正在找低起订量定制包装厂的海外创业者”*
- *“用 lead-hunter 查一下最近 60 天国内公开招中标公告里，中标烘焙/厨房设备项目的总包商”*
- *“用 lead-hunter 去 Shopify 独立站找 10 个澳洲有机护肤品牌，拿公开商务邮箱并写定制冷邮件”*
- *“用 lead-hunter 去 Google Maps 找吉隆坡 15 家活跃的独立精品咖啡馆，准备定制纸杯开发信”*
- *“用 lead-hunter 帮我把 `https://news.ycombinator.com/` 加成一个自定义渠道，找近期发布新品需要定制包装/设计外包的海外独立创始人”*
- *“调用 workflow-retro 复盘一下刚才这几轮寻客的提速捷径和踩坑，整理完给我一份下一轮会话交接备忘”*

---

## 仓库结构

```text
lead-hunter-skill/
├── README.md                                  # 项目说明、全渠道矩阵与多宿主安装指南
├── docs/
│   └── design.md                              # v0.5 全渠道协议、自定义扩展、质检、去重与复盘进化规格
├── skills/
│   ├── lead-hunter/                           # 寻客执行技能包（标准 SKILL.md 目录）
│   │   ├── SKILL.md                           # 核心 SOP（建档 → 渠道路由对齐 → 4模式采集 → 原生复盘 + 复盘触发提醒）
│   │   ├── references/
│   │   │   ├── browser-sop.md                 # 4 大获取模式路由 + Ego Lite 优先 + 纯图帖兜底 + 合规红线
│   │   │   ├── outreach-rules.md              # 4 场景分流、反同质化、Cold Email / 电联 / 社媒话术规范
│   │   │   └── channels/
│   │   │       ├── xiaohongshu.md             # 小红书攻略（B端锚词、卡片直取、纯图帖、按帖型分流评论）
│   │   │       ├── facebook.md                # Facebook 攻略（Groups/Recent Posts、匿名成员、过滤同行）
│   │   │       ├── reddit.md                  # Reddit 攻略（免登录 .json/.rss、old.reddit、零自推评论红线）
│   │   │       ├── shopify-web.md             # 海外独立站/官网攻略（Dorks + /contact 邮箱富化 + Cold Email）
│   │   │       ├── tender.md                  # 国内招中标攻略（ccgp 政采网/公共资源网 + 中标总包分包线索）
│   │   │       ├── douyin.md                  # 抖音攻略（高热避坑/测评视频评论截流 + sec_uid + 强控速）
│   │   │       ├── linkedin.md                # LinkedIn 攻略（外围 SERP 防封初筛 + 站内 ≤15 页低频核验）
│   │   │       ├── google-maps.md             # Google Maps 攻略（海外独立门店官网/电话/评价活跃度）
│   │   │       ├── zhihu.md                   # 知乎攻略（外围直达问答 + 时间排序高赞回答评论追问）
│   │   │       ├── instagram-tiktok.md        # IG & TikTok 攻略（外围初筛成长期品牌 + Bio 邮箱/活跃度）
│   │   │       └── _custom-template.md        # 面向后续用户自定义私有垂直渠道的扩展卡模板
│   │   ├── templates/
│   │   │   ├── profile-packaging.md           # 脱敏消费品包装彩盒/礼盒画像模板
│   │   │   └── profile-equipment.md           # 脱敏商用机械/食品加工设备画像模板
│   │   └── scripts/
│   │       └── ledger.mjs                     # 零依赖 Node 全渠道去重/7类质检/多档案/EBUSY保护/复盘计数 CLI
│   └── workflow-retro/                        # 独立复盘与自我迭代技能包（与 lead-hunter 联动）
│       ├── SKILL.md                           # 3 维度提炼、冲突直替、≤30条上限、先提案后落盘 + 交接备忘 SOP
│       └── templates/
│           └── learnings-template.md          # 用户本地 learnings.md 标准起始模板
├── scripts/
│   ├── install-local.mjs                      # 本机多宿主多技能一键安装脚本（自动同步 skills/*）
│   └── check-privacy.mjs                      # 开源公私隔离门禁扫描脚本（禁止 my-profile.md / learnings.md 等泄露）
└── tests/
    └── ledger.test.mjs                        # 全渠道归一化、4场景分流、防误杀、锁表、质检与复盘测试
```

---

## 本地验证（零第三方依赖）

```powershell
node --test tests/*.test.mjs
node scripts/check-privacy.mjs
```
