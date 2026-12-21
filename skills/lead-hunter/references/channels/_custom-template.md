---
channel: my_custom_channel
label: 我的自定义渠道名
aliases: [自定义别名1, 自定义别名2]
mode: mode1_public
default_source_type: public_listing
strip_query_params: [spm, page, trace_id]
---

# 自定义渠道攻略模板（User Customized Channel Card）

> 本文件供用户私有/垂直渠道使用。存放于 `<DATA_DIR>/custom-channels/<channel>.md`（不污染 Skill 本体）。
> 顶部 YAML Frontmatter 会被 `ledger.mjs` 自动读取并生效：
> - `channel`：唯一全小写英文/数字/下划线标识（如 `hacker_news`、`canton_fair`、`pharma_forum`）；
> - `label`：展示在 `leads.csv`「渠道」列与 Markdown 报告标题中的可读名称；
> - `aliases`（可选）：中文别名或简称，写入线索或筛选渠道时自动归一化到 `channel`；
> - `mode`：`mode1_public`（免登录公开页/API/RSS）｜`mode2_serp`（搜索引擎 `site:` 外围+抓页）｜`mode3_browser`（Ego Lite 登录浏览）｜`mode4_maps`（地图/黄页）；
> - `default_source_type`：未显式传 `source_type` 时自动套用的默认场景（`buyer_post` ｜ `competitor_comment` ｜ `public_listing` ｜ `tender_notice`；**若该站点本身无站内私信功能、需走外链官网邮箱/表单触达，优先设为 `public_listing`**）；
> - `strip_query_params`：该站特有的易变翻页/会话/追踪查询参数列表，`ledger.mjs` 去重与老帖缓存时自动剥离。

---

## 1. 信息源入口与检索模板
- **主入口 URL**：`https://example.com/...`
- **检索式 / API 模板**：`https://example.com/search?q=<keyword>` 或 `site:example.com "<产品词>" ("求购" OR "联系人")`
- **登录与风控判断**：`<免登录公开 ｜ 需工作账号登录 ｜ 单轮最多浏览 N 页>`

## 2. 买方视角搜索词与筛选策略
- 推荐检索词组合：
  - `<词组 1>`
  - `<词组 2>`
- 平台排序/时间筛选：`<如：按最新发布排序 / 仅看近 90 天>`

## 3. 页面提取与防坑锚点
- 提取字段：`<标题 / 正文需求 / 发布时间 / 买家或企业名 / 直达详情 URL / 公开联系方式>`
- 本站特有防坑点：`<如：日期格式位置、易变参数、是否需点进详情页才能看到邮箱>`

## 4. 净水鉴真规则（踢掉谁）
- 一票否决特征：`<同行广告 / 中介 / 纯 C 端 / 过期或僵尸账号>`
- 高意向信号示例：`<举 1~2 个本渠道真买家的原文句式>`

## 5. 触达话术与节奏提醒
- **话术语言与形式**：`<中文私信 / 英文冷邮件 / 电话开场白 / 社区干货软回复>`
- **社区禁忌与止损上限**：`<如：禁发直接广告、遇登录墙或验证码立刻停手移交人工>`
