# 01 需求分析

## 文档信息

- Task ID: 202606191337-ua-cards-native-domain-graph
- 需求标题: Cards UA Native Domain Graph 接入
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 视图全量对标持续迭代

## 1. 需求背景

Cards 视图已经支持 `structural`、`domain`、`knowledge` 三种模式。Knowledge 模式已接入后端 UA-shaped native graph；Domain 模式目前仍主要从前端 structural model 投影，PathFinder 也显示 unsupported。要继续对标 Understand Anything，需要让 Domain 模式也具备 native read model、数据源状态、路径能力和导出基础。

## 2. 目标与非目标

### 2.1 目标

- 后端新增 Cards UA DomainGraph read model endpoint。
- 前端 optional fetch native DomainGraph，失败时继续降级到 structural projection。
- Domain view 可优先使用 native graph 渲染 domain/flow/step。
- Domain PathFinder 不再是 unsupported，而是使用 native domain graph 的节点和边。
- 增加 focused tests 覆盖后端 DTO、前端 guard/adapter/API 与 PathFinder source。

### 2.2 非目标

- 本轮不重构全部 Domain 交互成最终 100% UA 形态。
- 本轮不引入数据库新表。
- 本轮不改变现有 map 色块视图。

## 3. 用户故事

1. 作为用户，我切到 Domain view 时，希望看到由后端知识图谱派生出的领域/流程/步骤，而不是纯前端临时投影。
2. 作为用户，我希望 Domain view 中的 PathFinder 可以选择 domain/flow/step 节点并高亮路径。
3. 作为维护者，我希望 DomainGraph 与 KnowledgeGraph 一样有明确 API、校验、adapter 和 fallback。

## 4. 影响范围

- 后端 graph API route / handler / service / DTO / tests。
- 前端 Cards page fetch 状态。
- Frontend UA graph guard / adapter / Domain canvas / PathFinder / export tests。

## 5. 风险点

| 风险点 | 影响 | 概率 | 应对 |
| --- | --- | --- | --- |
| Domain 数据语义不够业务化 | 只能达到结构域初版 | 中 | 本轮先从 package/file/symbol 和 lexicon domain 派生，后续可用 profile/LLM enrich |
| 前端 native/fallback 双路径复杂 | 交互回归 | 中 | 保持 fallback，不删除现有 structural domain projection |
| payload 过大 | 首屏慢 | 中 | 复用 Knowledge max nodes 与节点上限，后续 payload budget 独立处理 |
| PathFinder 与画布节点 id 不一致 | 路径高亮失效 | 中 | adapter 负责稳定 id，canvas 用同一 graph 数据 |

## 6. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 后端 endpoint | `/projects/:id/graph/domain` 返回 UA DomainGraph 或 204/错误 |
| AC-2 | 前端 optional source | native domain 加载成功时优先使用，失败时 fallback 不阻断页面 |
| AC-3 | Domain PathFinder | Domain mode 下 PathFinder 有节点和边，不再显示 unsupported |
| AC-4 | 验证闭环 | 后端/前端 focused tests、构建或必要冒烟通过 |

## 7. 结论

- 是否进入现状分析: 是
- 是否存在阻塞: 等待并行 explorer 输出以细化实现切片，但不阻塞文档与初步设计。
