# 01 需求分析

## 文档信息

- Task ID: 202605300323-workbench-doc-ui-mvp
- 需求标题: Workbench Doc 创作模式 UI MVP
- 日期: 2026-05-30
- 负责人: Codex
- 关联需求/工单: https://github.com/quboliu/code-scalpel/issues/30

## 1. 需求背景

### 1.1 业务背景

上一任务已落 Doc Creation 后端地基，`/workbench/doc` 仍是占位页。用户已确认 Workbench Doc 是跨项目创作工作台，不是 `/doc-collections` 的资产管理重复入口；默认应是 live 预览模式，并在过程中展示 plan、proposal、证据和操作状态。

### 1.2 触发原因

用户授权持续迭代。当前应把后端能力接成可用 UI 骨架，让后续真实 agent、联网搜索、项目检索、Draw 联动可以插入现有交互。

### 1.3 当前痛点

- `/workbench/doc` 没有实际创作界面。
- 用户无法从创作目标创建 plan/proposal。
- 用户无法在 Workbench 内查看 proposal preview、接受/拒绝。
- 已创建的 `creation-drafts` 文档没有 UI 入口。
- live 预览模式没有接入后端 revision/proposal。

## 2. 目标与非目标

### 2.1 目标

- 将 `/workbench/doc` 从占位页升级为可用的三栏创作工作台。
- 默认进入 live 模式：左侧过程透明与建议/版本，中央编辑/预览，右侧创作输入与计划控制。
- 支持创建/选择草稿文档。
- 支持创建 plan、确认 plan、生成 deterministic proposal。
- 支持查看 proposal preview、接受/拒绝 proposal。
- 支持手写 markdown 自动保存到 `/doc-creation/documents/:id`，形成 revision。
- 支持从 system document templates 选择模板，影响 plan 输入。
- 保留后续真实 agent trace/evidence 的展示容器。

### 2.2 非目标

- 不实现真实 LLM agent。
- 不实现联网搜索。
- 不实现项目自动发现/代码检索。
- 不实现 Draw 联动。
- 不实现 Space 发布。
- 不实现复杂协作权限 UI。

## 3. 输入与输出

### 3.1 输入

- 用户输入: 创作目标、输出语言、操作意图、模板选择、markdown 手写内容。
- 系统输入: `/doc-creation` API、system templates、creation-drafts 文档、proposal/revision 列表。

### 3.2 输出

- 页面输出: `/workbench/doc` 可操作 UI。
- 数据输出: doc creation plan、proposal、document revision。
- 验证输出: TypeScript 窄范围检查、必要前端测试/构建结果。

## 4. 影响范围

### 4.1 涉及模块

- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- `web/app/src/lib/api.ts`（如需要补缺口）
- 可复用 `MarkdownSourceEditor`、`MarkdownView`

### 4.2 涉及接口

- 只调用上一任务新增的 `/doc-creation/*`。
- 不新增后端接口，除非发现最小 UI 必须的契约缺口。

### 4.3 涉及配置

- 无。

### 4.4 涉及数据/存储

- 通过已有 API 写 `documents`、`document_revisions`、`doc_creation_plans`、`document_change_proposals`。

## 5. 约束条件

- 必须符合现有 dashboard / workbench 视觉风格。
- 不做 landing page，第一屏就是可用工作台。
- 不使用嵌套卡片堆叠；工作台应是实用、扫描友好的工具界面。
- 默认 live 模式，允许切换输入/预览焦点。
- 不能隐藏 plan、proposal、revision 的关键状态；刷新页面后也应能从持久化记录恢复过程状态。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| UI 过度复杂 | MVP 难以验证 | 中 | 只接关键路径：draft → plan → proposal → apply |
| 自动保存太频繁 | 用户感知卡顿 | 中 | 复用 debounced MarkdownSourceEditor |
| proposal 状态不同步 | 用户误操作 | 中 | apply/reject 后刷新 document/proposal/revision query |
| 前端全量检查受既有错误阻塞 | 误判本次改动 | 高 | 继续使用窄范围 tsconfig 验证本次文件 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 页面可用 | `/workbench/doc` 不再是占位页，能展示创作工作台 |
| AC-2 | 草稿闭环 | 可创建新草稿并编辑 markdown |
| AC-3 | Plan 闭环 | 可创建、确认、生成 plan |
| AC-4 | Proposal 闭环 | 可查看 preview 并 apply/reject |
| AC-5 | Live 预览 | 编辑 markdown 时中央预览同步更新 |
| AC-6 | 状态透明 | 页面展示 plan/proposal/revision 状态，刷新后可从 proposal/revision 恢复过程状态 |
| AC-7 | 验证通过 | 相关 TypeScript 检查和可运行测试通过或记录既有阻塞 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，按 MVP UI 骨架推进。
- 是否存在阻塞: 暂无。
