# 方案设计

## 候选方案

### 方案 A：只把字段类型改成 interface，但 interface 仍使用外部 filter 类型

优点：改动最小。

缺点：Studio service 仍需要 import diagramset/doccollection/label 的 filter 和 enum，interface 不够深。

### 方案 B：Studio 拥有自己的 provider interface 和 filter，真实 service 通过 adapter 翻译

优点：Studio 的 interface 表达自己的聚合需求，真实 provider 细节集中在 adapter；未来换成 Studio catalog 读模型时，只需替换 adapter。

缺点：需要新增 adapter 文件，并更新 router / tests wiring。

## 最终方案

采用方案 B。

新增 Studio 内部 interface：

- `DiagramAssetLister`
- `DocumentAssetLister`
- `AssetLabelIndex`

新增 Studio filter：

- `AssetProviderFilter{Query, Status string; IDs []uuid.UUID}`

新增 adapter：

- `NewDiagramSetAssetLister(*diagramset.Service)`
- `NewDocumentAssetLister(*doccollection.Service)`
- `NewLabelAssetIndex(*label.Service)`

adapter 负责把 Studio filter 翻译成外部 module filter，并把 `label.ErrLabelNotFound` 翻译为 Studio 自己的 `ErrStudioLabelNotFound`。

## 实施切片

1. 在 `studio.Service` 中定义 provider interfaces 和 `ErrStudioLabelNotFound`。
2. 修改 `Service` 字段和 constructor。
3. 新增 `asset_adapters.go`，集中 import diagramset/doccollection/label。
4. 修改 service 使用 Studio 自己的 filter 和 label index 方法。
5. 修改 router 和 studio handler test wiring。
6. 补充一个 fake provider service-level 单元测试，证明 Studio 聚合逻辑可不装配三套 concrete service。

## 接口与数据结构变更

- Go 内部 `studio.NewService` 参数从 concrete service 改为 interface。
- HTTP route、query、response JSON 不变。
- 数据库 schema 不变。

## 兼容性

- router 仍使用原 diagramset/doccollection/label service，只是通过 adapter 注入。
- 现有 `/studio/assets` 行为由原 handler 集成测试保护。

## 回滚方案

- 删除 adapter 和新 interface。
- `studio.Service` 字段改回 concrete service。
- router/test wiring 改回直接传真实 service。

## 验证方案

- `go test -count=1 ./pkg/api/studio`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- 用 `rg` 确认 `pkg/api/studio/service.go` 不再 import diagramset/doccollection/label。
