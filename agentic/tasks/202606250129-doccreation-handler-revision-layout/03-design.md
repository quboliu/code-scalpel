# 方案设计：集中 Document Revision handler Module

## 候选方案

### 方案 A：不移动 Revision handler

保持 `handler_documents.go` 现状。

- 优点：零改动。
- 缺点：Document CRUD、Revision、Export to Space 继续混在一起。

### 方案 B：只移动 Revision handler

新增 `handler_revisions.go`，迁移：

- `ListDraftRevisions`
- `ListRevisions`
- `RecoverDraft`
- `ForkDraft`

### 方案 C：同时移动 Export to Space handler

把 `PublishDraft` 也一起移出。

- 优点：`handler_documents.go` 更瘦。
- 缺点：Export to Space 是独立语义，本轮混入会扩大切片。

## 最终方案

采用方案 B。它把 Revision 的 HTTP Interface Implementation 集中到一个文件，同时保持 `PublishDraft` 留给后续 Export to Space 切片。

## Module / Interface / Adapter 说明

- `handler_revisions.go` 是 Document Revision handler Module。
- Interface 是 handler 方法名、route 注册引用、HTTP 状态码、request / response JSON contract。
- Implementation 是 request binding、revision id parse、service 调用、response mapper 和错误处理。
- 本轮不新增 Adapter，也不改变 seam。
- 预期 Leverage：route 注册和客户端不变，维护者可按文件名定位 Revision handler。
- 预期 Locality：Revision handler 与 Revision service 文件在概念上对齐。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_revisions.go`，迁移四个 Revision handler。
3. 从 `handler_documents.go` 删除已迁移 handler。
4. 运行 gofmt、符号分布检查、测试和构建。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- handler 方法名不变。
- route 注册不变。
- JSON request / response contract 不变。
- service 调用不变。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、路由或业务语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/handler_documents.go pkg/api/doccreation/handler_revisions.go`
- `rg -n "ListDraftRevisions|ListRevisions|RecoverDraft|ForkDraft" pkg/api/doccreation/handler*.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
