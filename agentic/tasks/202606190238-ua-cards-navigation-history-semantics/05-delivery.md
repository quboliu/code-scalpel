# 05 交付总结与闭环

## 文档信息

- Task ID: 202606190238-ua-cards-navigation-history-semantics
- 需求标题: Cards 视图导航与访问历史语义对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 将 Cards 节点访问历史从“完整导航 context 栈”改为“节点 id 栈”。
- 保留 `CardsNavigationContext` 作为当前上下文描述和 UI 兼容层。
- `useCardsNavigation` 现在将层级位置和节点访问历史分离：层级 back 只改层级，节点 history back 回到上一个访问节点。
- 补充纯函数和 hook 行为测试。

### 2. 为什么这么改

- UA 原生 Dashboard 将 `navigationLevel / activeLayerId` 和 `nodeHistory` 分开维护。本地原实现把 layer/package/selected node 混在同一个 history context，导致“上一层”和“上一个访问节点”语义不清。
- 这次改造先建立清晰域模型，避免后续 DomainGraph / KnowledgeGraph 接入时继续把状态堆到同一个栈里。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNavigationHistory.ts` | 修改 | 新增节点 history push/pop/jump 和 node id -> context 派生 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts` | 修改 | hook 内部改用 node history，层级状态独立维护 |
| `web/app/src/__tests__/codesets/ua-cards-navigation-history.test.ts` | 修改 | 补充纯函数和 hook 级行为测试 |
| `agentic/tasks/202606190238-ua-cards-navigation-history-semantics/*` | 新增 | 任务文档、验证和交付记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否
- 详情: 无

#### 4.2 接口变更

- 是否有: 否
- 详情: 无后端接口变更

#### 4.3 数据变更

- 是否有: 否
- 详情: 仅前端内存状态语义调整

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要。该任务影响 Cards 核心导航交互。

#### 5.2 回滚方式

- revert 本任务提交。

### 6. 已知限制

- 本任务只完成 structural Cards 视图的导航/history 语义拆分；DomainGraph / KnowledgeGraph 正式接入后的专属 history 行为仍需后续切片验证。
- 现有 UI 仍沿用 `CardsNavigationHistoryStrip` 的 context 展示接口；底层已改为 node id history，后续可继续收敛命名。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 导航语义拆分 | 完成 | 层级导航和节点访问历史已分离 |
| UA 语义对齐 | 完成 | 对齐 UA `navigationLevel` 与 `nodeHistory` 分离方向 |
| 测试覆盖 | 完成 | 纯函数和 hook 行为均有测试 |
| 部署验证 | 完成 | 已部署到 3000 并做 live 冒烟 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | `ua-cards-navigation-history.test.ts` 覆盖纯层级跳转不进入节点 history |
| AC-2 | 满足 | 单测和 live 验证覆盖 search/reveal 进入正确 layer/package |
| AC-3 | 满足 | 单测和 live 验证覆盖 history back 回到上一个节点，层级 back 不污染 history |
| AC-4 | 满足 | `npm test`、`npx tsc --noEmit` 通过 |
| AC-5 | 满足 | 3000 live 验证 `CONSOLE_ERRORS: 0` |

### 9. 验证证据汇总

- `npm test -- src/__tests__/codesets/ua-cards-navigation-history.test.ts`: 8 tests passed。
- 相邻 Cards 测试: 3 files / 15 tests passed。
- `npx tsc --noEmit`: passed。
- `npm run lint`: passed，只有既有 warning。
- `scripts/deploy-frontend-cached.sh`: frontend rebuilt and started。
- Live screenshot: `/tmp/ua-cards-navigation-history-live.png`。
- Live `NAV_VERIFY`: history 0 -> 1 -> 0，`CONSOLE_ERRORS: 0`。

### 10. 遗留问题

- 无阻塞遗留。后续需要在 KnowledgeGraph / DomainGraph 正式接入时复用并扩展这套导航语义。
