# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 新建单独 mobile smoke 脚本 | 桌面脚本零风险 | 重复认证、加载、console 收集逻辑 | 放弃 |
| B | 在现有脚本中按 viewport 宽度分支 | 复用认证和路由逻辑，门禁统一 | 脚本稍复杂 | 采用 |
| C | 只靠组件单测补覆盖 | 快 | 不是真实页面症状级验证 | 放弃 |

## 2. 最终方案

- 增加 `MOBILE_VIEWPORT_MAX_WIDTH = 767`。
- 根据 `config.viewport.width` 判断 profile。
- 桌面 profile 继续执行既有检查。
- 移动 profile 执行:
  - mobile shell 几何检查。
  - bottom nav 和三 pane 检查。
  - 搜索按钮打开搜索框并聚焦。
  - files/info tab 切换。
  - 抽屉打开并显示 controls。
  - 抽屉内切换 Knowledge 模式，关闭抽屉后检查 knowledge canvas 和节点选择。
  - 抽屉内打开 Path Finder，检查弹窗出现并可 `Escape` 关闭。

## 3. 实施切片

1. Selector 与 profile 分支。
2. 移动 shell / tabs / drawer 检查函数。
3. 移动 Knowledge 和 Path Finder 检查函数。
4. 同时跑桌面与移动 live smoke。

## 4. 变更点

- `scripts/verify-ua-cards-parity.cjs`
- `agentic/tasks/202606191236-ua-cards-mobile-live-smoke/*`

## 5. 接口/数据结构变更

- 无。

## 6. 兼容性

- 默认 `1500x920` 仍走桌面检查。
- 移动端只由 viewport 宽度触发，不新增 CLI 参数。

## 7. 回滚方案

- 回滚本任务提交即可恢复旧脚本。

## 8. 验证方案

- `node --check scripts/verify-ua-cards-parity.cjs`
- 默认桌面 live smoke。
- `CS_VIEWPORT=390x844` 移动 live smoke。
