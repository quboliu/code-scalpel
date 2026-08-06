# 交付

## 变更摘要

- 新增 `pkg/assets` 内的 `Descriptor` 与 `Registry`，集中表达资产 kind、商业动作和能力。
- `market.AssetType`、`AssetAction`、`AssetCapability` 改为桥接 `pkg/assets` 词表，保持 JSON 合同不变。
- Market 主聚合流程改为遍历注册的 `assetLister`，新增资产 kind 时不再需要改主流程。
- Market 响应通过 `Service.ToAssetResponse` 读取注入的 `assets.Registry`，让资产语义成为可测试 seam。
- Registry 规范化空 slice，避免无 capability 的资产把 `capabilities` 编成 JSON `null`。

## 非目标

- 本次不迁移 Composer / Studio。
- 本次不移动 Market Repository 查询实现。
- 本次不补 `diagram_paradigm` 真实部署 fixture；该 gap 继续由后续数据任务处理。

## 下一步

推荐进入 TODO-011：把 fork/reference/install/publish 迁入统一动作 Module。TODO-010 已经提供动作/能力词表和 Registry seam，TODO-011 可以把执行策略从 Market/Studio/Composer 的调用点继续收拢。
