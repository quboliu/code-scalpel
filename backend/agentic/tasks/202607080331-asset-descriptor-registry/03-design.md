# 设计

## Module 形状

新增 `pkg/assets/descriptor.go`：

- `Kind`：统一资产类型词表。
- `Action`：`view/fork/reference/install/run/borrow/report`。
- `Capability`：`versioned/publishable/runnable/referenceable/installable/has_published_snapshot`。
- `Descriptor`：一个资产类型的稳定商业描述。
- `Registry`：按 kind 查询 descriptor；缺失 kind fail-closed 为 `view` + 空能力。

## Market 接入

- `market.AssetType` / `AssetAction` / `AssetCapability` 改为 `pkg/assets` 类型别名，保持 JSON 和 OpenAPI 不变。
- `Service` 持有 `*assets.Registry`。
- `toAssetResponse` 从 `Service` 方法读取 descriptor，而不是调用 Market 私有 kind switch。
- Market 新增内部 `assetLister` 注册项：每个注册项持有 kind 与 list adapter。
- `ListAssets` 主流程遍历 `defaultAssetListers()`，不再写五段 if。

## 暂不做

- 不把 `Repository` 移出 Market。
- 不迁移 Composer / Studio。
- 不改数据库结构。
- 不新增 public `diagram_paradigm` seed；真实部署 fixture gap 作为后续数据任务处理。
