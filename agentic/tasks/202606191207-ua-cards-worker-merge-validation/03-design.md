# 03 方案设计

## 文档信息

- Task ID: 202606191207-ua-cards-worker-merge-validation
- 需求标题: Cards 并行切片合并验证
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 安全合并两个 worker 切片。
- 在 main 上完成本地验证、部署验证和 live smoke。
- 清理临时 worktree 和分支。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | worker rebase main 后 fast-forward 合入，再统一验证 | 历史线性，冲突早发现 | 需要按序处理 | 是 |
| B | 直接 cherry-pick 两个 commit | 简单 | 容易丢分支上下文 | 否 |
| C | 不合并只保留 worktree | 无风险 | 无法交付到 main/3000 | 否 |

## 3. 最终方案

- 对两个 worker 分支执行 rebase。
- 在 main 上 fast-forward 合入 live smoke，再 rebase/fast-forward 合入 Overview。
- 执行脚本静态校验、dry-run、Cards focused tests、前端 build。
- 部署 3000 后执行新 smoke 脚本。
- 验证通过后 push main，清理 worktree 与分支。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 合并 worker commit | AFK | — | 1 | `git merge --ff-only` |
| S-2 | 本地集成验证 | AFK | S-1 | 1 | tests / build |
| S-3 | 部署与 live smoke | AFK | S-2 | 2 | 3000 + script |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Overview meta / live smoke | 由 worker commits 引入 |
| 文档 | 合并验证任务 | 记录集成验证 |
| 部署 | 前端 3000 | 验证通过后部署 |

## 6. 接口 / 数据结构 / 配置变更

- 后端接口: 无新增。
- 前端数据结构: `CardsGraphModel.project?: CardsProjectMeta | null`。
- 脚本配置: `CS_BASE_URL`、`CS_API_URL`、`CS_EMAIL`、`CS_PASSWORD`、`CS_TOKEN`、`CS_CODESET_ID` 等 env。

## 7. 兼容性影响

- 缺少 `properties.project` 时 Overview 保持 fallback。
- smoke 脚本为 dev-time 工具，不影响运行时用户功能。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| live smoke 对真实数据假设过强 | 脚本失败 | 使用明确失败信息并记录 | JSON failures |
| 前端 build 被既有 warning 干扰判断 | 误判失败 | 区分 warning 与退出码 | build exit code |

## 9. 回滚方案

1. 如合并后验证失败，回退对应 worker commit。
2. 重新运行 focused tests 和 build。
3. 重新部署 3000。

## 10. 验证方案

- `node --check scripts/verify-ua-cards-parity.cjs`
- `node scripts/verify-ua-cards-parity.cjs --help`
- `node scripts/verify-ua-cards-parity.cjs --dry-run`
- Cards focused tests
- `npm run build`
- 3000 deploy + live smoke

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 合并验证，不新增额外功能。
- 需补充事项: 无。
