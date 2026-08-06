# 现状分析

## 当前实现位置

- `pkg/api/studio/service.go`
  - imports `pkg/api/diagramset`、`pkg/api/doccollection`、`pkg/api/label`。
  - `Service` 字段为 `*diagramset.Service`、`*doccollection.Service`、`*label.Service`。
  - `ListAssets` 直接构造 `diagramset.StudioListFilter` 和 `doccollection.StudioDocumentListFilter`。
  - label 不存在时直接判断 `label.ErrLabelNotFound`。
  - `decorateLabels` 直接传 `label.AssetTypeDiagram` / `label.AssetTypeDoc`。
- `pkg/api/router.go`
  - 构造 `studioapi.NewService(diagramSetService, docCollectionService, labelService)`。
- `pkg/api/studio/handler_test.go`
  - 集成测试用真实三套 service 装配 Studio，覆盖 owner scope、搜索、分页、状态过滤、标签等。

## 关键路径

1. handler 解析 `/studio/assets` query。
2. service 解析 label filter 为 diagram/document id sets。
3. service 分别调用 diagramset / doccollection owner-scoped 查询。
4. service 合并、排序、分页。
5. service 按页内 asset id 查询 labels 并装饰结果。

## 已知问题

- Studio service interface 太宽，constructor 暴露三个 concrete module。
- Studio 聚合逻辑和具体 provider filter 类型混在一起，降低 locality。
- label not-found 语义散落在 service 中，未来 label backend 变化会牵动 Studio 聚合逻辑。

## 上下游影响

- 上游：router service wiring。
- 下游：`GET /studio/assets`。
- diagramset/doccollection/label：真实 implementation 不变，只通过 adapter 被 Studio 使用。

## 可保留点

- handler 解析和 response shape 暂不改。
- `diagramToAsset` / `documentToAsset` 仍使用 model 类型做聚合转换。
- 现有 DB 集成测试继续作为行为回归。
