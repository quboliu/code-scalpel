# 02 现状分析

- Task ID: 202605310927-doc-range-edit-operation
- 说明: 由 Explore 勘探，带 file:line。

## 编辑 operation 现状

- 常量 `internal/models/doc_creation.go:32-34`：`replace_document` / `append_section` / `replace_section`，**无 range**。
- `operationTypeForIntent`（`pkg/api/doccreation/service.go:2768`）：append_section/replace_section 各映射，**其余（含 rewrite_document/create）→ replace_document**。
- `normalizeOperationIntent`（service.go:2742）：识别 rewrite_document/append_section/replace_section，其余 → create。

## patch / apply

- patch 结构（service.go:2784）：`markdownPatchDocument{ format, operations:[{op, heading?, markdown}] }`。
- `applyMarkdownPatchDocument`（service.go:2879）：replace_document=整文；append_section=拼末尾；replace_section=`replaceMarkdownSection(doc, heading, md)` 按标题定位整段替换。**无 range/offset splice**。
- 参考实现：`replaceMarkdownSection`(2948)/`findMarkdownSectionLines`(2961)/`splitMarkdownLines`(2984)/`parseATXHeading`(2993)。

## 生成链路

- `CreatePlan`（service.go:960）存 plan；`OperationIntent=normalizeOperationIntent(req.OperationIntent)`（1013）；`PlanJSON` jsonb 可存任意结构（**选区锚点可放这**）。
- `GeneratePlan`（1388）：`operation=operationTypeForIntent(plan.OperationIntent)`（1467，**生成前锁定**）；`buildMarkdownPatchForProposal`（2795，含 patchedPreview）；`renderProposalPreview`（3051）。
- agent：`prepareDocAgentRequest`（1332）构造 `DocAgentRequest{Plan(含 PlanJSON), Document, CurrentRevision, OperationType, ...}`；`agent_runner.docAgentInput`（129）注入 `operation_type`(166)/`plan_json`(167) 给 agent。

## apply 链路

- `applyProposalMarkdownPatch`（2852）通用 dispatcher（**无需改**）。
- `applyPendingProposalWithTx`（1615）：`base_revision_id != doc.CurrentRevisionID` → 冲突（1632）；应用返回 `ErrProposalConflict` → 标 conflicted（1655）。**replace_range 复用此冲突机制**。

## 前端

- `api.ts` createPlan（2358）/ DTO `CreatePlanRequest`（dto.go:92）：`operation_intent` + `plan_json`（json.RawMessage）字段已在，加 `'replace_range'` 联合类型即可。
- `useDocCreationChat`（45/127）：operationIntent 写死 rewrite_document；选区编辑需传 plan_json 含选区锚点。
- CM6 编辑器有选区；`onAddToChat` 已能拿选中文本（需补范围/上下文）。

## 结论

模型层够灵活（PlanJSON/patch operation 可扩展），改动是**纯增量 + 几处 switch 加分支 + 一个 splice 函数 + agent prompt + 前端传选区**。冲突检测/apply dispatcher/preview-diff 可复用。锚定方式（offset vs 文本+上下文）是核心设计点，交 03 + codex 定。
