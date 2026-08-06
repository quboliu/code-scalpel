# 05 交付总结与闭环

## 文档信息

- Task ID: 202606180043-ua-cards-relationship-panel
- 需求标题: Cards 选中详情加入一跳关系说明
- 日期: 2026-06-18
- 负责人: Codex

## 第一部分：变更说明

### 1. 改了什么

- 新增 `CardsRelationshipPanel`，为 layer/package/file/symbol 选中详情统一展示一跳关系。
- 每条关系行展示关系类型、另一端节点、入边/出边方向、路径说明、实体路径、scope 和聚合状态。
- 关系行点击复用现有 `onReveal`/`onPick` 导航，能定位到真实节点；portal 节点会解析回对应 package。
- 补齐中英文 locale 和关系面板样式。

### 2. 为什么这么改

Cards 画布已经有一套统一的关系边，信息框应复用同一事实源，不能为说明面板另造一套关系语义。本轮从已有 model slices 收集一跳边，保证侧栏说明与画布高亮的关系来源一致，同时为后续接入更完整的 Understand Anything 说明能力留出独立组件边界。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsRelationshipPanel.tsx` | 新增 | 统一一跳关系说明组件 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsSelectionInfoPanel.tsx` | 修改 | 在各类选中详情中挂入关系面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts` | 修改 | 增加关系说明相关中英文文案 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css` | 修改 | 增加关系面板列表、路径和空态样式 |
| `agentic/tasks/202606180043-ua-cards-relationship-panel/*` | 新增 | 任务分析、设计、验证和交付文档 |

### 4. 配置 / 接口 / 数据变更

- 配置变更：无。
- 接口变更：无。
- 数据变更：无持久化结构变更。

### 5. 风险与回滚

回滚本任务提交并重新部署 frontend。

## 第二部分：闭环验收

### 6. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 选中节点显示相关边和其他点 | 完成 | 侧栏关系面板列出当前节点的一跳边与另一端节点 |
| 每条路径有说明 | 完成 | 每条关系包含 `source -> target · relType` 路径说明和底层实体路径 |
| 复用统一关系网络 | 完成 | 数据来自 `overviewEdges`、`packageOverviewByLayer`、`detailByPackage` 的现有边 |
| 真实部署验证 | 完成 | 已部署 3000 并完成 Puppeteer 冒烟 |

### 7. 验证证据汇总

- `git diff --check` 通过。
- `npm run test -- ua-cards-model geojson-api` 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- Docker frontend 构建和重启成功。
- 3000 Cards 页面 HTTP 200。
- Puppeteer Cards 关系面板、关系行点击、Map 切换验证均通过，console error 为 0。

### 8. 最终结论

本任务已闭环。Cards 信息框现在具备一跳关系说明能力，且没有引入后端接口、配置或数据结构变化；后续可在此组件边界上继续扩展更完整的 UA 风格解释、路径分组和 AI 摘要能力。
