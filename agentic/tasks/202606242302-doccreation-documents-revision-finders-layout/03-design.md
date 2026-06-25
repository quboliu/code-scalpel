# 方案设计

## 候选方案

### 方案 A：保持现状

不移动 helper。优点是零改动；缺点是 `documents.go` 继续混杂 lifecycle 和查询支撑行为。

### 方案 B：拆出 Revision 与 finder helper

新增 `documents_revisions.go` 与 `documents_finders.go`，移动对应 helper，不改逻辑。

### 方案 C：引入 repository seam

把 finder helper 变成独立 repository Interface。优点是理论上更可替换；缺点是当前只有一个 DB adapter，按“一个 adapter = hypothetical seam”原则，不应为本切片新增 seam。

## 最终方案

采用方案 B。

理由：

- 移动边界清晰，风险低。
- 不改变 Service Interface。
- 提高 Revision 和 finder helper 的 locality。
- 避免引入不真实的 seam。

## 实施切片

1. 新增 `documents_revisions.go`，移动：
   - `ListRevisions`
   - `findCurrentRevision`
   - `findCurrentRevisionWithDB`
   - `findOwnedRevisionWithDB`
2. 新增 `documents_finders.go`，移动：
   - `findOwnedDocument`
   - `findOwnedDocumentWithDB`
   - `findReadableDocument`
   - `findReadableDocumentWithDB`
   - `findEditableDocumentWithDB`
3. 清理 `documents.go` imports。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/documents_revisions.go`
- 新增文件：`pkg/api/doccreation/documents_finders.go`
- 修改文件：`pkg/api/doccreation/documents.go`

## 接口 / 数据结构变更

无。

## 兼容性

同 package 私有方法名、签名和行为保持不变。调用点无需修改。

## 回滚方案

如验证失败，将 helper 放回 `documents.go` 并删除新增文件。

## 验证方案

- `rg -n "func \\(s \\*Service\\) (ListRevisions|findCurrentRevision|findOwnedRevision|findOwnedDocument|findReadableDocument|findEditableDocument)" pkg/api/doccreation/*.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
