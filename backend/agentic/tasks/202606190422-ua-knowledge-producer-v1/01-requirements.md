# 01 需求分析

## 文档信息

- Task ID: 202606190422-ua-knowledge-producer-v1
- 需求标题: UA KnowledgeGraph 读模型 producer 第一版
- 日期: 2026-06-19
- 负责人: Codex

## 背景

Cards Knowledge 视图已经具备 ReactFlow 画布、UA graph contract、adapter 和 optional source 加载链路。当前后端 `/api/v1/projects/:id/graph/knowledge` 只是 204 占位端点，表示“尚无 UA KnowledgeGraph 读模型”。用户已明确：Neo4j 是统一唯一事实源，不能引入第二事实源。因此下一步应从 Neo4j 事实源派生 UA KnowledgeGraph 读模型。

## 目标

- 将 `/api/v1/projects/:id/graph/knowledge` 从 204 占位升级为返回第一版 UA `kind: "knowledge"` graph JSON。
- 读模型从现有 Neo4j-backed graph service 派生，不新增第二事实源。
- 返回 shape 必须符合前端 `CardsUaKnowledgeGraph` guard，可直接被已有 adapter 消费。
- 保留现有项目读取鉴权。
- 第一版以可用、稳定、可测试为目标，后续再补 LLM 摘要、claim/source 等深语义。

## 非目标

- 本任务不新增数据库表或持久化 materialized view。
- 本任务不引入 LLM 实时生成。
- 本任务不替换 Neo4j 事实源。
- 本任务不完整实现 UA 的 claim/source 语义抽取。
- 本任务不重做前端 Knowledge 画布。

## 用户故事

- 作为用户，我打开 Cards Knowledge 视图时，希望它能优先消费后端从 Neo4j 派生出的 UA KnowledgeGraph，而不是永远回退本地投影。
- 作为开发者，我希望 `/graph/knowledge` 返回稳定 schema，便于前端、测试和后续 producer 迭代。
- 作为架构维护者，我希望 Neo4j 仍是唯一事实源，UA KnowledgeGraph 只是读模型。

## 输入输出

- 输入:
  - `projectId`
  - `userId`
  - Neo4j-backed `GraphResponse`
- 输出:
  - `CardsUaKnowledgeGraph` compatible JSON:
    - `version`
    - `kind: "knowledge"`
    - `project`
    - `nodes`
    - `edges`
    - `layers`
    - `tour`

## 影响范围

- 后端 graph API。
- Cards Knowledge optional source。
- 相关后端和前端 contract 测试。

## 风险

- 直接使用通用 graph API 的 `max_nodes` 可能无法覆盖超大项目全量节点；第一版需要明确上限与后续缓存/分页策略。
- Neo4j 原始节点类型和 UA knowledge 节点类型不是一一对应，需要保守映射。
- 若返回空 graph，前端仍会 fallback；但第一版应尽量返回可用节点。

## 验收

- `/api/v1/projects/:id/graph/knowledge` 对有权限项目返回 200 和合法 UA knowledge graph。
- Graph 至少包含从 Neo4j 节点派生的 `article/entity/topic` 类节点与 knowledge 边。
- 前端 source helper 能加载该 graph 并不回退。
- 相关 Go 测试、前端 adapter/source 测试通过。
- 部署后真实 3000 Cards Knowledge 视图可渲染，console error 为 0。
