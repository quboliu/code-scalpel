# 方案设计：集中写作范式 DTO Module

## 候选方案

### 方案 A：只移动 response 类型

只从 `dto_responses.go` 拆出范式 response。

- 优点：改动较小。
- 缺点：request 和 mapper 仍分散，Locality 提升不完整。

### 方案 B：移动完整写作范式协议分组

新增 `dto_paradigm.go`，集中 template / paradigm request、response 和 mapper，但保留 `templateVersionRecord` 在原处。

- 优点：协议 Interface 集中，调用点不变。
- 缺点：新文件较长，但它承载的是一个完整领域协议分组。

### 方案 C：连同 `templateVersionRecord` 一起移动

把 `templateVersionRecord` 也搬进新文件。

- 优点：template 相关名字看似更集中。
- 缺点：该 record 被 Plan、evidence、references、proposal render 等内部流程共享，不是纯 DTO；搬入 DTO 文件会误导维护者。

## 最终方案

采用方案 B。它在不改变业务语义的前提下，让写作范式协议 Module 具备更好的 Locality。

## Module / Interface / Adapter 说明

- `dto_paradigm.go` 是写作范式协议 Module。
- Interface 是 request / response 类型、mapper 函数名、JSON tag 和 `paradigm.ParadigmDoc` 字段 contract。
- Implementation 是 models / record 到 response 的字段映射和 JSON fallback。
- 本轮不涉及 Adapter，也不新增 seam。
- 预期 Leverage：handler、service、测试继续使用原符号。
- 预期 Locality：范式协议变化集中在一个文件，通用 DTO 文件减少领域依赖。

## 实施切片

1. 创建任务文档。
2. 新增 `dto_paradigm.go`，迁移 request、response 和 mapper。
3. 从 `dto.go`、`dto_requests.go`、`dto_responses.go` 删除已迁移定义，并清理 imports。
4. 运行 gofmt、符号分布检查、测试和构建。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- 包名不变，迁移的符号仍在 `doccreation` 包内。
- JSON tag 不变。
- Handler、service、测试无需改调用点。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、路由或业务语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_paradigm.go`
- `rg -n "DistillParadigm|ParadigmTurn|CreateParadigm|DocumentTemplateResponse|TemplateVersionResponse|ParadigmVersionResponse|BoundParadigm" pkg/api/doccreation/dto*.go pkg/api/doccreation/handler_*.go pkg/api/doccreation/*paradigm*.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
