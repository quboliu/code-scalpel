# 03 方案设计

## 文档信息

- Task ID: 202605300421-doc-creation-trace-evidence
- 日期: 2026-05-30
- 执行人: Codex

## 1. 设计目标

- 让 proposal 的证据、来源和生成逻辑在左栏可见。
- 保持紧凑、可扫描，不做大段说明。
- 只消费已有 API 数据，不新增后端字段。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 原样显示 JSON | 实现最快 | 用户不可读，仍像黑箱 | 否 |
| B | proposal 卡片和详情区展示结构化摘要 | 可读、改动小、兼容旧数据 | 不是完整事件图 | 是 |
| C | 新增后端 trace event 模型 | 最完整 | 超出本轮，涉及 schema | 否 |

## 3. 最终方案

### 3.1 Proposal 选择策略

- 如果用户正在预览 proposal，则 evidence 面板展示该 proposal。
- 否则展示最新 proposal。
- 无 proposal 时显示空状态。

### 3.2 展示内容

证据与过程面板展示：

- 操作类型和生成时间。
- 计划 ID。
- 创作目标。
- 文档模板名称、版本和 slug。
- 项目来源数量。
- 图表模板数量。
- evidence refs 列表，按类型显示：
  - 项目证据。
  - 文档模板证据。
  - 图表模板证据。

proposal 卡片补充：

- 来源项目数量 badge。
- 文档模板 badge。
- 图表模板数量 badge。

### 3.3 类型与兼容

- 新增前端 helper：
  - `proposalPatch`
  - `proposalEvidenceRefs`
  - `stringArrayFromUnknown`
  - `diagramUsageCount`
  - `evidenceLabel`
- 所有未知 JSON 先经过 `isRecord` 和数组判断。
- 字段缺失时展示“未记录”。

## 4. 变更点清单

| 类型 | 文件 | 说明 |
| --- | --- | --- |
| 代码 | `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | 新增 evidence 面板和 proposal 来源 badge |
| 文档 | `agentic/tasks/202605300421-doc-creation-trace-evidence/*` | 任务文档 |

## 5. 验证方案

- 窄范围 TypeScript 检查。
- Puppeteer 冒烟：
  1. 登录 `/workbench/doc`。
  2. 生成带文档模板和图表模板的 proposal。
  3. 验证左栏出现“证据与过程”。
  4. 验证页面显示文档模板、图表模板、项目证据。
- `git diff --check`。

## 6. 回滚方案

- 回退本任务 commit 即可。
- 无数据结构变更，无持久化副作用。

## 7. 设计结论

- 可实施。
- 本轮只做 evidence 可视化，不做完整 agent trace event graph。
