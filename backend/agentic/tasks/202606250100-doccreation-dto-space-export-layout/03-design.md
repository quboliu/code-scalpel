# 方案设计：集中 Export to Space DTO Module

## 候选方案

### 方案 A：只移动 response 类型

只从 `dto_responses.go` 拆出 PublishedSpace response。

- 优点：改动较小。
- 缺点：request 和 mapper 仍分散，Locality 提升有限。

### 方案 B：移动完整 Export to Space 协议分组

新增 `dto_space_export.go`，集中：

- `PublishDraftRequest`
- `PublishDraftResponse`
- `PublishedSpaceItemResponse`
- `PublishedSpaceRevisionResponse`
- `toPublishedSpaceItemResponse`
- `toPublishedSpaceRevisionResponse`

### 方案 C：顺手重命名历史标识符

把 `PublishDraft*` 代码标识符改为 `ExportToSpace*`。

- 优点：命名更贴近 canonical 语义。
- 缺点：会扩大改动面，牵动 handler/service/test；本轮目标是低风险布局切片。

## 最终方案

采用方案 B。历史标识符保留，文档中使用 Export to Space 解释语义。

## Module / Interface / Adapter 说明

- `dto_space_export.go` 是 Export to Space 协议 Module。
- Interface 是 request / response 类型、mapper 函数名和 JSON tag。
- Implementation 是 ProjectSpace item / revision 到 response 的字段映射、metadata / content_meta fallback 和时间 / UUID 格式化复用。
- 本轮不涉及 Adapter，也不新增 seam。
- 预期 Leverage：handler、service、测试继续使用原符号。
- 预期 Locality：Export to Space 协议变化集中在一个文件。

## 实施切片

1. 创建任务文档。
2. 新增 `dto_space_export.go`，迁移 Export to Space request、response 和 mapper。
3. 从 `dto.go`、`dto_requests.go`、`dto_responses.go` 删除已迁移定义。
4. 运行 gofmt、符号分布检查、测试和构建。
5. 补齐验证与交付文档，提交并推送。

## 兼容性

- 包名不变，迁移的符号仍在 `doccreation` 包内。
- JSON tag 不变。
- Handler、service、测试无需改调用点。

## 回滚方案

本切片为纯布局重构，可直接 revert commit。由于不改 schema、路由或业务语义，无数据回滚需求。

## 验证方案

- `gofmt -w pkg/api/doccreation/dto.go pkg/api/doccreation/dto_requests.go pkg/api/doccreation/dto_responses.go pkg/api/doccreation/dto_space_export.go`
- `rg -n "PublishDraftRequest|PublishDraftResponse|PublishedSpaceItemResponse|PublishedSpaceRevisionResponse|toPublishedSpaceItemResponse|toPublishedSpaceRevisionResponse|PublishDraftToSpace" pkg/api/doccreation`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
