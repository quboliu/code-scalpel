# 05 交付总结与闭环

## 文档信息

- Task ID: 202606192254-ua-cards-onboarding-force-desktop
- 需求标题: 桌面端 UA Cards onboarding force query 与 storage key 兼容
- 日期: 2026-06-19
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- Cards onboarding hook 支持 UA `?onboard=force` 强制显示逻辑。
- Cards onboarding dismissed canonical key 改为 UA 的 `ua-onboarding-dismissed-v1`。
- 保留旧 Cards key `ua-cards-onboarding-dismissed` 的读取兼容，并在仅发现旧 key 时迁移写入 canonical key。
- focused test 增加 canonical key、legacy key 迁移和 force query 覆盖。

### 2. 为什么这么改

- UA 原生 desktop onboarding 的 `shouldShowOnboarding()` 以 `?onboard=force` 优先，并以 `ua-onboarding-dismissed-v1` 作为持久关闭 key。
- 直接替换 key 会让旧 Cards 用户的关闭状态失效，因此采用双读加迁移。
- remember dismiss 只写 canonical key，让后续行为向 UA key 收敛。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsOnboarding.ts` | 修改 | 新增 force query 判断、canonical/legacy key 常量和 legacy 迁移 |
| `web/app/src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx` | 修改 | 新增 URL reset、canonical key 断言、legacy 迁移和 force query 用例 |
| `agentic/tasks/202606192254-ua-cards-onboarding-force-desktop/` | 新增 | 按 AGENTS 记录需求、现状、设计、验证、交付和命令 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 未改环境变量、构建配置或部署配置。

#### 4.2 接口变更

- 是否有: 无。
- 详情: 无后端 API 或组件 props 变更。

#### 4.3 数据变更

- 是否有: 有，localStorage key 语义调整。
- 详情: canonical dismissed key 为 `ua-onboarding-dismissed-v1`；legacy key `ua-cards-onboarding-dismissed` 继续识别并迁移。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案；变更局限于前端 hook 和测试。

#### 5.2 回滚方式

- revert 本任务 commit 后重跑 focused test。

### 6. 已知限制

- 未做移动端 drawer/control 逻辑，符合本任务边界。
- 未做浏览器截图验证；本任务以 jsdom 行为测试闭环。
- `npm ci` 报 31 个既有 audit 漏洞，未在本任务处理。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 支持 `?onboard=force` | 是 | dismissed key 已存在时仍强制显示 |
| 使用 UA key `ua-onboarding-dismissed-v1` | 是 | remember dismiss 写入 canonical key |
| 兼容旧 key | 是 | 旧 key 双读并迁移到 canonical key |
| 不改移动端 | 是 | 未修改 mobile drawer/control 逻辑 |
| focused test | 是 | onboarding focused test 与相关 smoke test 均通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 force query | 满足 | `forces onboarding from the UA query even after a remembered dismiss` 测试通过 |
| AC-2 canonical key | 满足 | remember dismiss 断言 `ua-onboarding-dismissed-v1=1` |
| AC-3 legacy 兼容 | 满足 | legacy key 迁移测试通过 |
| AC-4 非移动范围 | 满足 | 改动文件不含移动 drawer/control |

### 9. 验证证据汇总

- `npm test -- ua-cards-onboarding-dismiss-parity.test.tsx`: 1 file passed，9 tests passed。
- `npm test -- ua-cards-parity-smoke.test.tsx`: 1 file passed，2 tests passed。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 未做浏览器截图验证 | 视觉层面未覆盖 | 否 | 若后续合并多 worker 改动，可统一做前端症状级冒烟 |
| npm audit 既有漏洞 | 依赖安全告警 | 否 | 单独依赖治理任务处理 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 可以随 Cards parity 批次发布。
- 发布条件: 合并其它并行 worker 后跑统一前端测试/冒烟。
- 灰度建议: 前端静态发布常规灰度即可。
- 监控观察点: 前端异常日志、用户反馈中 onboarding 重复弹出或无法强制显示。

### 12. 后续待办

- 无本任务内待办。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
