# 01 需求分析

## 文档信息

- Task ID: `202606190235-ua-cards-graph-contracts`
- 需求标题: UA graph 类型与 guard 适配层
- 日期: 2026-06-19
- 负责人: Codex worker
- 关联需求/工单: 用户直接指派

## 1. 需求背景

### 1.1 业务背景

Cards 图谱正在逐步对齐 Understand-Anything（UA）的结构、领域与知识图谱能力。现有 Cards 领域模式已经从本地 `CardsGraphModel` 派生出 domain/flow/step 视图，但还没有一个明确的 UA 原生 graph 数据契约入口。

### 1.2 触发原因

后续 DomainGraph / KnowledgeGraph 原生数据接入需要先有最小类型定义和 runtime guard，避免业务层直接消费不明 JSON。

### 1.3 当前痛点

- `cardsUaGraphTypes.ts` 和 `cardsUaGraphGuards.ts` 尚不存在。
- Cards 目前只有边类别词表包含 UA domain / knowledge 关系，缺少独立 graph contract。
- 若后续直接接入外部 JSON，没有 fail-closed guard 时容易把未知 kind/type 当作有效图谱继续渲染。

## 2. 目标与非目标

### 2.1 目标

- 新增 UA graph 最小 TypeScript 类型定义，覆盖 graph kind `codebase` / `domain` / `knowledge`。
- 覆盖 UA 原生 DomainGraph 节点 `domain` / `flow` / `step` 与边 `contains_flow` / `flow_step` / `cross_domain`。
- 覆盖 UA 原生 KnowledgeGraph 节点 `article` / `entity` / `topic` / `claim` / `source` 与边 `cites` / `contradicts` / `builds_on` / `exemplifies` / `categorized_under` / `authored_by`。
- `domainMeta` 和 `knowledgeMeta` 使用可选字段，允许 UA passthrough 风格的额外字段。
- 新增 guard 与 parse/normalize helper，未知 kind/type 返回 `false` 或 `null`，不得抛异常。
- 新增聚焦 vitest 覆盖合法图谱、未知 kind/type、非对象输入与 helper 行为。

### 2.2 非目标

- 不接入 `CardsGraphView`、`CardsSidebar`、`cardsModel` 或现有 domain graph 业务逻辑。
- 不实现 React Flow 渲染、布局、搜索、筛选或数据加载。
- 不修改已有 UA 参考源码或本仓库现有 domain graph 文件。
- 不扩大 UA 全量 schema 到完整 codebase 节点/边校验；本任务只做后续接入所需最小契约。

## 3. 用户故事（User Stories）

1. 作为后续 DomainGraph 接入开发者，我希望有明确的 UA domain graph 类型，以便在接入前先对齐 domain/flow/step 数据形状。
2. 作为后续 KnowledgeGraph 接入开发者，我希望有明确的 UA knowledge graph 类型，以便知识节点和知识边不会混入结构图关系。
3. 作为 Cards 运行时维护者，我希望 guard 对未知 kind/type fail closed，以便外部 JSON 变体不会被误当作可渲染数据。
4. 作为测试维护者，我希望有最小 contract test，以便后续改动能快速发现 graph contract 退化。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 指定 worktree、分支、文件边界、UA graph kind/type/edge contract、验证命令。
- 系统输入: 当前 `main` 代码与 UA 参考实现。
- 依赖输入: `web/app` Vitest / TypeScript / Next lint 工具链。

### 4.2 输出

- 页面/接口输出: 无。
- 数据输出: 新增类型定义、guard helper、测试文件和任务文档。
- 日志/指标输出: `commands.md` 记录关键命令与验证结果。

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphGuards.ts`
- `web/app/src/__tests__/codesets/ua-cards-graph-contracts.test.ts`

### 5.2 涉及接口

无后端或公共 API 改动。新增前端内部 TypeScript module export。

### 5.3 涉及配置

无配置改动。

### 5.4 涉及数据/存储

无数据库、文件存储或迁移改动。

### 5.5 涉及部署/运维

无部署脚本和生产配置改动。

## 6. 约束条件

- 技术约束: 只允许改动用户列出的三个源码/测试文件和本任务文档目录。
- 时间约束: 当前任务需在独立 worktree 内完成并本地 commit。
- 兼容性约束: 新增模块不得改变现有 Cards 行为。
- 安全/权限约束: guard 必须 fail closed；未知 kind/type 不抛异常、不返回有效 graph。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 过早复制 UA 全量 schema | 超出任务边界并增加维护成本 | 中 | 只定义最小类型和词表，codebase 作为 kind 保留但不做完整节点边收紧 |
| guard 过宽 | 后续接入误收未知 graph 变体 | 中 | 对 graph kind、node type、edge type 使用白名单 |
| guard 过窄 | 合法 UA optional metadata 被拒 | 中 | 必填字段只检查核心字段，meta 使用 optional passthrough object |
| 验证环境缺少 `node_modules` | 无法完成 vitest/lint/tsc | 中 | 按用户允许方式临时软链主工作区 `web/app/node_modules`，验证后移除并记录 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 类型契约覆盖 | graph kind、domain/knowledge 节点与边、可选 meta 均有 TypeScript 定义 | US-1, US-2 |
| AC-2 | guard fail closed | 未知 kind、未知 node type、未知 edge type、非对象输入返回 `false` / `null` 且不抛异常 | US-3 |
| AC-3 | helper 可用 | parse/normalize helper 对合法输入返回规范化 graph，对非法输入返回 `null` | US-3 |
| AC-4 | 测试和工程验证通过 | 目标 vitest、lint、tsc 均已执行并记录结果 | US-4 |
| AC-5 | 工作树闭环 | 本地 commit 已创建，worktree clean，不 push、不 merge main | US-4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已明确边界与目标 contract。
- 是否存在阻塞: 无。
