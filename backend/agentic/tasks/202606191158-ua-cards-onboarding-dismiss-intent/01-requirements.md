# 01 需求分析

## 文档信息

- Task ID: 202606191158-ua-cards-onboarding-dismiss-intent
- 需求标题: Cards Onboarding 关闭意图对齐 UA
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: Cards 视图全量对标 Understand Anything

## 1. 需求背景

Cards 视图正在完整接入 UA 原生交互。UA OnboardingOverlay 将关闭分为临时关闭和永久跳过：Escape / 背景点击只关闭当前弹层，不写入 dismissed；Skip / Finish 才持久化。

## 2. 目标与非目标

### 2.1 目标

- `CardsOnboardingOverlay` 能区分关闭意图。
- Escape、背景点击、右上角关闭只临时关闭。
- 不再显示、完成持久化 dismissed。
- 保持手动重新打开 onboarding 的能力。

### 2.2 非目标

- 不重写 onboarding 样式。
- 不调整 onboarding 文案。
- 不改动 Cards 其它面板。

## 3. 用户故事

1. 作为首次进入 Cards 视图的用户，我希望按 Escape 或点背景只是暂时关闭，以便刷新后仍可继续看到引导。
2. 作为已经理解 Cards 的用户，我希望点击不再显示或完成后不再被引导遮挡，以便后续直接进入工作流。
3. 作为维护者，我希望关闭语义与 UA 原生一致，以便后续对标不出现状态分歧。

## 4. 输入与输出

- 输入: 用户点击关闭、背景、不再显示、完成，或按 Escape。
- 输出: UI 关闭；必要时写入 localStorage dismissed 标记。

## 5. 影响范围

- `CardsOnboardingOverlay`
- `useCardsOnboarding`
- `CardsGraphView`
- Onboarding parity tests

## 6. 约束条件

- 不新增依赖。
- localStorage 不可用时仍不能抛错。
- 已经 dismissed 的旧用户仍保持安静。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 临时关闭后刷新再次显示被误认为回归 | 用户预期变化 | 中 | 明确对齐 UA 原生语义，测试覆盖 remember=false |
| 父子组件签名变更遗漏 | 编译失败 | 低 | 类型检查与 focused test |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 临时关闭 | Escape / 背景 / X 不写 dismissed | 1 |
| AC-2 | 永久跳过 | 不再显示 / 完成写 dismissed | 2 |
| AC-3 | 兼容性 | 已 dismissed 用户不自动弹出，手动打开仍可用 | 3 |

## 9. 结论

- 是否进入现状分析: 是
- 需确认事项: 无
- 是否存在阻塞: 否
