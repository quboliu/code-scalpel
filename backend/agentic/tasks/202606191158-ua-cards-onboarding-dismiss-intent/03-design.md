# 03 方案设计

## 文档信息

- Task ID: 202606191158-ua-cards-onboarding-dismiss-intent
- 需求标题: Cards Onboarding 关闭意图对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 对齐 UA 原生 `onDismiss(remember)` 语义。
- 保持旧 dismissed 用户、手动 reopen、step 持久化行为兼容。
- 测试覆盖所有关闭入口。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | overlay `onDismiss(remember)`，hook 提供 `closeOnboarding` 与 `dismissOnboarding` | 与 UA 一致，语义清晰 | 需要更新调用点和测试 | 是 |
| B | overlay 内部直接写 storage | 改动集中 | 破坏状态所有权，不符合当前架构 | 否 |
| C | 继续所有关闭都持久化 | 无改动 | 不符合 UA 原生 | 否 |

## 3. 最终方案

- `CardsOnboardingOverlay` props 改为 `onDismiss(remember: boolean)`。
- Escape、背景、右上角 X 调用 `onDismiss(false)`。
- 不再显示、完成调用 `onDismiss(true)`。
- `useCardsOnboarding` 增加 `closeOnboarding`，只隐藏不写 dismissed；`dismissOnboarding` 保持持久写入。
- `CardsGraphView` 将 remember 映射到对应 hook 方法。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 关闭意图类型化 | AFK | — | 1, 2, 3 | TypeScript + focused test |
| S-2 | 真实行为验证 | AFK | S-1 | 1, 2 | 组件测试和构建 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Onboarding 关闭语义 | 引入 remember 布尔值 |
| 接口 | 组件内部 props | 不影响后端接口 |
| 配置 | 无 | 无 |
| 文档 | 任务文档 | 记录闭环 |

## 6. 接口 / 数据结构 / 配置变更

- 后端接口: 无。
- 前端组件 props: `CardsOnboardingOverlay.onDismiss` 从 `() => void` 改为 `(remember: boolean) => void`。
- localStorage key: 保持不变。

## 7. 兼容性影响

- 已 dismissed 用户继续不自动弹出。
- 临时关闭行为会更接近 UA：当前 session 关闭，刷新后可再次显示。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 调用方未处理 remember | 所有关闭入口失效或行为错误 | 类型检查强制发现 | focused test |

## 9. 回滚方案

1. 回退本任务 commit。
2. 重新运行 onboarding focused test。
3. 如已部署，重新部署前端。

## 10. 验证方案

- `npm run test -- src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx`
- `npm run build`
- 与后续 Cards 切片统一部署 3000。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 onboarding 状态语义。
- 需补充事项: 无。
