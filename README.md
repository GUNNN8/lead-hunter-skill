# Lead Hunter Skill — 通用 Agent 自动寻客技能包

> **Agent-Native · 零服务器 · 跨宿主通用 · 先对齐再巡航 · 边逛边筛落盘**  
> 一套遵循开放 `SKILL.md` 规范的轻量级 B2B 自动寻客技能包：兼容 **WorkBuddy（腾讯桌面办公）**、**Antigravity**、**DeepSeek Harness (`dsh`)**、**Claude Code / Cowork**、**Cursor**、**Codex** 等主流桌面与命令行 Agent。

---

## 为什么做成 Skill 而不是重型独立软件？

1. **零前后端部署、零爬虫维护**：把浏览器操控与页面语义理解交给通用 Agent + 真实浏览器（优先 **Ego Lite**，兼容宿主内置浏览器 / Chrome DevTools MCP / Playwright MCP），平台改版也能现场自适应，彻底告别脆弱的硬编码 DOM 选择器。
2. **公私物理隔离、换行业即插即用**：Skill 本体 100% 通用脱敏；个人或工厂的真实业务画像（`my-profile.md`）与线索台账（`leads.csv` + `reports/`）存放在独立的本地用户数据目录，记事本即可随时编辑，升级 Skill 绝不覆盖数据。
3. **只读不写、人工最后 1 秒回车**：严禁自动刷评论、严禁批量群发私信、严禁破解滑块/绕过登录墙；遇门禁自动移交人工在可见浏览器确认，最大程度规避社媒封号与幽灵吞评（Shadowban）。

---

## 核心工作流

1. **首次建档（仅第 1 次）**：一屏 4 个白话短问，自动生成人类可读的 `my-profile.md`（产品细分、接单范围与体量门槛、重点找谁、直接踢掉谁、允许写进话术的真实筹码白名单）。
2. **启动先对齐，确认再干活**：每次触发先用 1 条精简确认卡对齐本次渠道、细分聚焦、目标条数/时长以及拟用的 3~5 组「买方视角反向搜索词」（用户第一句话已说清的项自动预填，绝不啰嗦），确认后再开浏览器。
3. **边逛边筛 + 防过期 + 即时落盘**：
   - 首发深度精调 **小红书（国内）** 与 **Facebook（海外）** 两大战场，同时保留通用多渠道扩展框架；
   - **默认 90 天（3 个月内）双层防过期**：发帖求购卡发帖时间、评论截流卡该条评论自身时间（支持从老爆款避坑帖里捞出最近 90 天内的新评论买家，同时代码层硬拒收超期旧线索）；
   - **多维联合去重 + 已扫老帖缓存**：按主页 URL / 原帖+昵称 / 精确买家昵称三道拦截重复，并记住已排查跳过的同行广告帖/老帖，下次搜到直接秒跳过；
   - 优先提取精简文本与直达链接（少截图省 Token），每命中 1~3 条真买家立即按场景生成去硬广草稿（自发帖出「无违禁词评论软回复 + 1 对 1 私信」，同行帖评论区截流仅出「1 对 1 私信」防被删评；FB 输出地道简短英文）并实时追加写盘，中途喊停不丢线索。
4. **文档化清爽交付**：自动更新累计去重总表 **`leads.csv`**（带 UTF-8 BOM，Windows Excel / WPS 直接双击不乱码，含跟进状态列）与当次 **`reports/YYYY-MM-DD-<channel>.md`** 清单。

---

## 快速安装

### 方式一：本机一键同步安装（推荐，需 Node.js >= 18）

```powershell
# 自动检测并安装到本机已存在的 WorkBuddy / Antigravity / ~/.agents/skills 目录
node scripts/install-local.mjs

# 或仅安装到指定目标（支持 workbuddy / antigravity / agents / all）
node scripts/install-local.mjs --targets workbuddy,antigravity
```

### 方式二：小白零环境手动拷贝（适用于纯办公 Windows 电脑）

直接将本仓库内的 `skills/lead-hunter` 整个文件夹复制到你所使用 Agent 的技能目录即可（**无需安装 Node.js 也能运行**，无脚本环境时 Agent 会自动降级为直接读写 CSV 与 Markdown）：

| Agent 宿主 | 用户级全局技能目录 |
|---|---|
| **WorkBuddy（腾讯）** | `~/.workbuddy/skills/lead-hunter/`（Windows：`C:\Users\<用户名>\.workbuddy\skills\lead-hunter\`） |
| **Antigravity** | `~/.gemini/config/skills/lead-hunter/` |
| **通用 Agents 标准目录** | `~/.agents/skills/lead-hunter/` |
| **Claude Code / Cowork** | `~/.claude/skills/lead-hunter/` |

---

## 快速使用示例

安装后，直接在 WorkBuddy / Antigravity / dsh 对话框里用自然语言启动：

- *“启动 lead-hunter，帮我去小红书找 15 个找美妆彩盒包材的买家”*
- *“用 lead-hunter 去 Facebook 找 10 个需要定制礼盒包装的海外护肤品牌”*
- *“帮我按 leads.csv 里标成无效的记录，复盘优化一下 my-profile.md 的同行剔除规则”*

> **提示**：封闭社媒（小红书 / Facebook）建议提前在浏览器中登录专门的工作小号；若未登录或触发滑块验证，Agent 会暂停提醒你在可见窗口手动完成后继续。

---

## 仓库结构

```text
lead-hunter-skill/
├── README.md                              # 项目说明与多宿主安装指南
├── docs/
│   └── design.md                          # 产品定位、工作流、浏览器解耦与去重规格
├── skills/
│   └── lead-hunter/                       # 可直接整包分发的标准 SKILL.md 技能文件夹
│       ├── SKILL.md                       # 核心 SOP（建档 → 对齐 → 巡航 → 鉴真 → 落盘出报）
│       ├── references/
│       │   ├── browser-sop.md             # Ego Lite 优先 + 宿主浏览器降级 + 省 Token 提取 + 合规红线
│       │   ├── outreach-rules.md          # 场景智能双轨去硬广话术规范（中文小红书 + 英文 Facebook）
│       │   └── channels/
│       │       ├── xiaohongshu.md         # 小红书实战攻略（反向词、xsec_token、双抓、IP 判内外贸）
│       │       └── facebook.md            # Facebook 实战攻略（群组/帖文/专页、英文买方词、过滤同行）
│       ├── templates/
│       │   └── profile-packaging.md       # 脱敏包装彩盒/礼盒示例画像模板
│       └── scripts/
│           └── ledger.mjs                 # 零依赖纯 Node 去重台账与 CSV/Markdown 导出 CLI
├── scripts/
│   ├── install-local.mjs                  # 本机多宿主一键安装脚本
│   └── check-privacy.mjs                  # 开源公私隔离门禁扫描脚本
└── tests/
    └── ledger.test.mjs                    # 去重、URL 归一化、CSV BOM、日报生成与 Skill 结构测试
```

---

## 本地验证（零第三方依赖）

```powershell
node --test tests/*.test.mjs
node scripts/check-privacy.mjs
```
