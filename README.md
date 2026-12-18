# Lead Hunter Skill — 通用 Agent 自动寻客技能包

> **Agent-Native · 零服务器 · 跨宿主通用 · 多业务隔离 · 越跑越准**  
> 一套遵循开放 `SKILL.md` 规范的轻量级 B2B 自动寻客技能包：兼容 **WorkBuddy（腾讯桌面办公）**、**Antigravity**、**DeepSeek Harness (`dsh`)**、**Claude Code / Cowork**、**Cursor**、**Codex** 等主流桌面与命令行 Agent。

---

## 为什么做成 Skill 而不是重型独立软件？

1. **零前后端部署、零爬虫维护**：把浏览器操控与页面语义理解交给通用 Agent + 真实浏览器（优先 **Ego Lite**，兼容宿主内置浏览器 / Chrome DevTools MCP / Playwright MCP），平台改版也能现场自适应，彻底告别脆弱的硬编码 DOM 选择器。
2. **公私物理隔离 + 多业务档案不混表**：Skill 本体 100% 通用脱敏；个人或工厂的真实业务画像（`my-profile.md`）与台账存放在独立本地目录（单业务放 `~/lead-hunter-data/`，多产品线用 `--profile <slug>` 隔离在 `profiles/<slug>/`），升级 Skill 绝不覆盖数据。
3. **只读不写、人工最后 1 秒回车**：严禁自动刷评论、严禁批量群发私信、严禁破解滑块/绕过登录墙；遇门禁自动移交人工在可见浏览器确认，最大程度规避社媒封号与幽灵吞评（Shadowban）。

---

## 核心工作流（v0.3）

1. **首次建档与多业务隔离**：一屏 4 个白话短问，参考脱敏行业模板（消费品包装 `profile-packaging.md` / 商用设备 `profile-equipment.md`）生成 `my-profile.md`，含重点买家、同行/C 端排除清单、**高噪避坑词**与真实筹码白名单；切新行业自动建独立档案不混表。
2. **启动先对齐 + 词库复利**：每次触发按渠道读取历史去重键与 `runs` 词库记忆（复用高产出词、避开历史零产出/高噪 C 端词、强 C 端干扰品类绑定商用场景锚词），发 1 条精简确认卡确认后再开浏览器。
3. **边逛边筛 + 防过期 + 精准防重 + 质检落盘**：
   - 首发深度精调 **小红书（国内 + 海外华商）** 与 **Facebook（海外 B2B）** 两大战场；
   - **前置评论读取探针 + 纯封面图兜底**：评论截流常占真买家 50%+，若当前简化内置浏览器读不到评论立即提示切换 Ego Lite；正文仅剩 `#话题` 的求购帖自动截首图核对文案；
   - **默认 90 天双层防过期**：发帖人卡发帖时间、评论截流卡该条评论自身时间，代码层硬拒收超期旧线索；
   - **精准防同名误杀去重 + 老帖缓存**：按 `author_url`、原帖+昵称与特定昵称联合判重，**双方有不同 `author_url` 时绝不因 `momo` / `😴` / 同名店主误杀**；跳过老帖记入 `seen_posts` 下次秒过；
   - **反同质化话术 + 代码级质检 Warnings**：同批私信错开句式与筹码（地理强约束筹码先校验城市距离）；非本人主帖评论区固定标注「非本人主帖评论区勿留评」；`append` 自动预警吞评敏感词、FB 垃圾模板腔、私信雷同度过高与无上下文短证据；
   - **Windows Excel/WPS 占锁安全**：开着 `leads.csv` 也不崩溃，安全落盘 `leads.json` 并暂存 `leads.pending.csv`，关表后 `sync` 一键回刷。
4. **文档化原生复盘交付**：自动更新累计总表 **`leads.csv`**（UTF-8 BOM，完整保留用户手改的 `跟进状态` 与 `备注`）与带原生「本轮巡航复盘」区块的 **`reports/YYYY-MM-DD-<channel>.md`**。

---

## 快速安装

### 方式一：本机一键同步安装（推荐，需 Node.js >= 18）

```powershell
# 自动检测并安装到本机已存在的 DSH / WorkBuddy / Antigravity / ~/.agents/skills / Claude 目录
node scripts/install-local.mjs

# 或仅安装到指定目标（支持 dsh / workbuddy / antigravity / agents / claude / all）
node scripts/install-local.mjs --targets dsh,workbuddy,antigravity
```

### 方式二：小白零环境手动拷贝（适用于纯办公 Windows 电脑）

直接将本仓库内的 `skills/lead-hunter` 整个文件夹复制到你所使用 Agent 的技能目录即可（**无需安装 Node.js 也能运行**，无脚本环境时 Agent 会自动降级为直接读写 CSV 与 Markdown）：

| Agent 宿主 | 用户级全局技能目录 |
|---|---|
| **DeepSeek Harness (`dsh`)** | `~/.dsh/skills/lead-hunter/` |
| **WorkBuddy（腾讯）** | `~/.workbuddy/skills/lead-hunter/`（Windows：`C:\Users\<用户名>\.workbuddy\skills\lead-hunter\`） |
| **Antigravity** | `~/.gemini/config/skills/lead-hunter/` |
| **通用 Agents 标准目录** | `~/.agents/skills/lead-hunter/` |
| **Claude Code / Cowork** | `~/.claude/skills/lead-hunter/` |

---

## 快速使用示例

安装后，直接在 WorkBuddy / Antigravity / dsh 对话框里用自然语言启动：

- *“启动 lead-hunter，帮我去小红书找 15 个找美妆彩盒包材的买家”*
- *“用 lead-hunter 新建一个 equipment 业务档案，去小红书找 10 个筹备开烘焙店选商用设备的买家”*
- *“用 lead-hunter 去 Facebook 找 10 个需要定制礼盒包装的海外护肤品牌”*
- *“帮我按 leads.csv 里标成无效的记录，复盘优化一下 my-profile.md 的同行剔除规则”*

> **提示**：封闭社媒（小红书 / Facebook）建议提前在浏览器中登录专门的工作小号；若未登录或触发滑块验证，Agent 会暂停提醒你在可见窗口手动完成后继续。

---

## 仓库结构

```text
lead-hunter-skill/
├── README.md                              # 项目说明与多宿主安装指南
├── docs/
│   └── design.md                          # v0.3 产品定位、工作流、多业务隔离、质检与去重规格
├── skills/
│   └── lead-hunter/                       # 可直接整包分发的标准 SKILL.md 技能文件夹
│       ├── SKILL.md                       # 核心 SOP（建档 → 复利对齐 → 巡航 → 鉴真 → 原生复盘出报）
│       ├── references/
│       │   ├── browser-sop.md             # Ego Lite 优先 + 评论能力探针 + 纯图帖兜底 + 合规红线
│       │   ├── outreach-rules.md          # 场景分流、反同质化、地理约束校验与跨语种话术规范
│       │   └── channels/
│       │       ├── xiaohongshu.md         # 小红书实战攻略（B端锚词、xsec_token、纯图帖、评论截流、IP）
│       │       └── facebook.md            # Facebook 实战攻略（群组/帖文、匿名成员、英文买方词、过滤同行）
│       ├── templates/
│       │   ├── profile-packaging.md       # 脱敏消费品包装彩盒/礼盒画像模板
│       │   └── profile-equipment.md       # 脱敏商用机械/食品加工设备画像模板
│       └── scripts/
│           └── ledger.mjs                 # 零依赖 Node 去重/质检/多档案/EBUSY保护/词库复利 CLI
├── scripts/
│   ├── install-local.mjs                  # 本机多宿主一键安装脚本
│   └── check-privacy.mjs                  # 开源公私隔离门禁扫描脚本
└── tests/
    └── ledger.test.mjs                    # 去重防误杀、锁表恢复、质检Lint、多档案与复盘报告测试
```

---

## 本地验证（零第三方依赖）

```powershell
node --test tests/*.test.mjs
node scripts/check-privacy.mjs
```
