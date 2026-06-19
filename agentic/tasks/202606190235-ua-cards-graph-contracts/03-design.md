# 03 方案设计

## 1. 候选方案对比

| 方案 | 内容 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A. 直接复制 UA Zod schema | 把 UA core schema 搬入 Cards | runtime 校验完整 | 引入额外维护面，且任务要求的是最小类型与 guard | 不采用 |
| B. 只写 TypeScript 类型 | 仅声明 type/interface，不做 runtime 检查 | 改动最小 | 后续 JSON 接入仍缺 fail-closed 边界 | 不采用 |
| C. 最小类型 + 白名单 guard + parse helper | 定义 Cards UA contract，并用纯函数检查 kind/type/核心字段 | 边界清晰、无外部依赖、符合 fail-closed | 不做全量 schema 校验 | 采用 |

## 2. 最终方案

采用方案 C。

新增 `cardsUaGraphTypes.ts`：

- 导出 graph kind 常量：`codebase` / `domain` / `knowledge`。
- 导出 domain / knowledge 节点和边常量。
- 导出最小 UA graph 基础类型：project meta、layer、tour、node、edge、graph。
- 用 discriminated union 描述 `CardsUaDomainGraph` 与 `CardsUaKnowledgeGraph`。
- 保留 `CardsUaCodeGraph` 作为 kind contract，但不定义完整 codebase 节点/边收紧。

新增 `cardsUaGraphGuards.ts`：

- `isCardsUaGraphKind`、`isCardsUaDomainNodeType`、`isCardsUaDomainEdgeType`、`isCardsUaKnowledgeNodeType`、`isCardsUaKnowledgeEdgeType`。
- `isCardsUaDomainGraph`、`isCardsUaKnowledgeGraph`、`isCardsUaGraph`。
- `parseCardsUaGraph`：合法返回 graph，否则 `null`。
- `normalizeCardsUaGraph`：接受 `unknown`，对 string enum 做 trim/lowercase normalization，再复用 guard；非法返回 `null`。

## 3. 实施切片

| 切片 | 类型 | 内容 | 验收 |
| --- | --- | --- | --- |
| S-1 | 类型 | 新增 UA graph 类型与常量 | TypeScript 编译通过 |
| S-2 | guard | 新增 fail-closed 判断与 helper | contract test 覆盖未知 kind/type |
| S-3 | 测试 | 新增 vitest fixture | 目标测试通过 |
| S-4 | 验证与闭环 | 跑 vitest、lint、tsc，写 04/05，commit | worktree clean |

## 4. 变更点

允许变更文件：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphGuards.ts`
- `web/app/src/__tests__/codesets/ua-cards-graph-contracts.test.ts`
- `agentic/tasks/202606190235-ua-cards-graph-contracts/*`

明确不变更：

- `CardsGraphView`
- `CardsSidebar`
- `cardsModel`
- 现有 domain graph 文件
- UA 参考目录

## 5. 接口 / 数据结构变更

新增前端内部 module export，不改变后端接口和运行时数据存储。

关键数据约束：

- Domain graph 必须 `kind === 'domain'`，所有节点 type 属于 `domain | flow | step`，所有边 type 属于 `contains_flow | flow_step | cross_domain`。
- Knowledge graph 必须 `kind === 'knowledge'`，所有节点 type 属于 `article | entity | topic | claim | source`，所有边 type 属于 `cites | contradicts | builds_on | exemplifies | categorized_under | authored_by`。
- Code graph 只接受 `kind === 'codebase'` 的基础 graph shape，不收紧节点/边词表，避免本任务复制 UA 全量 codebase schema。
- `domainMeta` / `knowledgeMeta` 为 optional object；字段按 UA 已知字段声明，允许额外字段 passthrough。

## 6. 兼容性

- 新增文件未被现有业务导入，不改变 runtime 行为。
- Helper 返回 `null` 而不是抛异常，调用方可安全使用。
- Normalization 只处理拷贝后的对象，不修改原输入。

## 7. 回滚方案

删除新增三个源码/测试文件和本任务文档 commit 即可回滚。由于没有业务接线，无需数据回滚。

## 8. 验证方案

最小必要验证：

- `npm test -- --run src/__tests__/codesets/ua-cards-graph-contracts.test.ts`
- `npm run lint`
- `npx tsc --noEmit`

若 worktree 没有 `web/app/node_modules`，按用户允许临时软链主工作区 `web/app/node_modules`，验证后移除并在 `commands.md` 记录。

## 9. 结论

方案可实施。下一步按 S-1 到 S-4 新增类型、guard 和测试，验证后完成本地 commit，不 push、不 merge main。
