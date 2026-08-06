# 方案设计

## 候选方案

### 方案 A：只移动 DLP 公开方法

只把 `ScanDraftDLP` 和 `RedactDraftDLP` 移到新文件，其他类型和 helper 留在 `service.go`。

优点是移动范围最小；缺点是删除测试不理想：DLP 的 scanner interface、结果类型和持久化 helper 仍分散，locality 不完整。

### 方案 B：移动 DLP 类型、接口和执行持久化路径

把 DLP scanner interface、请求/结果类型、severity 常量、草稿扫描/脱敏方法、markdown 读取 helper、持久化 helper 和 severity 统计一起移到 `dlp.go`。

优点是 DLP module 的接口和实现集中，`dlp_adapter.go` 也能自然围绕这些类型工作。缺点是 `dlp.go` 需要依赖较多既有 Document helper，但这些是本来存在的内部协作，不需要新增 seam。

### 方案 C：同时合并 `dlp_adapter.go`

把 adapter 也合并进 `dlp.go`。

优点是文件更少；缺点是 adapter 已经是独立文件且有聚焦测试，合并会让 `dlp.go` 过长，也降低 adapter 与底层 `pkg/dlp` 的清晰度。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/dlp.go`。
2. 从 `service.go` 机械搬迁：
   - DLP scanner interface、请求/结果类型、finding 类型、severity 常量
   - `ScanDraftDLP`
   - `RedactDraftDLP`
   - `draftMarkdownForDLPWithDB`
   - `runAndPersistDLP`
   - `dlpSeverityCounts`
3. 保留 `WithDLPScanner`、`Service.dlpScanner` 和默认 scanner 初始化在 `service.go`，因为它们属于 `Service` 构造配置。
4. `gofmt` 后运行聚焦测试、相关包测试、server 构建和 diff 检查。

## 接口与数据结构

无变更。没有新增路由、DTO、模型字段或 migration。

## 兼容性

同 package 搬迁不影响调用方；`templates.go`、`web_search.go`、`dlp_adapter.go` 和测试继续调用同名符号。

## 回滚方案

如验证失败，删除 `dlp.go` 并把搬迁内容恢复到 `service.go` 原位置即可。由于无 schema 和接口变更，不涉及数据回滚。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/dlp.go`
- `rg` 确认 DLP 类型和方法落在 `dlp.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
