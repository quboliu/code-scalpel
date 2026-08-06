# 02 现状分析

## 文档信息

- Task ID: 202606191158-ua-cards-onboarding-dismiss-intent
- 需求标题: Cards Onboarding 关闭意图对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsOnboardingOverlay.tsx` | onboarding 弹层与按钮 | 是 |
| `useCardsOnboarding.ts` | 显示状态、step、dismissed localStorage | 是 |
| `CardsGraphView.tsx` | 连接 overlay 与 hook | 是 |
| `ua-cards-onboarding-dismiss-parity.test.tsx` | 当前 parity 测试 | 是 |

## 2. 当前数据流 / 调用链

```text
CardsGraphView
  -> useCardsOnboarding()
  -> CardsOnboardingOverlay(onDismiss=dismissOnboarding)
  -> 任意关闭入口调用 onDismiss()
  -> dismissOnboarding 永久写入 dismissed=1
```

## 3. 当前实现机制

- hook 初始化时，如果 `ua-cards-onboarding-dismissed !== 1`，则显示 overlay。
- `dismissOnboarding` 总是写 localStorage dismissed。
- overlay 的 Escape、背景、X、不再显示、完成都调用同一个 `onDismiss()`。

## 4. 已知问题

- 当前实现无法表达 UA 原生的临时关闭。
- 测试目前把 Escape / 背景 / X 也断言为持久 dismiss，与 UA 最新源码不一致。

## 5. 上下游影响

- 上游: UA 源码 `OnboardingOverlay` 使用 `onDismiss(true|false)`。
- 下游: CardsGraphView 需要按 remember 布尔值选择临时关闭或持久关闭。

## 6. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 关闭意图没有进入父级状态管理。
- 后续设计重点: 引入 `closeOnboarding` 与 `dismissOnboarding` 两种语义。
