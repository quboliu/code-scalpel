# 方案设计

## 候选方案

### 方案 A：保持现状

继续把 Bucket collection implementation 放在 `documents.go`。优点是零改动；缺点是 `documents.go` 继续混合存储桶初始化与 Document CRUD。

### 方案 B：拆出 Bucket collection 文件

新增 `documents_bucket_collection.go`，移动导出常量和 ensure collection helper。优点是职责清楚、风险低，并且文件命名使用 CONTEXT canonical 语义；缺点是旧函数名仍含 Draft 词，但这是兼容要求。

### 方案 C：重命名为 Bucket API

将 `CreationDraftsCollectionSlug` / `EnsureCreationDraftsCollection` 重命名为 Bucket 术语。优点是命名更一致；缺点是会破坏历史调用和测试，且属于更大范围 Interface 变更。

## 最终方案

采用方案 B。

理由：

- 保持现有 Interface 和行为不变。
- 文件名对齐 Bucket 领域语义。
- 不触碰 P 级统一资产模型。
- 可以继续缩小 `documents.go`，为后续判断 CRUD duplication 做准备。

## 实施切片

1. 新增 `pkg/api/doccreation/documents_bucket_collection.go`。
2. 从 `documents.go` 移动：
   - `CreationDraftsCollectionSlug`
   - `EnsureCreationDraftsCollection`
   - `ensureCreationDraftsCollection`
3. 调整 imports：新文件需要 `errors`、`uuid`、`gorm`、`models`、`assets`；`documents.go` 移除不再使用的 `errors` 与 `assets`。
4. 运行定位检查、gofmt、测试、构建和空白检查。

## 变更点

- 新增文件：`pkg/api/doccreation/documents_bucket_collection.go`
- 修改文件：`pkg/api/doccreation/documents.go`

## 接口 / 数据结构变更

无。

## 兼容性

`CreationDraftsCollectionSlug` 仍导出，仍指向 `models.CreationDraftsCollectionSlug`。`EnsureCreationDraftsCollection` 和 `ensureCreationDraftsCollection` 签名不变。

## 回滚方案

如果验证失败，将常量和 helper 移回 `documents.go` 并删除 `documents_bucket_collection.go`。

## 验证方案

- `rg -n "CreationDraftsCollectionSlug|EnsureCreationDraftsCollection|ensureCreationDraftsCollection" pkg/api/doccreation/*.go pkg/api/doccollection/service.go internal/models/system_collections.go`
- `gofmt -w pkg/api/doccreation/documents.go pkg/api/doccreation/documents_bucket_collection.go`
- `wc -l pkg/api/doccreation/documents.go pkg/api/doccreation/documents_bucket_collection.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
