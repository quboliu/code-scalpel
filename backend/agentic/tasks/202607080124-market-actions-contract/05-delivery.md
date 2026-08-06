# 交付

## 后端变更

- `pkg/api/market/dto.go`
  - 新增 `AssetAction` 与 `AssetCapability` 枚举。
  - `AssetResponse` 新增 `actions` 与 `capabilities` 数组。
  - `toAssetResponse` 统一从资产类型映射动作与能力。
- `pkg/api/market/service_test.go`
  - 增加 doc、codeset、diagram_paradigm 的动作/能力契约断言。

## 后续

前端必须以 `actions` 控制按钮可见性，以 runtime adapter 执行具体动作。
