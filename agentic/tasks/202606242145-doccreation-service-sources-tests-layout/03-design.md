# 方案设计

## 候选方案

### 方案 A：保持现状

不拆源 Document 测试。优点是零改动；缺点是 `service_test.go` 继续混杂源 Document 选择器测试与其他业务簇。

### 方案 B：移动测试和专用 seed helper

新增 `service_sources_test.go`，移动 `TestListSourceDocumentsUsesAllReadableCollections`、`seedSourceDocumentCollection`、`seedSourceDocument`。

### 方案 C：只移动测试，helper 留原文件

优点是移动更少；缺点是测试和它的专用 fixture 分离，locality 变差。

## 最终方案

采用方案 B。

理由：

- seed helper 只服务源 Document 测试，和测试一起移动更清晰。
- 对生产代码无影响。
- 与已有 `service_dlp_test.go`、`service_web_test.go` 拆分风格一致。

## 实施切片

1. 新增 `pkg/api/doccreation/service_sources_test.go`。
2. 移动源 Document 测试与两个专用 helper。
3. 添加最小 imports：`reflect`、`testing`、`time`、`uuid`、`gorm`、`models`。
4. 运行 gofmt、定位检查、测试、构建和 diff 检查。

## 变更点

- 新增文件：`pkg/api/doccreation/service_sources_test.go`
- 修改文件：`pkg/api/doccreation/service_test.go`

## 接口 / 数据结构变更

无。

## 兼容性

测试函数名保持不变，Go test 发现与执行行为保持不变。

## 回滚方案

如验证失败，将测试和 helper 放回 `service_test.go` 并删除 `service_sources_test.go`。

## 验证方案

- `rg -n "ListSourceDocuments|seedSourceDocument" pkg/api/doccreation/*test.go`
- `gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_sources_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
