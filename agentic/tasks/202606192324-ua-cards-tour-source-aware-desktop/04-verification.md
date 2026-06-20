# 04 部署与验证

## 文档信息

- Task ID: 202606192324-ua-cards-tour-source-aware-desktop
- 需求标题: UA Cards Tour / Learn 桌面 source-aware parity
- 日期: 2026-06-20
- 执行人: Claude Sonnet 4.6（接管 Codex Worker G 留下的半成品 worktree）
- 部署环境: 本地 worktree；不部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Next.js 生产构建 | `cd web/app && npm run build` | 通过，`✓ Compiled successfully` | 仅有既有 ESLint warning，无新增；改动文件无任何 warning |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| ua-cards-tour-highlight | `npm test -- --run src/__tests__/codesets/ua-cards-tour-highlight.test.tsx` | 3 / 3 通过 | 含新增 knowledge/domain source 聚焦测试与视图切换隔离测试 |
| ua-cards-learn-panel-parity | `npm test -- --run src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx` | 4 / 4 通过 | 含 source 字段断言、onReveal 接受 CardsTourReference 测试 |
| 合计 | 两文件合并跑 | 7 / 7 通过 | 耗时 ~994ms |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 不适用 | 本轮不跑 compose / 不部署 | 不适用 | 用户明确禁止 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| structural tour 启动 | tourActive=true，focusTourNode 传 `{source:'structural', nodeId}` | Vitest 断言通过 | 是 |
| knowledge/domain tour 启动 | tourActive=true，focusTourNode 传对应 source | Vitest 断言通过 | 是 |
| source 切换后旧 tour 清零 | tourActive=false，focusTourNode(null) 被调用 | Vitest 断言通过 | 是 |
| reference reveal 传 CardsTourReference | `onReveal` 接收含 source 的对象而非裸 nodeId | Vitest 断言通过 | 是 |
| domain 无 graph 时不 fallback structural | `domainTourSteps` 返回空数组 | 代码验证 + 构建通过 | 是 |

## 5. 部署步骤记录

1. 未部署；用户明确要求不要部署。

## 6. 实际验证结果

### 6.1 成功项

- 7 个 Vitest 用例全部通过（2 个测试文件）。
- `npm run build` 编译通过，类型检查无错误，无新增 ESLint warning。
- 改动文件覆盖 03 设计的全部变更点：`cardsTour.ts`、`useCardsTour.ts`、`CardsLearnPanel.tsx`、`CardsSidebar.tsx`、`CardsGraphView.tsx`、两份测试文件。
- domain 无 graph 时不再静默 fallback structural（改为空数组），符合 AC-4。

### 6.2 失败项

- 无。

### 6.3 无法验证项

- 真实浏览器症状级验证（需 compose 栈）：不在本轮执行范围内。
- 移动端行为：明确非目标。

## 7. 验证证据

- Vitest 输出：`2 passed (2)` 测试文件，`7 passed (7)` 用例，Duration ~994ms。
- Build 输出：`✓ Compiled successfully`，`✓ Generating static pages (34/34)`，类型检查阶段无 error，仅有既有 warning（不在改动文件内）。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是（focused Vitest 全绿 + build 通过）。
- 是否存在阻塞: 无。
