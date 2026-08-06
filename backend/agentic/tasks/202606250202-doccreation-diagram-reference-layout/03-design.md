# 方案设计

## 候选方案

### 方案 A：只移动 DB 查询函数

只移动 `validateDiagramSetIDsWithDB` 与 `findDiagramReferencesWithDB`。

优点：改动小。

缺点：`diagramReference` type 与 usage helper 仍散落在 `references.go` / `shared_helpers.go`，locality 提升不完整。

### 方案 B：集中 DiagramSet reference Module

新增 `references_diagrams.go`，移动：

- `diagramReference`
- `validateDiagramSetIDsWithDB`
- `findDiagramReferencesWithDB`
- `diagramReferenceIDs`
- `diagramUsagesForDiagramReferences`

优点：DiagramSet reference 的校验、读取和 usage 输出集中；调用方 Interface 不变。

缺点：涉及三个文件的纯移动，需要通过测试确认无遗漏。

## 最终方案

采用方案 B。

本轮只移动 Implementation，不改变 external Interface、不新增 seam、不调整权限谓词。`references_diagrams.go` 仍是 package-private 内部 Module。

## 实施切片

1. 创建任务文档。
2. 新增 `references_diagrams.go`。
3. 从 `references.go` 移出 diagram-specific type 与 DB 查询函数。
4. 从 `shared_helpers.go` 移出 diagram usage helper。
5. 清理 imports 并运行 `gofmt`。
6. 用 `rg` 检查函数分布。
7. 运行测试、构建和 diff 检查。
8. 补齐验证与交付文档，提交并推送。

## 变更点

- 新增：`pkg/api/doccreation/references_diagrams.go`
- 修改：`pkg/api/doccreation/references.go`
- 修改：`pkg/api/doccreation/shared_helpers.go`

## 接口与数据结构变更

无。

## 兼容性

兼容。所有目标符号均为 package-private，同 package 内跨文件可见。调用方仍使用同名函数和 `diagramReference` type。

## 回滚方案

如验证失败，将目标符号放回原文件，删除 `references_diagrams.go`，重新运行验证。

## 验证方案

- `rg -n "type diagramReference|validateDiagramSetIDsWithDB|findDiagramReferencesWithDB|diagramReferenceIDs|diagramUsagesForDiagramReferences" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
