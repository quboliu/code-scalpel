# 方案设计

## 文档信息

- Task ID: 202605221354-remove-duplicate-quick-nav
- 日期: 2026-05-22

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 保留 Quick Navigation | 无改动风险 | 重复问题不解决 | 放弃 |
| B | 删除 Quick Navigation，并新增下一步引导 | 能保留概览页引导能力 | 用户明确表示不需要 | 放弃 |
| C | 只删除 Quick Navigation，不新增替代区块 | 完全符合用户意见，改动小，风险低 | 新手引导能力不增强 | 采用 |

## 最终方案

采用方案 C：

- 删除 `page.tsx` 中的 `QuickLink` 组件。
- 删除 “Quick Navigation / 快速导航” 区块。
- 清理因此不再使用的 import：
  - `FileCode2`
  - `GitBranch`
  - `MessageSquare`
  - `Flame`
  - `ArrowRight`
- 保留仍被其它区域使用的 import：
  - `Library`
  - `Link`
  - `hasAnalysis`

## 变更点清单

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
  - 删除重复导航 UI。
  - 删除本地 `QuickLink` 组件。
  - 清理 unused imports。

## 接口、数据结构、配置变更

- 无接口变更。
- 无数据结构变更。
- 无配置变更。

## 兼容性影响

- 顶部 tabs 保持原样，用户仍可进入所有功能页。
- 概览页少一个重复导航区块，Profile Card 会自然上移。
- 不影响 Profile Card、Timeline、上传、分析按钮等其它操作。

## 回滚方案

- 回滚 `page.tsx` 中删除的 `QuickLink` 组件和 Quick Navigation 区块。
- 因无数据变更，回滚只涉及前端代码。

## 验证方案

- 运行前端构建：`npm run build`。
- 浏览器打开目标页：
  - 确认 “快速导航 / Quick Navigation” 不存在。
  - 确认顶部 tabs 仍存在并可点击。
  - 确认 Profile Card 和 Timeline 显示位置自然。

## 实施委托

按用户要求，具体代码实施委托给 subagent 的 spark 模型。当前代理负责：

- 提供明确文件范围和改动目标。
- 审核 subagent 改动。
- 执行验证、部署和闭环。
