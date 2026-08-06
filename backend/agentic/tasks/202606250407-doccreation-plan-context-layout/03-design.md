# 设计方案

## 候选方案

| 方案 | 内容 | 判断 |
| --- | --- | --- |
| A | 保持现状 | `GeneratePlan` 继续直接承载 source/template/diagram 加载细节 |
| B | 把上下文加载合并进 Proposal 构造 Module | 会让 Proposal 构造 Module 需要 DB 和权限规则，Interface 变宽 |
| C | 新建 Plan 生成上下文 Module | 保持 DB/权限加载在事务准备层，Proposal 构造仍接收纯上下文 |

## 最终方案

采用方案 C。

## 变更点

- 新增 `plan_generation_context.go`。
- 定义内部类型 `planGenerationContext`，包含 `sourceProjectIDs`、`template`、`diagramRefs`。
- 定义内部 helper `preparePlanGenerationContextWithDB(tx, userID, plan)`。
- `GeneratePlan` 调用该 helper，并把返回值传给 `buildDocumentChangeProposal`。
- 新增测试 `TestGeneratePlanBuildsProposalWithPlanContext`。

## Interface 与 Seam

本切片不新增外部 Seam。`preparePlanGenerationContextWithDB` 是 package 内部 Implementation，Interface 明确包含一个副作用：规范化后的 source project ids 会写回传入 Plan 的内存字段，保持现有 render preview 行为。

## Leverage 与 Locality

- Leverage：未来调整 Context attachment、template version、diagram references 规则时，只改 Plan 生成上下文 Module。
- Locality：`GeneratePlan` 进一步集中于事务顺序，不直接关心每类上下文的加载细节。

## 验证方案

1. `go test -count=1 ./pkg/api/doccreation`，含新增 GeneratePlan 上下文测试。
2. `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
3. `go build ./cmd/server`。
4. `git diff --check`。
