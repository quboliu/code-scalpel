# 01 需求分析

## 文档信息

- Task ID: 202606192254-ua-cards-onboarding-force-desktop
- 需求标题: 桌面端 UA Cards onboarding force query 与 storage key 兼容
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: 用户本轮直接指派的并行 worker 子任务

## 1. 需求背景

### 1.1 业务背景

Cards 图谱页正在对齐 Understand Anything（UA）桌面 dashboard 的交互行为。onboarding 是首次进入 Cards 时的关键引导层，需要支持调试/演示时强制打开，并与 UA 的持久关闭 key 对齐。

### 1.2 触发原因

当前 Cards 已有 onboarding hook 和 overlay，但行为仍有两个缺口：

- 不支持 UA 的 URL 参数 `?onboard=force` 强制显示 onboarding。
- 持久关闭 key 仍是 Cards 旧 key `ua-cards-onboarding-dismissed`，而 UA 使用 `ua-onboarding-dismissed-v1`。

### 1.3 当前痛点

- 已经 dismiss 的用户无法通过 URL 参数直接重放 onboarding。
- 若直接切换为 UA key，已有 Cards 用户的旧 key 状态可能失效，造成已关闭用户再次被遮罩覆盖。

## 2. 目标与非目标

### 2.1 目标

- 桌面 Cards onboarding 支持 URL `?onboard=force`，即使已经持久关闭也强制显示。
- 持久关闭写入 UA key `ua-onboarding-dismissed-v1`。
- 兼容旧 Cards key `ua-cards-onboarding-dismissed`，避免破坏已有用户状态。
- 增加/更新 focused test 覆盖 force query 和 storage key 兼容。

### 2.2 非目标

- 不改移动端 drawer/control/onboarding 逻辑。
- 不改 overlay 视觉、文案、步骤内容。
- 不引入部署、compose、后端或数据库变更。
- 不 push、不部署。

## 3. 用户故事（User Stories）

1. 作为桌面 Cards 用户，我希望访问带 `?onboard=force` 的页面时一定看到 onboarding，以便我可以重新查看引导。
2. 作为已经关闭过 Cards onboarding 的旧用户，我希望旧 key 仍被识别，以便升级后不会被重复打扰。
3. 作为后续维护者，我希望 Cards 使用 UA canonical key，以便桌面 UA parity 后续行为和测试可以稳定对齐。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 浏览器 URL 查询参数 `onboard=force`。
- 系统输入: `window.localStorage` 中的新旧 dismissed key 与 step key。
- 依赖输入: UA 参考实现 `shouldShowOnboarding()`。

### 4.2 输出

- 页面/接口输出: 桌面 Cards onboarding overlay 是否显示。
- 数据输出: dismiss remember 时写入 `ua-onboarding-dismissed-v1=1`，必要时兼容旧 key。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及模块

- Web Cards 图谱页桌面 onboarding hook。
- Cards onboarding focused tests。

### 5.2 涉及接口

- 无后端 API 变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- localStorage canonical dismissed key: `ua-onboarding-dismissed-v1`。
- legacy dismissed key: `ua-cards-onboarding-dismissed`。
- step key 保持 `ua-cards-onboarding-step`。

### 5.5 涉及部署/运维

- 无部署或运维变更。

## 6. 约束条件

- 技术约束: 只改桌面 Cards onboarding 相关逻辑；不碰移动 drawer/control。
- 时间约束: 子任务需要小范围闭环，适合 focused test。
- 兼容性约束: 旧 key 已写入的用户必须继续不自动显示 onboarding。
- 安全/权限约束: 仅访问浏览器本地存储，不涉及服务端权限。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| force query 未覆盖旧 dismissed 状态 | 调试/演示无法强制重放 | 中 | focused test 预置 dismissed key 后验证仍显示 |
| 切换 key 后旧用户状态丢失 | 老用户再次被遮罩打断 | 中 | 双读新旧 key，并在发现旧 key 时迁移写入新 key |
| localStorage 不可写 | 私密/嵌入环境点击 dismiss 抛错 | 低 | 保留现有 try/catch 写入保护 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | force query | `?onboard=force` 时，即使 dismissed key 为 `1` 也显示 onboarding | US-1 |
| AC-2 | canonical key | remember dismiss 写入 `ua-onboarding-dismissed-v1=1` | US-3 |
| AC-3 | legacy 兼容 | 仅存在 `ua-cards-onboarding-dismissed=1` 时不自动显示，并迁移到 canonical key | US-2 |
| AC-4 | 非移动范围 | 不改移动端 drawer/control 逻辑 | US-1 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: UA 参考文件位于 `reference/项目参考/Understand-Anything/.../App.tsx`，不是根级 `understand-anything-plugin` 目录。
- 是否存在阻塞: 无。
