# 03 方案设计

## 文档信息

- Task ID: 202606192254-ua-cards-search-command-sources
- 需求标题: UA Cards Search / Command 跨 source 定位
- 日期: 2026-06-19
- 负责人: Codex Worker D

## 1. 设计目标

- Search 由 active source 决定数据源和 result scope。
- Result 明确表达 reveal 语义，避免把 domain/knowledge result 当 structural selection。
- Command palette 做 view-aware 工具入口，不追 UA 同名实现。
- 不新增全局快捷键处理，避免和输入框、modal、help overlay 抢键。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | GraphView 内联 domain search | 文件少 | GraphView 继续膨胀，测试不聚焦 | 否 |
| B | 新增 `cardsDomainSearch`，GraphView 只分发 source | 契约清楚，易测试 | 新增一个 lib 文件 | 是 |
| C | 一次性统一三类 search facade | 长期整洁 | 超出 worker 范围，合并风险高 | 否 |

## 3. 最终方案

### 3.1 Search contract

- `CardsSearchResult.scope` 扩展为 `structure | knowledge | domain`。
- 增加可选 `source` / `revealNodeId`：
  - `source` 明确当前 result 所属 source。
  - `revealNodeId` 明确点击 result 应交给 active-view reveal 的目标 ID。
- structural result 保持 `selection` 语义。
- knowledge result 使用 knowledge node ID 作为 reveal target。
- domain result 使用 domain graph node ID 或 projected source-aware target，避免默认走 structural selection。

### 3.2 Domain search

- 新增 `cardsDomainSearch.ts`：
  - native graph: 搜 `CardsDomainGraph.nodes`。
  - projected graph: 由 `CardsGraphModel` 生成 overview/detail domain nodes 后搜索。
  - fuzzy 使用 Fuse；semantic 使用 token coverage 和 direct text score。
  - result type 为 domain / flow / step，scope/source 为 `domain`。

### 3.3 GraphView source 分发

- `graphViewMode === 'structural'`: 使用 structural search hits/results。
- `graphViewMode === 'knowledge'`: 使用 knowledge search hits/results。
- `graphViewMode === 'domain'`: 使用 domain search hits/results，并把 domain result 的 reveal target 交回 active domain view。
- reveal 分支按 `scope` 分发：
  - structure: `selection` -> structural reveal。
  - knowledge: focus knowledge node。
  - domain: native domain focus domain node；projected domain 走结构 reveal 来驱动 domain detail。

### 3.4 Command palette

- 扩展 registry context：active view、切换 view callback、开始当前 view tour callback。
- 新增 Structural / Domain / Knowledge 三个 view switch 命令。
- PathFinder / Export / Tour 命令标题或描述表达当前 source。
- Filter/Search 仍为当前 view 工具入口。
- 不新增 global key handler；继续由现有 shortcut hook 控制键盘范围。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Domain search lib | AFK | — | 3 | domain search unit test |
| S-2 | Result contract 与 GraphView source 分发 | AFK | S-1 | 1-3 | search focused tests / typecheck |
| S-3 | View-aware command registry | AFK | — | 4, 5 | command registry unit test |
| S-4 | 文档、验证与 commit | AFK | S-1, S-2, S-3 | 1-5 | Vitest + git commit |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Search result contract | 增加 domain source 与 reveal target |
| 代码（模块/接口级） | Domain search | 支持 native / projected domain |
| 代码（模块/接口级） | GraphView wiring | 按 active source 分发 results/hits/reveal |
| 代码（模块/接口级） | Command registry | 增加 view-aware actions 和 current source 文案 |
| 测试 | Focused Vitest | 覆盖 domain search 和 command registry |
| 文档 | task 文档 | 记录需求、现状、设计、验证、交付和 commands |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无后端 API 变更。

### 6.2 数据结构变更

- `CardsSearchResult.scope` 增加 `domain`。
- `CardsSearchResult` 增加可选 `source` / `revealNodeId`。
- `CardsCommandActionContext` 增加 active view 和 view callback。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: structural / knowledge search 既有 API 继续可用。
- 前端兼容: 既有 command action ID 保留，新增 view/tour action。
- 数据兼容: 不改 persisted 数据。
- 部署兼容: 不涉及部署。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| reveal 合同和导航切片合并冲突 | 合并时需调整 | result 明确 `revealNodeId`，GraphView 改动最小 | git diff / tests |
| domain projected 与 native reveal 语义不同 | 用户定位不一致 | tests 分别覆盖 native 和 projected result | domain search tests |
| command 文案 locale 变更漏同步 | TS 或测试失败 | 复用现有 locale 字段，少增键 | Vitest / typecheck |

## 9. 回滚方案

### 9.1 回滚条件

- Search result source 分发导致结构/知识既有搜索回归。
- Command palette 无法打开或关键 action 无法执行。

### 9.2 回滚步骤

1. revert 本 commit。
2. 保留 task 文档失败结论。
3. 由总控协调导航切片 active-view 合同后重做 source wiring。

### 9.3 回滚影响

- 回滚后 domain search 和 view-aware command 不可用，恢复原行为。

## 10. 验证方案

### 10.1 构建验证

- 优先跑 focused Vitest；如时间允许运行 TypeScript 检查。

### 10.2 测试验证

- `npm test -- ua-cards-domain-search.test.ts ua-cards-knowledge-search.test.ts ua-cards-search-mode.test.ts ua-cards-command-registry.test.tsx`

### 10.3 冒烟验证

- 本 worker 不启动 dev server、不部署、不跑 compose。

### 10.4 监控观察点

- 无生产监控变更。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: Search / Command 与最小 GraphView wiring。
- 需补充事项: 无。
