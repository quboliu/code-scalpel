# 04 部署与验证

## 文档信息

- Task ID: 202606192254-ua-cards-onboarding-force-desktop
- 需求标题: 桌面端 UA Cards onboarding force query 与 storage key 兼容
- 日期: 2026-06-19
- 执行人: Codex
- 部署环境: 本地 worktree，不部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 构建 | 未执行 | 未覆盖 | 用户要求不部署；本任务为小范围 hook/test 变更 |
| 编译 | 未单独执行 | 未覆盖 | 以 Vitest focused test 覆盖 TypeScript/tsx import 路径 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards onboarding focused test | `npm test -- ua-cards-onboarding-dismiss-parity.test.tsx` | 第一次失败 | 新 worktree 未安装依赖，`vitest: not found` |
| 前端依赖安装 | `npm ci` | 通过 | 安装成功；npm audit 报 31 个既有漏洞，未改 lockfile |
| Cards onboarding focused test | `npm test -- ua-cards-onboarding-dismiss-parity.test.tsx` | 通过 | 1 file passed，9 tests passed |
| Cards parity smoke | `npm test -- ua-cards-parity-smoke.test.tsx` | 通过 | 1 file passed，2 tests passed；确认 exported dismissed key 改为 UA key 后 smoke 仍可用 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| force query 覆盖 dismissed key | jsdom 设置 `?onboard=force` 且 canonical dismissed key 为 `1` 后 render hook probe | 通过 | focused test 断言 onboarding 状态为 `true:0` |
| legacy key 兼容迁移 | jsdom 只设置 `ua-cards-onboarding-dismissed=1` 后 render hook probe | 通过 | focused test 断言不自动显示，并写入 `ua-onboarding-dismissed-v1=1` |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 首次进入未 dismissed | 自动显示 onboarding | focused test 保持 `true:0` | 是 |
| remember dismiss | 写入 UA canonical key，重挂载后不显示 | focused test 通过 | 是 |
| 临时关闭 | 不写入 dismissed key，重挂载后再次显示 | focused test 通过 | 是 |
| 旧 key 用户 | 不自动显示，并迁移到 UA key | focused test 通过 | 是 |
| `?onboard=force` | dismissed 后仍显示 | focused test 通过 | 是 |

## 5. 部署步骤记录

1. 未部署。
2. 未 push。
3. 未运行 compose。

## 6. 实际验证结果

### 6.1 成功项

- `npm test -- ua-cards-onboarding-dismiss-parity.test.tsx`: 1 file passed，9 tests passed。
- `npm test -- ua-cards-parity-smoke.test.tsx`: 1 file passed，2 tests passed。
- `web/app/package-lock.json` 无 diff。

### 6.2 失败项

- 首次 `npm test -- ua-cards-onboarding-dismiss-parity.test.tsx` 失败，原因是新 worktree 未安装 `node_modules`，shell 报 `vitest: not found`。

### 6.3 无法验证项

- 原因: 未启动 dev server，未做浏览器级症状截图；用户明确要求不部署，且本任务核心为 URL/localStorage hook 行为。
- 风险: 真实浏览器渲染层面的视觉问题未覆盖。
- 替代验证: jsdom focused test 覆盖 URL query、localStorage 读写、overlay close intent；相关 Cards smoke test 通过。

## 7. 验证证据

- 日志: Vitest 输出 `Tests 9 passed` 与 `Tests 2 passed`。
- 截图: 无。
- 输出: 见本目录 `commands.md`。
- 链接: 无。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是，满足本子任务的 focused 行为验证。
- 是否存在阻塞: 无。
