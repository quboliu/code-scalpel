# 方案设计

## 候选方案

### 方案 A：保持现状

继续把 Revision recover / fork implementation 留在 `documents.go`。优点是零改动；缺点是 `documents.go` 继续混合基础 CRUD 与历史 Revision 操作。

### 方案 B：拆出 revision action 文件

新增 `documents_revision_actions.go`，移动 `RestoreDraftToRevision` 与 `ForkDraftFromRevision`。优点是职责清楚、风险低；缺点是仍属于文件布局优化，不解决更大的资产 fork/reference 模型。

### 方案 C：抽象 RevisionAction Interface

为 recover / fork 新增 Interface 与 Adapter。当前只有一个 gorm implementation，也没有替换需求；按“一个 adapter = hypothetical seam”原则，此方案会制造浅 Module。

## 最终方案

采用方案 B。

理由：

- 两个方法属于稳定内部 Module，移动能提升 locality。
- 不改变 Service Interface 或 handler。
- 不引入不真实 seam。
- 该切片能进一步缩小 `documents.go`，为后续判断 Document CRUD 是否值得深化 Interface 做准备。

## 实施切片

1. 新增 `pkg/api/doccreation/documents_revision_actions.go`。
2. 从 `documents.go` 移动：
   - `RestoreDraftToRevision`
   - `ForkDraftFromRevision`
3. 调整 imports：新文件需要 `strings`、`uuid`、`gorm`、`models`；`documents.go` 若不再使用相关 import，则由 gofmt / 编译检查确认。
4. 运行定位检查、gofmt、测试、构建和空白检查。

## 变更点

- 新增文件：`pkg/api/doccreation/documents_revision_actions.go`
- 修改文件：`pkg/api/doccreation/documents.go`

## 接口 / 数据结构变更

无。

## 兼容性

同 package 内方法名与签名保持不变。HTTP handler、测试和其他调用点无需调整。

## 回滚方案

如果验证失败，将两个方法移回 `documents.go` 并删除 `documents_revision_actions.go`。

## 验证方案

- `rg -n "RestoreDraftToRevision|ForkDraftFromRevision" pkg/api/doccreation/documents*.go pkg/api/doccreation/handler_documents.go`
- `gofmt -w pkg/api/doccreation/documents.go pkg/api/doccreation/documents_revision_actions.go`
- `wc -l pkg/api/doccreation/documents.go pkg/api/doccreation/documents_revision_actions.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
