# Cards Workspace State 交付

## 变更

- 新增 `useCardsWorkspaceState`，集中 GraphView workspace UI 状态。
- GraphView 改为通过 workspace state Module 读取和更新 mobile chrome、focused node、function toggle、pending path reveal、runtime issues、layer container expansion/focus。
- 新增 hook 测试，覆盖默认值、toggle/clear、runtime issue 去重和 container focus 清理。

## 取舍

- 未引入 Zustand 或全局 store：当前只有一个 adapter，评审矩阵里的 store 升级条件尚未成立。
- container expansion 仍保留 setter 入口：自动展开、手动折叠和 viewport 逻辑仍在 GraphView 内保持局部性，避免为单一调用点制造过浅 seam。

## 风险

- 本切片移动状态入口但不改变状态语义；主要风险是 hook action 依赖遗漏，已通过 lint 与聚焦测试覆盖。
