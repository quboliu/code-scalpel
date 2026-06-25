# 设计方案

## 候选方案

| 方案 | 内容 | 判断 |
| --- | --- | --- |
| A | 保持现状 | `GeneratePlan` 继续直接承载 Document 创建/查找和 Plan 状态回写 |
| B | 把整个事务拆成大 helper | 范围过大，容易混入 Proposal 持久化和 auto apply |
| C | 只抽出目标 Document 准备 Module | 范围小，行为清晰，适合作为下一步重构基线 |

## 最终方案

采用方案 C。

## 变更点

- 新增 `plan_target_document.go`。
- 定义内部 helper `preparePlanTargetDocumentWithDB(tx, userID, plan)`。
- helper 返回 `(*models.Document, *models.DocumentRevision, error)`，并在事务内回写 Plan 的 `TargetDocumentID` 与 `Status`。
- `GeneratePlan` 调用该 helper，后续 Proposal 构造继续使用返回的 Document 和 Revision。
- 新增测试覆盖 Plan 没有 `TargetDocumentID` 时的创建路径。

## Interface 与 Seam

本切片不新增外部 Seam。`preparePlanTargetDocumentWithDB` 是 package 内部 Implementation，Interface 明确包含副作用：在传入 `tx` 内持久化目标 Document/Revision 或查找现有 Document，并把 Plan 标记为 executed。

## Leverage 与 Locality

- Leverage：后续调整 Plan 执行状态、Document 创建规则、Revision 选择策略时，只需修改目标 Document 准备 Module。
- Locality：`GeneratePlan` 更聚焦 Plan 执行编排，不再直接关心两条 Document 准备路径的细节。

## 验证方案

1. `go test -count=1 ./pkg/api/doccreation`，含新增空目标路径测试。
2. `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
3. `go build ./cmd/server`。
4. `git diff --check`。
