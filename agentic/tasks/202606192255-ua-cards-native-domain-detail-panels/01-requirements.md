# 01 需求分析

## 文档信息

- Task ID: 202606192255-ua-cards-native-domain-detail-panels
- 需求标题: UA Cards Native Domain 详情 Panel 补全
- 日期: 2026-06-19
- 负责人: Worker B / Codex
- 关联需求/工单: 总控 task `202606192243-ua-cards-full-parity-no-mobile`

## 1. 需求背景

UA 源码对照审计指出当前 Cards sidebar 只接 `selection` / `knowledgeSelection`，缺少 `domainSelection` 与 Domain 专属详情 panel。UA 参考实现的 `NodeInfo` 中有 `DomainNodeDetails`，会在选中 domain / flow / step 时展示完整业务域信息。

## 2. 目标与非目标

### 2.1 目标

- 为 native domain graph 补 `domainSelection` 与 `CardsDomainInfoPanel`。
- Domain panel 展示摘要、类型、指标、关系、metadata/source。
- 保持 structural / knowledge panel 不退化。
- 修正 knowledge relation reveal 接线，使其留在 knowledge view 内选中 knowledge node，不走 structural reveal。
- 写 focused panel tests，并完成 commit；不 push、不部署、不跑 compose。

### 2.2 非目标

- 不做移动端专门适配。
- 不重构 CardsGraphView / navigation / export / search。
- 不改后端接口、数据库或生产配置。

## 3. 用户故事（User Stories）

1. 作为代码图谱使用者，我希望点击 native domain 节点后看到业务域摘要、类型和关系，以便判断业务边界。
2. 作为代码图谱使用者，我希望点击 native flow 节点后看到入口点、步骤关系和 metadata，以便理解业务流程。
3. 作为代码图谱使用者，我希望点击 native step 节点后看到实现来源和行号，以便定位代码。
4. 作为知识图谱使用者，我希望点击 knowledge relation 后仍在 knowledge view 选中目标知识节点，以便不被错误跳回 structural view。
5. 作为并行开发 worker，我希望本切片最小接线，以便降低与 navigation/export/search worker 的冲突。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 在 native domain graph 或 knowledge panel 关系行中点击节点/关系。
- 系统输入: `CardsDomainGraph`、`CardsDomainFlowNode`、`CardsKnowledgeGraph`。
- 依赖输入: UA 参考源码 `NodeInfo` / `DomainNodeDetails`。

### 4.2 输出

- 页面输出: sidebar info tab 显示 native Domain 详情 panel；knowledge relation 点击保持 knowledge selection。
- 数据输出: 无持久化数据输出。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

- `CardsSidebar.tsx`
- `CardsGraphView.tsx` 最小 prop 接入
- `components/panels/*`
- `lib/*Info*.ts` / `cardsDomainGraph.ts` / `cardsUaDomainAdapter.ts`
- `lib/locales.ts`
- panel 相关 tests

## 6. 约束条件

- 使用独立 worktree `feat/ua-cards-detail-panels`。
- 不 revert 其他 worker 改动。
- 不做移动端专门适配。
- 不 push、不部署、不跑 compose。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Domain selection 与 structural selection 混用 | panel 显示错误对象 | 中 | `domainSelection` 独立传入 sidebar |
| knowledge relation 复用 structural reveal | 点击 relation 后跳错视图 | 中 | sidebar 增加 `onKnowledgeReveal` 并传 `focusProjectNode` |
| GraphView 合并冲突 | 并行开发受阻 | 中 | 只加 memo/prop，不改 navigation/export/search 主逻辑 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Native Domain panel | domain / flow / step 有专属详情展示 | US-1, US-2, US-3 |
| AC-2 | Knowledge reveal | relation 点击调用 knowledge reveal，不调用 structural reveal | US-4 |
| AC-3 | 不退化 | structural / knowledge 现有 panel tests 通过或未受影响 | US-4 |
| AC-4 | 边界 | 不做移动端、部署、compose、push | US-5 |
| AC-5 | Git 闭环 | 有本任务 commit hash | US-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
