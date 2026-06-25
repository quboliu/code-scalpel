# 方案设计

## 候选方案

### 方案 A：保持现状

继续把 `PublishDraftToSpace` 放在 `documents.go`。优点是零改动；缺点是 `documents.go` 继续混杂 Document lifecycle 与 Space export 跨 Module 行为。

### 方案 B：只移动 `PublishDraftToSpace`

新增 `documents_space_export.go`，只移动 `PublishDraftToSpace` 方法，不修改逻辑、不重命名方法。

### 方案 C：同时重命名方法为 `ExportDocumentToSpace`

优点是更贴近 canonical 领域语言；缺点是会影响 handler、前端契约和历史 API 命名，属于更大范围的 Interface 变更，不适合本切片。

## 最终方案

采用方案 B。

理由：

- 方法是完整的 Export to Space 行为块，移动边界清晰。
- 不改变 Service Interface，风险低。
- 与已有 `service_space_export_test.go` 对齐，提高 locality。

## 实施切片

1. 新增 `pkg/api/doccreation/documents_space_export.go`。
2. 从 `documents.go` 移动 `PublishDraftToSpace`。
3. 调整 imports：新文件包含 `context`、`strings`、`time`、`uuid`、`models`；`documents.go` 移除不再使用的 imports。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/documents_space_export.go`
- 修改文件：`pkg/api/doccreation/documents.go`

## 接口 / 数据结构变更

无。

## 兼容性

`PublishDraftToSpace` 的方法名、签名和行为保持不变。handler、tests、adapter 均无需改动。

## 回滚方案

如验证失败，将 `PublishDraftToSpace` 放回 `documents.go` 并删除 `documents_space_export.go`。

## 验证方案

- `rg -n "func \\(s \\*Service\\) PublishDraftToSpace" pkg/api/doccreation/*.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
