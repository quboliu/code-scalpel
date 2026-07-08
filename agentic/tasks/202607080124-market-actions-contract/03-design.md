# 设计

## 接口

- `MarketAsset.actions`：后端允许 UI 暴露的动作。
- `MarketAsset.capabilities`：资产能力标签。
- `hasMarketAssetAction(asset, action)`：前端唯一动作判断 helper，内部用 `Array.isArray`，对旧响应 fail closed。

## UI 策略

Quick-look 按钮显示条件：

- `fork`：`runtime.fork` 存在，并且 `actions` 包含 `fork`。
- `borrow`：`runtime.borrow` 存在，并且 `actions` 包含 `borrow`。

执行路径同样检查 `actions`，防止绕过 UI 直接调用 handler。

## 测试策略

- 组件测试锁定“runtime 存在但后端未允许时不显示按钮”。
- 商业 e2e 检查真实响应中的 `diagram_paradigm.actions/capabilities`，再验证按钮。
