# 方案设计

## 候选方案

### 方案 A：保持现状

继续让 `handler_paradigms.go` 承载所有写作范式 handler。

优点：零改动。

缺点：蒸馏、生命周期、发布状态三个不同 Implementation 原因继续混在一个文件里，locality 差；后续维护 prompt、发布快照或范式管理时查找成本高。

### 方案 B：按蒸馏与发布拆出 handler

新增：

- `handler_paradigm_distill.go`：`DistillParadigm`、`ParadigmTurn`
- `handler_paradigm_publish.go`：`PublishParadigm`、`UnpublishParadigm`

保留 `handler_paradigms.go` 承载范式生命周期 handler。

优点：文件布局与现有 service Implementation 归属一致；变更小，不改变 Interface；提升 locality。

缺点：仍保留历史 route `/distill` 和 `/paradigm-turn`，但这是既有 external Interface，本轮不处理命名。

## 最终方案

采用方案 B。

本轮只移动 handler Implementation，不新增 seam，不改变 Adapter，不改 DTO 或 service。`Handler` 的 method Interface 不变，route registration 不变。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_paradigm_distill.go`，移动 `DistillParadigm`、`ParadigmTurn`。
3. 新增 `handler_paradigm_publish.go`，移动 `PublishParadigm`、`UnpublishParadigm`。
4. 清理 `handler_paradigms.go` import，只保留生命周期所需依赖。
5. 运行 `gofmt`。
6. 用 `rg` 检查 handler 分布和 route registration。
7. 运行测试、构建和 diff 检查。
8. 补齐验证与交付文档，提交并推送。

## 变更点

- 新增：`pkg/api/doccreation/handler_paradigm_distill.go`
- 新增：`pkg/api/doccreation/handler_paradigm_publish.go`
- 修改：`pkg/api/doccreation/handler_paradigms.go`

## 接口与数据结构变更

无。

## 兼容性

兼容。Go package 内同一个 receiver 的 method 可跨文件定义。HTTP route、method 名、request / response DTO、service method 和错误处理均保持不变。

## 回滚方案

如验证失败，将四个 handler 放回 `handler_paradigms.go`，删除两个新增文件，重新运行验证。

## 验证方案

- `rg -n "func \\(h \\*Handler\\) (DistillParadigm|ParadigmTurn|PublishParadigm|UnpublishParadigm|ListParadigms|GetParadigm|ListParadigmDocuments|CreateParadigm|CreateParadigmVersion|SetParadigmDefaultVersion|ArchiveParadigm)" pkg/api/doccreation/handler*.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
