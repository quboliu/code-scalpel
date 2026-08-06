# 现状

## 已有地基

- ADR 0019 已明确选择：保留各资产独立表，通过 `pkg/assets` 收敛 owner / visibility / publish / fork 语义。
- `pkg/assets` 已有：
  - `Scope`：统一 owner/public/visible 查询谓词。
  - `PublishPointer`：版本化发布指针骨架。
  - `ForkGuard`：fork 幂等/活跃副本检查。

## Market 当前问题

- `pkg/api/market/service.go` 中 `ListAssets` 对 diagram/doc/codeset/skill/diagram_paradigm 各写一段 if。
- `pkg/api/market/dto.go` 中 `marketAssetActions` / `marketAssetCapabilities` 按 kind 推断商业动作。
- 这导致 Market、Composer、Studio 后续都会倾向复制同一套资产动作判断，缺少 locality。

## 约束

- 第一版不把数据库查询移到 `pkg/assets`，避免 `pkg/assets` 直接依赖 Market filter/repository。
- 查询 adapter 可以先留在 Market，但必须通过注册表遍历，主流程不再知道五类资产的细节。
