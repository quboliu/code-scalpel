# 需求分析

## 背景

`pkg/api/doccreation/service.go` 已经拆出 Document、Collaborator、Proposal、Reference、Evidence 和 Proposal render 等职责，目前剩余 393 行。除错误定义、依赖接口、`Service` 构造与 wiring 外，文件还承载一批跨 Plan / Document / Proposal / Distillation / Adapter 复用的 shared helper。

这些 helper 不属于 Service 的 interface，也不属于某个具体领域切片，继续放在 `service.go` 会让 `service.go` 仍像“杂物入口”。

## 目标

- 新增 `pkg/api/doccreation/shared_helpers.go`，集中承载 parse、normalize、JSON marshal/unmarshal、string slice 清洗、diagram usage 转换和 UUID pointer 比较等 shared helper。
- 让 `service.go` 基本只保留错误、依赖接口、`Service` struct、构造和 `With*` wiring。
- 保持所有调用方行为不变。

## 非目标

- 不改 helper 的实现、返回值、fallback 文案或错误类型。
- 不调整 `SpacePublisher` / `DocumentCompletionProvider` 等依赖 interface 归属。
- 不拆 `handler.go` 或 `dto.go`。
- 不处理 Dependabot 漏洞告警。

## 用户故事

作为维护者，我希望 `service.go` 只表达 Doc Creation Service 的外部 seam 和 wiring；共享 helper 集中在 `shared_helpers.go`，这样后续排查 Plan / Document / Proposal 行为时，可以按领域文件进入，而不是把 `service.go` 当工具箱。

## 输入输出

- 输入：`service.go` 中 `parseOptionalUUID` 至 `sameUUIDPointer` 的 shared helper。
- 输出：新增 `shared_helpers.go`，`service.go` 删除对应 helper 和无用 imports。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/shared_helpers.go`
- 本任务文档目录

## 约束

- 只做同 package 机械搬迁。
- 不改函数名、签名、返回值和错误处理。
- 不移动依赖 interface，避免扩大范围。

## 风险

- helper 调用面广，涉及 `plans.go`、`documents.go`、`agent_runner.go`、`proposal_apply.go`、`distill.go`、`templates.go`、`paradigm.go`、测试等。
- import 调整错误会造成 build 失败。
- `operationTypeForIntent` 依赖 `models.DocumentProposalOp*` 常量，移动后需要保持 import。

## 验收

- `parseOptionalUUID`、`normalizeJSON`、`normalizeTags`、`computeWordCount`、`normalizeOutputLanguage`、`normalizeApplyMode`、`normalizeWebPolicy`、`normalizeOperationIntent`、`operationTypeForIntent`、`truncateString`、`mustMarshalStrings`、`storedStringArray`、`sourceProjectIDsFromPatch`、`diagramSetIDsFromPlanJSON`、`diagramSetIDsFromPatch`、`templateVersionIDFromPatch`、`diagramReferenceIDs`、`diagramUsagesForDiagramReferences`、`cleanStringArray`、`mustMarshalMap`、`mustMarshalValue`、`sameUUIDPointer` 位于 `shared_helpers.go`。
- `service.go` 不再承载上述 helper。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
