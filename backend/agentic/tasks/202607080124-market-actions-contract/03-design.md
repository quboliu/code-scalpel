# 设计

## 接口

在 `AssetResponse` 增加：

- `actions: []AssetAction`
- `capabilities: []AssetCapability`

动作枚举：

- `view`
- `fork`
- `reference`
- `install`
- `run`
- `borrow`
- `report`

能力枚举：

- `versioned`
- `publishable`
- `runnable`
- `referenceable`
- `installable`
- `has_published_snapshot`

## 最小可兑现映射

- `codeset`：`actions=[view]`，`capabilities=[]`
- `skill`：`actions=[view]`，`capabilities=[]`
- `diagram`：`actions=[view,fork]`，`capabilities=[versioned,has_published_snapshot]`
- `doc`：`actions=[view,fork]`，`capabilities=[versioned,has_published_snapshot]`
- `diagram_paradigm`：`actions=[view,fork,borrow,reference]`，`capabilities=[versioned,referenceable,has_published_snapshot]`

## 取舍

`install/run/report/publishable/runnable/installable` 先进入枚举，但没有真实实现的资产实例不返回这些值。这样前端可以提前固定类型，但不会显示无法兑现的商业按钮。
