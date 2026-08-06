# 01 需求分析

## 文档信息

- Task ID: 202605300421-doc-creation-trace-evidence
- 需求标题: Doc Creation 证据与过程 trace 展示
- 日期: 2026-05-30
- 负责人: Codex
- 任务类型: A 级功能迭代

## 1. 需求背景

Workbench Doc 的产品原则是：agent 背后任何可能造成迷惑和黑箱的操作、结论、来源选择，都必须向用户展示证据、逻辑和过程。当前 `/workbench/doc` 已经能创建 plan、生成 proposal、接受 revision，也已把项目来源、文档模板和图表模板写入 proposal/revision。但左栏 trace 仍主要是 4 个静态步骤和 proposal 卡片，用户必须自己推断 proposal 为什么这样生成。

## 2. 目标与非目标

### 2.1 目标

- 在左栏 trace 中展示当前或选中的 proposal 的证据与过程摘要。
- 把 `patch_json` 中的操作类型、目标、来源项目、文档模板、图表模板、生成时间展示为可读内容。
- 把 `evidence_refs` 中的 project / document_template / diagram_set 引用展示为证据列表。
- 展示 proposal 与当前 plan 的关系，帮助用户理解“基于哪个计划生成”。
- 对旧 proposal 缺少字段的情况保持兼容，不报错、不显示无意义 JSON。

### 2.2 非目标

- 不新增后端字段。
- 不实现完整 `agent_trace_events` execution graph。
- 不渲染复杂 diff。
- 不接真实 LLM 过程流。

## 3. 输入与输出

### 3.1 输入

- `DocCreationProposal.patch_json`
- `DocCreationProposal.evidence_refs`
- `DocCreationPlan`
- `DocumentRevision`

### 3.2 输出

- 前端左栏新增“证据与过程”区域。
- proposal 卡片展示关键来源 badge。
- 无新增 API 输出。

## 4. 影响范围

- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- 可能使用 `web/app/src/lib/api.ts` 现有类型，不新增接口。
- 任务文档和验证记录。

## 5. 约束条件

- 必须兼容旧 proposal 的空 `patch_json` / `evidence_refs`。
- UI 需保持左栏紧凑，不把 trace 做成大面积说明文。
- 不引入新依赖。
- 文案使用新加坡中文。

## 6. 风险点

| 风险点 | 影响 | 应对 |
| --- | --- | --- |
| JSON shape 不稳定 | 页面报错或显示 `[object Object]` | 全部通过类型守卫和 fallback 展示 |
| 左栏信息过密 | 扫描困难 | 用短 badge、紧凑列表和截断 |
| 旧 proposal 无来源字段 | 用户误以为丢失 | 显示“未记录”而不是空白 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 证据列表 | 生成 proposal 后左栏显示 project / document template / diagram set 证据 |
| AC-2 | Patch 摘要 | 左栏显示操作、生成时间、计划 ID、模板和图表来源 |
| AC-3 | 旧数据兼容 | 无 proposal 或旧 proposal 时页面正常 |
| AC-4 | 可审查路径 | 用户点击 proposal 预览时，证据区域切换到该 proposal |

## 8. 结论

- 是否进入现状分析: 是。
- 是否存在阻塞: 无。
