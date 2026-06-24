# 02 现状分析

## 文档信息

- Task ID: 202605300421-doc-creation-trace-evidence
- 日期: 2026-05-30
- 执行人: Codex

## 1. 当前实现位置

| 文件 | 当前职责 | 相关性 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | Workbench Doc 三栏 UI、plan/proposal/revision 展示 | 核心 |
| `web/app/src/lib/api.ts` | `DocCreationProposal` 和 `DocCreationPlan` 类型 | 相关 |
| `pkg/api/doccreation/dto.go` | proposal response 返回 `patch_json` / `evidence_refs` | 已具备 |

## 2. 当前 UI 行为

- 左栏 `TracePanel` 显示：
  - 执行 trace 四步。
  - proposal 列表。
  - revision 列表。
- proposal 卡片只显示 summary、status、预览/接受/拒绝按钮。
- 生成 proposal 后中间画布可预览正文，但左栏没有解释：
  - 使用了哪个 plan。
  - 使用了哪些项目来源。
  - 使用了哪个文档模板。
  - 使用了哪些图表模板。
  - evidence_refs 中有哪些证据。

## 3. 已有数据基础

- `DocCreationProposal.patch_json` 已返回为对象：
  - `operation_type`
  - `goal`
  - `plan_id`
  - `source_project_ids`
  - `document_template_*`
  - `diagram_set_ids`
  - `diagram_usages`
  - `generated_at`
- `DocCreationProposal.evidence_refs` 已返回为数组：
  - `project`
  - `document_template`
  - `diagram_set`

## 4. 问题与缺口

- 已有 JSON 没有被可视化。
- `TracePanel` 只能告诉用户“发生过什么”，不能告诉用户“基于什么证据发生”。
- 对 proposal 的审查动作和 evidence 没有绑定，用户点击“预览”后左栏仍看不到该 proposal 的来源详情。

## 5. 影响上下游

- 上游: 后端 proposal JSON 已可用，无需改 API。
- 下游: 用户接受 proposal 前可看到证据摘要，降低误用风险。
- 兼容: 旧 proposal 字段缺失时只显示 fallback 文案。

## 6. 结论

现状支持无后端改动的前端增强。下一步应在 `TracePanel` 内新增 proposal evidence 面板，并为 proposal 卡片补充来源 badge。
