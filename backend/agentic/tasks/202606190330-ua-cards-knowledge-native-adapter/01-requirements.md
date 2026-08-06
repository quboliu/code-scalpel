# 01 需求分析

## 文档信息

- Task ID: 202606190330-ua-cards-knowledge-native-adapter
- 需求标题: UA 原生 knowledge graph adapter 的 lib/test 切片
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: 用户直接编码子任务

## 1. 需求背景

### 1.1 业务背景

Cards 图谱视图已有 Knowledge 画布与现有 `CardsKnowledgeGraph` 渲染结构，但 UA 原生 `CardsUaKnowledgeGraph` 还缺少一个 lib 层 adapter，导致原生 article/entity/topic/claim/source 知识图谱不能稳定投影到既有画布结构。

### 1.2 触发原因

用户要求在独立工作区实现 UA 原生 knowledge graph adapter 的 lib/test 垂直切片，并明确禁止修改主 UI 热点文件。

### 1.3 当前痛点

- UA knowledge graph 类型和 guard 已存在，但没有转换到 `CardsKnowledgeGraph` / `CardsKnowledgeGraphInput` 的 adapter。
- 现有 knowledge 边词表缺少用户要求的 `mentions` 与 `links_to`。
- 对缺失 source/target 的边必须 fail-closed 地跳过或诊断，不能制造悬空边。

## 2. 目标与非目标

### 2.1 目标

- 新增 Cards lib adapter，将合法 `CardsUaKnowledgeGraph` 转成可渲染的 `CardsKnowledgeGraph`。
- 支持 `article/entity/topic/claim/source` 节点与 `cites/contradicts/builds_on/exemplifies/categorized_under/authored_by/mentions/links_to` 边。
- 非法 graph 必须由 guard 拦截；缺失端点的边必须稳定跳过并产出 diagnostic。
- 输出节点、边、颜色、半径、degree 与排序必须 deterministic。
- 补充 Vitest 覆盖合法转换、悬空边诊断、排序稳定、selection helper 复用。
- 运行目标测试与 `npx tsc --noEmit`。

### 2.2 非目标

- 不修改 `CardsGraphView.tsx`、`CardsHeader.tsx`、`CardsMobileControls.tsx`、CSS、部署脚本。
- 不接入真实后端数据流。
- 不重构现有 Cards Knowledge 画布或 force layout。
- 不合并 main。

## 3. 用户故事（User Stories）

1. 作为 Cards knowledge 画布使用者，我希望 UA 原生 knowledge graph 能转换成现有渲染结构，以便后续 UI 接入不需要重写画布。
2. 作为图谱数据生产者，我希望 article/entity/topic/claim/source 与知识边词表被完整接受，以便 UA 输出可以被前端边界识别。
3. 作为维护者，我希望非法 graph 和悬空边 fail-closed，以便错误数据不会进入画布形成不可解释的悬空关系。
4. 作为测试维护者，我希望 adapter 输出排序、id、颜色、degree 稳定，以便回归测试能发现不兼容变更。
5. 作为功能集成者，我希望转换结果可以直接复用 `applyCardsKnowledgeSelection`，以便现有选择态行为不分叉。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 本任务边界与验收要求。
- 系统输入: 现有 `cardsUaGraphTypes.ts`、`cardsUaGraphGuards.ts`、`cardsKnowledgeGraph.ts`。
- 依赖输入: Vitest、TypeScript 配置。

### 4.2 输出

- 页面/接口输出: 无直接页面改动。
- 数据输出: 新增 adapter 返回 `CardsKnowledgeGraph` 与 diagnostics。
- 日志/指标输出: 无运行时日志；测试验证输出记录在 `04-verification.md`。

## 5. 影响范围

### 5.1 涉及模块

- Cards graph lib 的 UA graph 类型、guard 与 knowledge graph adapter。
- Cards 前端 Vitest 测试。

### 5.2 涉及接口

- 新增 lib 导出函数与 diagnostic 类型。
- 可能补齐 UA knowledge edge type 词表。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无数据库或持久化变更。

### 5.5 涉及部署/运维

- 无部署脚本或运维变更。

## 6. 约束条件

- 技术约束: 必须使用现有 guard 和 `CardsKnowledgeGraph` 结构；不得绕过 fail-closed 边界。
- 时间约束: 完成本任务最小闭环。
- 兼容性约束: 现有 `buildCardsKnowledgeGraph` 和画布测试不能回退。
- 安全/权限约束: 不改部署脚本，不触碰 UI 热点文件。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 直接扩展 knowledge 节点/边类型影响现有排序 | 现有测试快照或渲染顺序变化 | 中 | 新类型追加排序权重，不改变已有 layer/package/file/symbol 与现有边类型顺序 |
| 悬空边误入 graph.edges | 画布选择态、布局或统计出现不一致 | 中 | adapter 建 nodeById 后校验端点，跳过并产出 diagnostic |
| 非法 graph 被 adapter 宽松接受 | fail-open 数据进入 UI | 低 | adapter 入口接收 `unknown`，先调用 `parseCardsUaKnowledgeGraph` |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 合法 knowledge graph 可转换 | Vitest 断言节点、边、stats、颜色、degree、半径符合预期 | US-1, US-2 |
| AC-2 | 非法 graph fail-closed | 未通过 guard 的输入返回空 graph 与 invalid diagnostic | US-3 |
| AC-3 | 悬空边不制造渲染边 | 缺失 source/target 的边被跳过并产出 diagnostic | US-3 |
| AC-4 | 排序与 id 稳定 | 相同语义不同输入顺序输出同一节点/边 id 序列 | US-4 |
| AC-5 | 选择态可复用 | `applyCardsKnowledgeSelection` 对 adapter 输出能高亮一跳邻居 | US-5 |
| AC-6 | 验证通过 | 目标 Vitest 与 `npx tsc --noEmit` 成功 | US-1 至 US-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，按用户给定边界执行。
- 是否存在阻塞: 无。
