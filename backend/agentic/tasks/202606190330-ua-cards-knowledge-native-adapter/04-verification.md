# 04 部署与验证

## 文档信息

- Task ID: 202606190330-ua-cards-knowledge-native-adapter
- 需求标题: UA 原生 knowledge graph adapter 的 lib/test 切片
- 日期: 2026-06-19
- 执行人: Codex
- 部署环境: 本地独立 worktree，未部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 编译 | `npx tsc --noEmit` | 通过 | 无输出，退出码 0 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards UA graph contracts / native adapter | `npx vitest run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-edge-category-filters.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts` | 通过 | 3 个测试文件，17 个测试通过 |
| Cards Knowledge 既有 prototype 回归 | `npx vitest run src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx` | 通过 | 1 个测试文件，4 个测试通过 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 无 | 不涉及服务端或依赖栈 | 不适用 | 本任务为前端 lib/test 切片 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 合法 UA knowledge graph 转换 | 输出无悬空边且 stats 正确 | adapter Vitest 断言 5 个节点、8 条有效边、无 diagnostics、edge 端点均存在 | 通过 |
| 悬空边 fail-closed | 缺失端点边不进入 `graph.edges`，产出 diagnostic | adapter Vitest 断言只保留 1 条有效边，2 条悬空边有 `dangling_edge` diagnostic | 通过 |
| 排序稳定 | 输入节点/边反序后输出 id、degree、radius、color 不变 | adapter Vitest 断言 node/edge snapshot 一致 | 通过 |
| 选择态复用 | `applyCardsKnowledgeSelection` 可高亮一跳邻居 | adapter Vitest 断言选中 article 后邻居和 highlighted/dimmed edge 正确 | 通过 |

## 5. 部署步骤记录

1. 未部署。

## 6. 实际验证结果

### 6.1 成功项

- 目标 Vitest 通过：3 个测试文件，17 个测试。
- 既有 Knowledge prototype 回归通过：1 个测试文件，4 个测试。
- TypeScript 编译检查通过：`npx tsc --noEmit`。
- `git diff --check` 通过，无空白错误。

### 6.2 失败项

- 首次运行目标 Vitest 失败，原因是独立 worktree 尚未安装 `web/app/node_modules`，`npx` 临时环境无法解析本地 `vitest/config` 与 `@vitejs/plugin-react`。执行 `npm ci` 后重跑通过。

### 6.3 无法验证项

- 原因: 本任务不接 UI，不启动浏览器冒烟。
- 风险: UI 后续接入仍需症状级验证。
- 替代验证: lib 单测覆盖转换、诊断、排序、选择态，类型检查覆盖编译契约。

## 7. 验证证据

- 日志:
  - 目标 Vitest：`Test Files 3 passed (3)`，`Tests 17 passed (17)`。
  - 回归 Vitest：`Test Files 1 passed (1)`，`Tests 4 passed (4)`。
  - TypeScript：`npx tsc --noEmit` 退出码 0。
- 截图: 不适用。
- 输出: 见本任务 `commands.md`。
- 链接: 不适用。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是，本任务为 lib/test 切片，已完成目标单测、相关回归与类型检查。
- 是否存在阻塞: 无。

## 9. 主线接收复验

主线 cherry-pick 后补充验证：

- `npx vitest run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-edge-category-filters.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx`
  - 结果：通过，4 个文件 / 21 个测试。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run lint`
  - 结果：通过，仅仓库既有 warning。
