# 02 现状分析

## 文档信息

- Task ID: 202606192254-ua-cards-onboarding-force-desktop
- 需求标题: 桌面端 UA Cards onboarding force query 与 storage key 兼容
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `CardsGraphView` 调用 `useCardsOnboarding(locale.onboarding.length)` 并在 desktop overlay slot 渲染 `CardsOnboardingOverlay`。
- 关键 hook: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsOnboarding.ts`。
- 关键页面: Cards 图谱桌面视图。
- 配置位置: 无。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/App.tsx` | UA desktop onboarding 参考行为 | 否，仅读取 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsOnboarding.ts` | Cards onboarding 显示、关闭、step localStorage | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsOnboardingOverlay.tsx` | overlay 关闭入口和 remember 语义 | 否，当前已符合本任务 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 桌面 overlay 调用点 | 预计不需要 |
| `web/app/src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx` | onboarding hook 与 overlay focused test | 是 |
| `web/app/src/__tests__/codesets/ua-cards-parity-smoke.test.tsx` | Cards smoke 使用 dismissed key 跳过 onboarding | 可能受 exported key 改名影响，需确认测试通过 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
CardsGraphView desktop render
  -> useCardsOnboarding(locale.onboarding.length)
  -> useEffect 读取 localStorage dismissed/step
  -> showOnboarding 为 true 时渲染 CardsOnboardingOverlay
  -> overlay onDismiss(remember)
  -> remember=true 调 dismissOnboarding，remember=false 调 closeOnboarding
```

### 2.2 关键调用说明

- `CardsGraphView` 当前只在 overlay slot 里渲染 onboarding，本任务不改移动端布局。
- `CardsOnboardingOverlay` 已区分 remember intent：Escape/backdrop/关闭为 `false`，跳过/完成为 `true`。
- `useCardsOnboarding` 当前初始化时只判断 `ua-cards-onboarding-dismissed !== '1'`。

## 3. 当前实现机制

### 3.1 功能行为

- 首次挂载时读取 step key `ua-cards-onboarding-step`。
- 若旧 Cards dismissed key 不是 `1`，自动显示 onboarding。
- `dismissOnboarding()` 写入旧 Cards key `ua-cards-onboarding-dismissed=1`。
- `openOnboarding()` 可手动重开，但不会清除 dismissed key。

### 3.2 关键逻辑

- 当前没有读取 URL search param，因此 `?onboard=force` 不生效。
- 当前 exported dismissed key 是 `ua-cards-onboarding-dismissed`。
- UA 参考实现定义 `ONBOARDING_DISMISSED_KEY = "ua-onboarding-dismissed-v1"`，`shouldShowOnboarding()` 在 `onboard=force` 时直接返回 true，否则读取 canonical key。

### 3.3 已有保护/约束

- localStorage 读写都包 try/catch，浏览器禁用或不可用时不会抛出。
- step index 有 clamp 保护。
- focused tests 已覆盖 remember dismiss、临时关闭、step 持久化和 localStorage 写入异常。

## 4. 已知问题

- Cards 不支持 `?onboard=force`。
- Cards dismissed key 未对齐 UA canonical key。
- 如果只替换 key，会破坏已有 `ua-cards-onboarding-dismissed=1` 用户的关闭状态。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards onboarding hook。
- Cards onboarding hook tests。

### 5.2 相关接口

- 无后端接口。

### 5.3 相关配置

- 无配置。

### 5.4 相关表结构 / 存储结构

- localStorage:
  - 新 key: `ua-onboarding-dismissed-v1`
  - 旧 key: `ua-cards-onboarding-dismissed`
  - step key: `ua-cards-onboarding-step`

## 6. 上下游影响

### 6.1 上游依赖

- 浏览器 URL 与 localStorage。
- UA 参考实现中的 force query 和 canonical key。

### 6.2 下游影响

- Cards 桌面用户的首次引导显示。
- 使用 exported dismissed key 的测试 helper 会改为使用 canonical key。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 缺少 force query；dismissed key 未对齐 UA；旧 key 兼容缺少明确迁移。
- 后续设计重点: 双读兼容、新 key 写入、force query 优先级、focused test。
