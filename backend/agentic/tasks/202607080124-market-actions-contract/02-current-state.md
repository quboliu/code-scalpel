# 现状

## 后端

- `pkg/api/market/dto.go` 的 `AssetResponse` 只返回资产元数据，没有动作契约。
- `toAssetResponse` 只做字段映射，调用者无法从响应判断可执行操作。
- `pkg/api/market/service_test.go` 已覆盖 public 资产筛选、跨类型合并、owner_id、分页和 `diagram_paradigm` 过滤，但未锁定操作能力。

## 前端关联事实

- Market Quick-look 当前由前端 runtime adapter 决定 `fork/borrow` 按钮是否出现。
- 这个 seam 太浅：按钮策略散落在前端模块注册表，后端 Market 资产接口没有表达商业动作。
