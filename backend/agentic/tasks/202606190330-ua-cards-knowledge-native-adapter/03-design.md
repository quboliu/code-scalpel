# 03 方案设计

## 文档信息

- Task ID: 202606190330-ua-cards-knowledge-native-adapter
- 需求标题: UA 原生 knowledge graph adapter 的 lib/test 切片
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 在 Cards lib 层新增 UA knowledge adapter，输入 `unknown`，输出可渲染 `CardsKnowledgeGraph` 与 diagnostics。
- 以 guard 作为边界，非法 graph 不进入转换。
- 对悬空边稳定跳过，不让 `CardsKnowledgeGraph.edges` 含缺失端点。
- 保持 deterministic 输出，避免测试与 UI 后续接入出现不稳定排序。
- 不修改禁改 UI 热点文件、CSS、部署脚本。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 新增 adapter，直接输出 `CardsKnowledgeGraph`，并返回 diagnostics | 可直接复用现有 canvas、selection、layout；测试面小；无需 UI 改动 | 需要扩展 knowledge 类型和视觉映射 | 采用 |
| B | 新增 adapter 只输出 `CardsKnowledgeGraphInput` | 更轻量 | 调用方还要自行建索引/stats；悬空边处理边界不完整 | 不采用 |
| C | 改 `CardsGraphView.tsx` 直接接 UA graph | 可端到端接 UI | 违反用户禁改范围，风险高 | 不采用 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `cardsUaKnowledgeAdapter.ts`。
- 导出 `adaptCardsUaKnowledgeGraph(value: unknown)`，返回 `{ graph, diagnostics }`。
- adapter 首先调用 `parseCardsUaKnowledgeGraph`；失败时返回空 `CardsKnowledgeGraph` 与 `invalid_graph` diagnostic。
- 合法 graph 的节点按 UA knowledge node type、id、name 稳定排序，投影到 `CardsKnowledgeNode`。
- 合法 graph 的边按 UA knowledge edge type、source、target、direction、description 稳定排序；缺失端点或自环按稳定规则跳过并诊断。
- 使用 `createCardsKnowledgeGraph` 产出完整 `CardsKnowledgeGraph`。
- 扩展 Cards knowledge node/edge 类型与 visual/radius/order，使 UA knowledge 类型有稳定颜色、半径和边样式。

### 3.2 选择理由

- 将 UA 原生知识图谱适配封装在 lib 层，后续 UI 接入只需要选择数据源，不需要重写渲染。
- adapter 接收 `unknown` 能强制 guard 先行，符合 fail-closed 要求。
- diagnostics 用结构化数组表达数据问题，既可测试，也可后续展示或遥测。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 补齐 UA knowledge 词表与 CardsKnowledgeGraph 视觉类型 | AFK | — | US-2, US-4 | contract Vitest 与 tsc |
| S-2 | 新增 UA knowledge adapter 与 diagnostics | AFK | S-1 | US-1, US-3, US-4 | adapter Vitest |
| S-3 | 验证 selection helper 复用 | AFK | S-2 | US-5 | adapter Vitest 调用 `applyCardsKnowledgeSelection` |
| S-4 | 补齐验证与交付文档并提交 | AFK | S-1 至 S-3 | 全部 | 04/05/commands 与 git commit |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 新增 UA knowledge adapter | 将原生 UA knowledge graph 转换为 `CardsKnowledgeGraph` |
| 代码（类型/词表） | 补齐 knowledge node/edge 渲染类型与 UA edge 词表 | 支持 `mentions`、`links_to` 和原生知识节点类型 |
| 接口 | 新增 adapter 返回 diagnostics | 不改变现有 UI 或 API |
| 配置 | 无 | 不新增配置 |
| 部署 | 无 | 不改部署脚本 |
| 文档 | 新增任务闭环文档 | 满足 AGENTS.md 流程 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 前端 Cards lib 内部导出。
- 请求: `adaptCardsUaKnowledgeGraph(value: unknown)`。
- 响应: `{ graph: CardsKnowledgeGraph; diagnostics: CardsUaKnowledgeAdapterDiagnostic[] }`。
- 兼容性: 新增接口，不破坏现有调用方。

### 6.2 数据结构变更

- `CardsKnowledgeNodeKind` 追加 UA knowledge 节点类型。
- `CardsKnowledgeEdgeType` 追加 UA knowledge 边类型。
- diagnostics 至少包含 `invalid_graph`、`dangling_edge`、`self_loop_edge`。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 新增导出和类型追加，现有构建函数与测试保持原行为。
- 前端兼容: 不改 UI 入口，不改变现有用户路径。
- 数据兼容: 仅补齐 UA knowledge 边词表，非法数据仍 fail-closed。
- 部署兼容: 无部署影响。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 类型扩展影响现有排序 | 旧 graph 输出顺序变化 | 新类型排序追加在旧类型之后 | 现有 knowledge prototype Vitest |
| diagnostics 不够稳定 | 测试 flaky 或后续 UI 难消费 | code、edgeId、source、target 使用稳定字段 | adapter Vitest snapshot 式断言 |
| tsc 暴露其他无关错误 | 任务无法声称全量类型通过 | 如实记录错误并区分是否由本任务引入 | `04-verification.md` |

## 9. 回滚方案

### 9.1 回滚条件

- adapter 造成现有 Cards knowledge 测试回退。
- `npx tsc --noEmit` 出现由本任务引入的类型错误。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 恢复 `CARDS_UA_KNOWLEDGE_EDGE_TYPES`、`CardsKnowledgeNodeKind`、`CardsKnowledgeEdgeType` 到任务前状态。
3. 删除 adapter 测试。

### 9.3 回滚影响

- 仅失去 UA 原生 knowledge adapter，不影响既有 Cards Knowledge prototype。

## 10. 验证方案

### 10.1 构建验证

- 在 `web/app` 执行 `npx tsc --noEmit`。

### 10.2 测试验证

- 在 `web/app` 执行目标 Vitest：
  - `npx vitest run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts`

### 10.3 冒烟验证

- 本任务不改 UI，不启动前端服务；以 lib 单测和类型检查作为最小必要验证。

### 10.4 监控观察点

- 后续 UI 接入时观察 diagnostics 数量、悬空边数量与渲染节点/边统计。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: Cards lib adapter、UA knowledge 类型词表、对应 Vitest、任务文档。
- 需补充事项: 无。
