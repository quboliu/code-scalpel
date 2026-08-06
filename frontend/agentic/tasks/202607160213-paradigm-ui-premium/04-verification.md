# 04 部署与验证：范式 UI 高级感重塑

- **task-id**：202607160213-paradigm-ui-premium

## 一、行为回归（单测 + 类型）

- 范式相关 4 个测试文件 12/12 绿；首轮 1 红为 soul-strip 断言「chip 内出身文字」——设计已改彩点（`data-origin`），按新契约更新断言（诚实记录：这是设计变更导致的断言更新，非糊测试）。
- `npx tsc --noEmit` 干净。

## 二、质量门与部署

- `npm run gate` 三轮全绿（初版 / code-token CSS 修 / 双✦+特异性根治），每轮后 `docker compose up -d --build frontend` 部署 live。

## 三、前后对比验证（frontend-verify，真实登录，live 六界面重截）

before = `scratchpad/audit/`，after/final = `scratchpad/after|final/`：

| 界面 | before 病灶 | after 实证 |
| --- | --- | --- |
| 空间页 a4 | 大框套孤卡、页头弱、原生 select | ✦ 渐变 hero + 26px tracking-tight 标题 + 统计条（N 范式 · ⇄ M 绑定 · 出身彩点分布）+ origin segmented 药丸组 + 卡片渐变发丝线/双徽章/v 药丸 + 实例行图标化 |
| 货架 a1 | 数字拼 tab、双原生 select、无页头 | 同款 hero + 421 范式统计条（kind 分布带图标）+ tabs 数字徽章化 + type select 重皮 + origin segmented |
| 详情 a2 | H1 双重标题、裸「证据」蓝字刷屏 | hero 卡化（发丝线+双徽章+摘要）；首 H1 与标题全等即剥离（stripLeadingTitleHeading）；证据链接 → 「证据↗」迷你渐变徽章 |
| 灵魂条 a3 | 白胶囊空荡、11px 小字压不住 | 左缘渐变条卡 + 渐变 label + chip 彩点/v 药丸/hover 提升；compact 变体同语言 |
| 抽屉 a6 | plain 灰头、H1 重复、粉红 code | ✦ 头部 + 出身徽章 + v 药丸；分节 active 左缘渐变条；正文 H1 去重、inline code 中性化（组合选择器稳压 markdown-font.css 的 Notion 粉 #eb5757，作用域限 .paradigm-markdown 不影响全站） |
| draft/fuse a5 | 三裸 textarea 表单 demo | hero 带 + 字段分节标签 + intent 渐变条 + ring 输入态 + 源资产新卡面；双 ✦ 文案冗余修正（i18n 去 ✦，Glyph 统一负责） |

## 四、行为走查复验

翻转开关（三处）→ 空间页 → 展开「⇄ Linked instances (1)」→ apache-couchdb → `/codesets/{id}` 直达 → 切回，全径通过；**console error 全程 0**（三轮截图 + 两轮走查）。

## 五、结论

六界面高级感重塑全部落地并部署，行为零回归。插曲诚实记录：① 首轮截图脚本一次瞬态失败（容器刚起，重跑即绿）；② inline code 首版低特异性选择器被 (0,3,1) 规则盖住，`cat` 实际 CSS 后以组合类根治，未用 !important。
