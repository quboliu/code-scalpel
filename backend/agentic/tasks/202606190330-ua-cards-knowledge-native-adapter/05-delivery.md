# 05 交付总结与闭环

## 文档信息

- Task ID: 202606190330-ua-cards-knowledge-native-adapter
- 需求标题: UA 原生 knowledge graph adapter 的 lib/test 切片
- 日期: 2026-06-19
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增 `cardsUaKnowledgeAdapter.ts`，把 UA 原生 `CardsUaKnowledgeGraph` 转换成可渲染的 `CardsKnowledgeGraph`，并返回结构化 diagnostics。
- 补齐 UA knowledge edge 词表的 `mentions`、`links_to`，同步纳入 Cards edge category 的 knowledge 分类。
- 扩展 `CardsKnowledgeGraph` 的 knowledge 节点/边类型、稳定颜色、边视觉样式和半径计算 helper。
- 新增 adapter Vitest，更新 graph contract 与 edge category 测试。

### 2. 为什么这么改

- adapter 入口接收 `unknown` 并先走 `parseCardsUaKnowledgeGraph`，确保非法 graph fail-closed。
- adapter 在创建 `CardsKnowledgeGraph` 前过滤悬空边和自环，避免 `graph.edges` 里出现不可渲染端点。
- 节点与边排序、id、颜色、degree、radius 都在 lib 层稳定计算，方便后续 UI 接入与回归测试。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaKnowledgeAdapter.ts` | 新增 | UA knowledge graph adapter 与 diagnostics |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph.ts` | 修改 | 扩展原生 knowledge 节点/边类型、视觉样式和半径 helper |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes.ts` | 修改 | 补齐 `mentions`、`links_to` |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes.ts` | 修改 | knowledge edge category 覆盖新边类型 |
| `web/app/src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts` | 新增 | adapter 行为测试 |
| `web/app/src/__tests__/codesets/ua-cards-graph-contracts.test.ts` | 修改 | 更新 UA knowledge edge 词表期望 |
| `web/app/src/__tests__/codesets/ua-cards-edge-category-filters.test.ts` | 修改 | 验证新 knowledge 边分类 |
| `agentic/tasks/202606190330-ua-cards-knowledge-native-adapter/*` | 新增 | 任务流程文档与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否。
- 详情: 无。

#### 4.2 接口变更

- 是否有: 是，新增前端 lib 内部导出。
- 详情: `adaptCardsUaKnowledgeGraph(value: unknown): { graph: CardsKnowledgeGraph; diagnostics: CardsUaKnowledgeAdapterDiagnostic[] }`。

#### 4.3 数据变更

- 是否有: 否。
- 详情: 不涉及数据库或持久化数据。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案。

#### 5.2 回滚方式

- revert 本任务 commit。

### 6. 已知限制

- 本切片只完成 lib/test adapter，未接入 `CardsGraphView.tsx`，因此没有浏览器症状级 UI 验证。
- `npm ci` 报告 31 个既有依赖漏洞，本任务未调整依赖版本。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 新增 UA knowledge adapter | 完成 | 新增 `adaptCardsUaKnowledgeGraph` |
| 悬空边 fail-closed 诊断 | 完成 | 缺失端点边跳过并产出 `dangling_edge` |
| deterministic 输出 | 完成 | 节点/边排序、id、颜色、degree、radius 有测试覆盖 |
| Vitest 与 tsc 验证 | 完成 | 目标 Vitest、相关回归 Vitest、`npx tsc --noEmit` 均通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | adapter Vitest 合法 graph 用例断言节点、边、stats、颜色、degree、半径 |
| AC-2 | 满足 | adapter Vitest 非法 edge type 返回空 graph 与 `invalid_graph` |
| AC-3 | 满足 | adapter Vitest 悬空边只保留有效边并返回 diagnostics |
| AC-4 | 满足 | adapter Vitest 反序输入输出 snapshot 一致 |
| AC-5 | 满足 | adapter Vitest 复用 `applyCardsKnowledgeSelection` |
| AC-6 | 满足 | 目标 Vitest、回归 Vitest、`npx tsc --noEmit` 均通过 |

### 9. 验证证据汇总

- `npx vitest run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-edge-category-filters.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts`：3 个测试文件，17 个测试通过。
- `npx vitest run src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx`：1 个测试文件，4 个测试通过。
- `npx tsc --noEmit`：通过。
- `git diff --check`：通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| UI 尚未接入原生 UA knowledge graph | 用户路径仍使用现有 `buildCardsKnowledgeGraph(model)` | 否，本任务范围明确为 lib/test | 后续单独切片接入并做浏览器症状级验证 |
| `npm ci` 报既有依赖漏洞 | 安全债务仍存在 | 否，本任务不改依赖 | 单独依赖治理任务评估升级 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 建议合入本分支作为后续 UI 接入基础。
- 发布条件: 维持当前测试通过，后续 UI 接入另做症状级验证。
- 灰度建议: 后续 UI 接入时小流量观察 diagnostics。
- 监控观察点: adapter diagnostics 数量、悬空边数量、渲染节点/边统计。

### 12. 后续待办

- 后续切片在 UI 层选择 UA 原生 knowledge graph 数据源，并通过 Playwright/截图做症状级验证。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。

主线接收后已重新运行 adapter 相关测试、Knowledge prototype 回归、TypeScript 与 lint，均通过。
