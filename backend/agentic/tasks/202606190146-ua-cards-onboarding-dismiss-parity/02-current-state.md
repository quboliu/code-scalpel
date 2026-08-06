# 02 现状分析

## 文档信息

- Task ID: 202606190146-ua-cards-onboarding-dismiss-parity
- 需求标题: 对齐 Cards 视图 onboarding / guided overlay 的 UA 关闭持久化行为
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- 关键 hook: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsOnboarding.ts`
- 关键组件: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsOnboardingOverlay.tsx`
- 文案位置: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
- 样式位置: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `useCardsOnboarding.ts` | 控制自动展示、手动打开、关闭与 localStorage 读写 | 是 |
| `CardsOnboardingOverlay.tsx` | 渲染 onboarding 步骤、按钮、Esc 与遮罩点击关闭 | 是 |
| `locales.ts` | onboarding 按钮文案 | 是 |
| `ua-cards-onboarding-dismiss-parity.test.tsx` | 回归测试 | 是 |
| `CardsGraphView.tsx` | 只负责把 hook 和 overlay 接到 dashboard overlay 插槽 | 尽量不改 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户进入 /codesets/[id]/graph?view=cards
  -> CardsGraphView 调用 useCardsOnboarding()
  -> useEffect 读取 localStorage: ua-cards-onboarding-dismissed
  -> showOnboarding 为 true 时渲染 CardsOnboardingOverlay
  -> overlay 调用 dismissOnboarding(remember)
```

### 2.2 关键调用说明

- `useCardsOnboarding` 首次挂载时，如果 `ua-cards-onboarding-dismissed !== '1'`，就设置 `showOnboarding=true`。
- `dismissOnboarding(true)` 会写入 `ua-cards-onboarding-dismissed=1` 并隐藏 overlay。
- `dismissOnboarding(false)` 只隐藏当前 React 状态，不写持久化。
- `CardsOnboardingOverlay` 的“不再显示”和最后一步“完成”走 `onDismiss(true)`。
- `Esc` 与点击遮罩走 `onDismiss(false)`。

## 3. 当前实现机制

### 3.1 功能行为

- 无关闭记录的新用户会自动看到 onboarding。
- 用户点“不再显示”或完成引导后，后续挂载不再自动展示。
- 用户按 Esc 或点遮罩只关闭当前 overlay，刷新或重新进入后会再次自动展示。
- 步骤索引 `stepIndex` 是 overlay 内部 state，不持久化。

### 3.2 关键逻辑

- localStorage key 目前硬编码为 `ua-cards-onboarding-dismissed`。
- hook 暴露 `showOnboarding`、`openOnboarding`、`dismissOnboarding`。
- overlay 只接收 `locale` 与 `onDismiss`，不接收外部步骤状态。

### 3.3 已有保护/约束

- hook 在 SSR 下通过 `typeof window === 'undefined'` 避免直接访问 localStorage。
- 帮助面板可以调用 `openOnboarding()` 手动打开引导。
- 现有 `CardsGraphView` overlay 插槽可承载 onboarding，不需要改主体布局。

## 4. 已知问题

- 关闭路径语义不一致：Esc/遮罩点击不会持久关闭，导致真实用户认为“已经关掉”后仍反复看到遮罩。
- 步骤状态不持久：点“下一步”后关闭，再打开会回到第一步。
- localStorage 读写没有 try/catch，受限浏览器环境可能抛错。
- 当前没有专门覆盖 onboarding 持久化行为的测试。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards onboarding hook/overlay/locale/test。

### 5.2 相关接口

- 无后端接口。

### 5.3 相关配置

- 无配置。

### 5.4 相关表结构 / 存储结构

- 浏览器 localStorage:
  - `ua-cards-onboarding-dismissed`: 旧 key，值为 `1` 时表示自动引导已关闭。
  - 步骤持久化需要新增前端本地 key。

## 6. 上下游影响

### 6.1 上游依赖

- CardsGraphView 提供 locale 并决定何时渲染 overlay。
- Help overlay 可以主动启动 onboarding。

### 6.2 下游影响

- onboarding 关闭后不应影响 Cards 主画布、侧边栏、搜索、帮助面板或 guided tour 高亮。
- localStorage 兼容旧 dismissed key，避免已关闭用户被重新打扰。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 关闭路径与步骤状态没有形成稳定持久化契约。
- 后续设计重点: 在 onboarding hook/overlay 层收敛状态契约，保留旧 key 兼容与手动打开能力。
