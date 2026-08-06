# 01 需求分析

## 文档信息

- Task ID: 202605310435-doc-workbench-obsidian-cursor
- 需求标题: `/workbench/doc` 重构为「Obsidian × Cursor」文档创作台
- 日期: 2026-05-31
- 负责人: Claude Code
- 级别: A（多文件前端重构 + 编辑器内核更换 + IA 重排）
- 关联: `docs/adr/0008-doc-workbench-obsidian-cursor.md`、`CONTEXT.md`（文档创作簇）

## 1. 需求背景

### 1.1 业务背景

`/workbench/doc` 是 Code Scalpel 的 AI 辅助文档创作台，后端能力成熟（`doc-creation` API：drafts/plans/proposals/revisions/collaborators/comments/DLP/web-search/project-discovery）。

### 1.2 触发原因

用户反馈"UI 和交互做得很烂"，要求用 Matt Pocock 流程重构。经 `/grill-with-docs` 逐分支盘问达成共识。

### 1.3 当前痛点（四项，全部需解决）

- **A 信息架构过载**：2800 行单文件、固定三栏塞 10+ 面板，所有东西一次性摊在屏幕上，无渐进式展开。
- **B 主闭环被埋**：核心链路（目标→Plan→Proposal→评审→应用）淹没在 DLP/web 搜索/预设里，新用户看不出主操作。
- **C 视觉粗糙**：手搓徽章/面板，和新首页一比不协调。
- **D 编辑体验差**：Monaco 当 markdown 源码编辑器，"像代码编辑器"。

## 2. 目标与非目标

### 2.1 目标

- 以"对 Obsidian 做 Cursor 式改造"为统一心智，一并根治 A/B/C/D。
- 文档为绝对主角；AI 为唯一对话式副手；其余全部渐进式或内联。
- markdown 保持唯一真源，agent proposal 链路零改动。

### 2.2 非目标

- 不启用 Plate、不做块状 WYSIWYG（见 ADR-0008）。
- 不改后端 `doc-creation` API 与数据模型（`documents` 表、`content` JSONB 列保持现状）。
- 不在本任务对齐 `/doc-collections` 界面（共用 `documents` 表，留作后续）。
- 不做多人实时协同（评论/预设本次砍或推迟，单人写作为主）。
- 不做移动端适配。

## 3. 用户故事（User Stories）

1. 作为写作者，我希望在 Live Preview 视图边打边看 markdown 渲染成型（语法随光标揭开），以便像在 Obsidian 里一样专注写作而非面对源码。
2. 作为写作者，我希望随时在 Live Preview / Source / Reading 三档视图间切换，以便分别满足写作、改源码、纯阅读三种需求。
3. 作为创作者，我希望用对话流向 AI 下达创作/修改指令并能多轮迭代（"重写引言""这段太啰嗦"），以便像用 Cursor 一样增量打磨文档。
4. 作为创作者，我希望 AI 的修改以文档内行内 diff 呈现、可逐块 Accept/Reject，以便精确控制每一处改动而非整段套用。
5. 作为创作者，我希望用统一的 @ 机制把源项目/图集/模板挂进对话上下文，以便一处入口管理所有创作素材。
6. 作为创作者，我希望 DLP/网页搜索/项目发现等能力作为 agent 内置工具在对话里自动调用并内联显示活动，以便界面保持干净、不被工具面板淹没。
7. 作为使用者，我希望随时浏览版本历史并恢复/分叉某个 Revision，以便安全回退。
8. 作为使用者，我希望把文档发布到 Space，以便交付。
9. 作为多语言用户，我希望界面文案走 i18n（en/zh），且 UI 语言与文档输出语言解耦，以便英文界面下也能让 AI 写中文文档。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 自然语言创作指令、@ 上下文附件、文档手敲编辑、视图切换、proposal 逐块裁决
- 系统输入: `doc-creation` API（drafts/plans/proposals/revisions 等）、`/workbench/draw` chat 外壳（拟复用）

### 4.2 输出

- 页面输出: 文档主区（四档视图）、对话副栏、@ 上下文托盘、行内 diff 评审、Revisions 抽屉、Publish
- 数据输出: Document.markdown 更新、新 Revision、Proposal 裁决结果

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/app/(dashboard)/workbench/doc/` 整页重写
- `web/app/src/components/doc-collection/`（MarkdownSourceEditor 替换为 CM6；PlateEditor 弃用）
- `web/app/src/lib/i18n.tsx`（新增 `workbench.doc.*`）
- 拟复用 `/workbench/draw` 的 chat 组件

### 5.2 涉及接口

- 仅前端消费既有 `doc-creation` API，**不改后端接口**。

### 5.3 涉及配置/数据/部署

- 前端新增 CodeMirror 6 依赖；`@udecode/plate*` 成为死依赖（本任务不删）。
- 部署：`ops/rebuild.sh frontend`。

## 6. 约束条件

- 技术约束: markdown 真源不可破；agent proposal 链路（markdown patch）不可改造成块模型。
- 兼容约束: 不破坏 `/doc-collections` 对同一 `documents` 表的读写。
- 安全约束: DLP 能力保留（降级为 agent tool，不下线）。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| CM6 Live Preview（语法随光标揭开）实现难度高 | 拖累全案 | 中 | S-1 先打 spike 验证，不盲信 |
| 行内 diff 需把 proposal patch 映射到源码行级 hunk | 评审做不出逐块 | 中 | spike 阶段验证 patch→hunk 可行性 |
| `/workbench/draw` chat 外壳耦合 draw 语境、复用受阻 | 对话流要另造 | 中 | S-3 先评估复用性，不行则抽公共壳 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 四档视图 | Live Preview/Source/Reading 可切换；语法随光标揭开生效 | US-1, US-2 |
| AC-2 | 对话流迭代 | 可多轮下指令并连续产出 proposal | US-3 |
| AC-3 | 行内 diff | proposal 以文档内 diff 呈现，逐块 Accept/Reject 落 Revision | US-4 |
| AC-4 | @ 上下文 | 一个 @ 入口可挂 项目/图集/模板，替代三选择器 | US-5 |
| AC-5 | tool 内联 | DLP/web/discovery/trace 无面板，仅对话内联露出 | US-6 |
| AC-6 | 生命周期 | Revisions 浏览/恢复/fork、Publish 可用 | US-7, US-8 |
| AC-7 | IA 干净 | 主区仅文档+对话，次要项进抽屉/内联；浏览器截图确认无面板墙 | US-6 |
| AC-8 | 视觉 C1 | 外壳继承首页 token，文档画布有独立书感正文排版 | US-1 |
| AC-9 | i18n | 全部 UI 文案走 `workbench.doc.*`（en/zh），输出语言与 locale 解耦 | US-9 |

## 9. 结论

- 是否进入现状分析/设计: 是（已完成，见 02/03）
- 阻塞: 无；最大不确定点（CM6 spike）已列为第一切片
