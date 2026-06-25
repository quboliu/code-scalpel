# 方案设计：集中 Plan 核心 DTO Module

## 候选方案

### 方案 A：只移动 request / response

只把 Plan / Proposal / Preset 类型从 `dto_requests.go`、`dto_responses.go` 移到新文件。

- 优点：改动小。
- 缺点：mapper 仍留在 `dto.go`，Interface 与 Implementation 分离，Locality 提升不完整。

### 方案 B：移动完整 Plan / Proposal / Preset 协议分组

新增 `dto_plan.go`，集中：

- `CreatePlanRequest`
- `UpdatePlanRequest`
- `CreatePresetRequest`
- `UsePresetRequest`
- `DocumentChangeProposalResponse`
- `DocCreationPresetResponse`
- `ListPresetsResponse`
- `UsePresetResponse`
- `ListProposalsResponse`
- `DocCreationPlanResponse`
- `GeneratePlanResponse`
- `ApplyProposalResponse`
- `toProposalResponse`
- `toPlanResponse`
- `toPresetResponse`

### 方案 C：同时迁移 `templateVersionRecord` 和 helper

把 `templateVersionRecord`、`rawOrDefault`、`uuidString`、`formatTime`、`timeString` 也从 `dto.go` 拆走。

- 优点：`dto.go` 可进一步瘦身。
- 缺点：`templateVersionRecord` 跨写作范式、generation、evidence、proposal render、模板查询使用；本轮混入它会扩大理解面。

## 最终方案

采用方案 B。它把 Plan / Proposal / Preset 协议 Interface 与 mapper Implementation 放进同一 Module，同时不触碰模板查询记录和通用 helper。

## Module / Interface / Adapter 说明

- `dto_plan.go` 是 Plan 核心协议 Module。
- Interface 是 request / response 类型、mapper 函数名、JSON tag、binding tag，以及字段注释承载的 Composer 兼容约束。
- Implementation 是 models 到 response 的字段映射，以及 JSON fallback、UUID / 时间格式化 helper 调用。
- 本轮不新增 Adapter，也不改变 seam。
- 预期 Leverage：handler、service、测试继续使用原符号。
- 预期 Locality：Plan / Proposal / Preset 协议变化集中在一个文件。

## 实施切片

1. 创建任务文档。
2. 新增 `dto_plan.go`，迁移 Plan / Proposal / Preset request、response 和 mapper。
3. 删除迁移后空壳 `dto_requests.go`。
4. 从 `dto_responses.go` 删除主闭环 response，仅保留 `ErrorResponse`。
5. 从 `dto.go` 删除已迁移 mapper，保留 `templateVersionRecord` 与 helper。
6. 运行 gofmt、符号分布检查、测试和构建。
7. 补齐验证与交付文档，提交并推送。

## 兼容性

- 包名不变，迁移的符号仍在 `doccreation` 包内。
- JSON tag 和 binding tag 不变。
- Handler、service、测试无需改调用点。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、路由或业务语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_plan.go`
- `rg -n "CreatePlanRequest|UpdatePlanRequest|CreatePresetRequest|UsePresetRequest|DocumentChangeProposalResponse|DocCreationPresetResponse|ListPresetsResponse|UsePresetResponse|ListProposalsResponse|DocCreationPlanResponse|GeneratePlanResponse|ApplyProposalResponse|toProposalResponse|toPlanResponse|toPresetResponse" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
