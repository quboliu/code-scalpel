# 03 方案设计

## 文档信息

- Task ID: 202606192254-ua-cards-onboarding-force-desktop
- 需求标题: 桌面端 UA Cards onboarding force query 与 storage key 兼容
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 对齐 UA desktop onboarding 的 `?onboard=force` 优先级。
- 使用 UA canonical dismissed key，同时保留旧 Cards key 的读取兼容。
- 将变更限制在 Cards onboarding hook 和 focused test，避免影响移动端。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只把 key 替换为 `ua-onboarding-dismissed-v1` | 代码最少 | 旧用户状态丢失，不满足兼容要求 | 否 |
| B | 双读新旧 key，dismiss 写新 key；发现旧 key 时迁移写入新 key | 兼容旧用户，并向 UA key 收敛 | 多一段迁移逻辑 | 是 |
| C | 双写新旧 key | 老版本也能识别 | 延长旧 key 生命周期，本任务不需要旧版本回滚兼容 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 将 exported canonical dismissed key 改为 `ua-onboarding-dismissed-v1`。
- 新增 legacy dismissed key 常量 `ua-cards-onboarding-dismissed`。
- 初始化时先读取 URL search param：`onboard=force` 时直接显示 onboarding，不受新旧 dismissed key 影响。
- 非 force 情况下双读新旧 dismissed key；任一 key 为 `1` 则不自动显示。
- 若只有旧 key 为 `1`，尝试写入 canonical key 完成迁移。
- remember dismiss 只写 canonical key，避免继续扩大旧 key 使用面。

### 3.2 选择理由

- 与 UA 的 `shouldShowOnboarding()` 行为一致，force query 优先。
- 旧用户不会因为 key 变化被重新遮罩。
- 迁移后后续代码和测试都可以围绕 canonical key 收敛。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | hook 支持 force query 和 key 兼容迁移 | AFK | — | US-1, US-2, US-3 | hook focused test |
| S-2 | 测试覆盖 canonical/legacy/force 行为 | AFK | S-1 | US-1, US-2, US-3 | `npm test -- ua-cards-onboarding-dismiss-parity.test.tsx` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Cards onboarding hook | 新增 force query 判断与 dismissed key 双读迁移 |
| 接口 | 无 | 不改后端 API |
| 配置 | 无 | 不改环境配置 |
| 部署 | 无 | 不部署、不 push |
| 文档 | 任务文档 | 按 AGENTS 流程记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 无后端接口兼容问题。

### 6.2 数据结构变更

- localStorage canonical dismissed key: `ua-onboarding-dismissed-v1`。
- localStorage legacy dismissed key: `ua-cards-onboarding-dismissed`，只读兼容和一次性迁移。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 旧 key `ua-cards-onboarding-dismissed=1` 继续生效。
- 前端兼容: force query 在桌面 Cards onboarding hook 内生效；不改移动端逻辑。
- 数据兼容: 旧 key 可迁移到新 key；step key 不变。
- 部署兼容: 纯前端代码与测试变更，无部署脚本。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 查询参数读取在 SSR 环境抛错 | 页面渲染失败 | 继续以 `typeof window === 'undefined'` 保护 | 前端错误日志 |
| 迁移写入失败 | 下次仍依赖旧 key | 写入已有 try/catch，旧 key 双读仍保底 | localStorage 写入异常 |
| force query 常驻 URL 造成每次都显示 | 用户重复看到引导 | 这是 UA 对齐语义；仅在显式带参数时发生 | 用户反馈 |

## 9. 回滚方案

### 9.1 回滚条件

- focused test 发现初始化逻辑回归。
- 桌面 Cards 页面出现 onboarding 阻塞式误显示且无法通过 key 控制。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 重新运行 focused test。
3. 如已发布，刷新前端资源。

### 9.3 回滚影响

- 回滚后恢复旧 key 行为，`?onboard=force` 不再生效。
- 已迁移的新 key 不影响旧代码，但旧代码不会读取它。

## 10. 验证方案

### 10.1 构建验证

- 本任务为小范围 hook/test 变更，优先运行 focused test；若类型错误暴露再补跑更大范围。

### 10.2 测试验证

- 在 `web/app` 运行 `npm test -- ua-cards-onboarding-dismiss-parity.test.tsx`。
- 如 exported key 影响 smoke test，补跑相关 smoke test。

### 10.3 冒烟验证

- 不启动 dev server，不部署；本任务以 jsdom focused test 验证 query/localStorage 行为。

### 10.4 监控观察点

- 无生产监控新增。后续若发布，关注前端异常和用户反馈中 onboarding 重复出现。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 desktop Cards onboarding hook 与 focused test，任务文档同步更新。
- 需补充事项: 无。
