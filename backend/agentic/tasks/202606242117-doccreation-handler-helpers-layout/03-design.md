# 方案设计

## 候选方案

### 方案 A：保持现状

不改动文件布局。优点是零风险；缺点是 `handler.go` 的职责仍不纯，后续定位路由入口与 HTTP helper 都要混读同一文件。

### 方案 B：拆出 `handler_helpers.go`

新增 `pkg/api/doccreation/handler_helpers.go`，移动 `currentUserID`、`parseIDParam`、`writeServiceError` 及其 imports。`handler.go` 仅保留 `gin` import、`Handler`、`NewHandler`、`RegisterRoutes`。

### 方案 C：按 helper 类型继续细拆

拆成 `handler_auth.go`、`handler_params.go`、`handler_errors.go`。优点是粒度更细；缺点是当前 helper 总量很小，过度切分会让读取路径变碎。

## 最终方案

采用方案 B。

理由：

- 文件粒度与现有 `handler_documents.go`、`handler_plans.go` 等拆分风格一致。
- 保留 helper 的 package 内未导出 interface，不制造新的外部 seam。
- 将路由入口与 HTTP helper implementation 分开，改善 locality。

## 实施切片

1. 新增 `handler_helpers.go`。
2. 从 `handler.go` 移出三个 helper。
3. 清理 `handler.go` imports。
4. 运行 gofmt、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/handler_helpers.go`
- 修改文件：`pkg/api/doccreation/handler.go`

## 接口 / 数据结构变更

无。

## 兼容性

HTTP 路由、请求、响应和错误码保持不变。

## 回滚方案

如验证失败，可将 helper 放回 `handler.go` 并删除 `handler_helpers.go`。因为没有接口和数据变更，回滚风险低。

## 验证方案

- `gofmt -w pkg/api/doccreation/handler.go pkg/api/doccreation/handler_helpers.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
