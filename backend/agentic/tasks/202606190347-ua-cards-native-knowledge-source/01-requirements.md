# 01 需求分析

## 文档信息

- Task ID: 202606190347-ua-cards-native-knowledge-source
- 需求标题: Cards Knowledge 视图接入 UA 原生数据源
- 日期: 2026-06-19
- 负责人: Codex

## 背景

Cards 视图已经具备 `结构 / 领域 / 知识` 三种入口，Knowledge 画布也已经迁移到 ReactFlow，并新增了 UA 原生 Knowledge Graph adapter。当前缺口是页面加载链路仍主要从现有 `CardsGraphModel` 投影生成知识图，尚未优先消费 UA 原生 `knowledge` graph 形态的数据。

## 目标

- 为 Cards 页面新增可选 UA 原生 Knowledge Graph 加载链路。
- 原生数据可用时，Knowledge 视图优先使用原生数据。
- 原生数据不可用、未生成、404 或格式非法时，页面不得失败，继续回退到现有投影 Knowledge 图。
- 保留 diagnostics，便于后续定位数据源缺失、格式不兼容和悬空边问题。
- 保持现有结构图和领域图行为不变。

## 非目标

- 本任务不新增后端生成 UA Knowledge Graph 的能力。
- 本任务允许新增只读占位端点，用 204 表示“原生 UA Knowledge Graph 尚无内容”，避免前端探测不存在路由产生浏览器 404 console error。
- 本任务不改变 map/geojson 主加载接口。
- 本任务不重做 Knowledge 画布布局算法。
- 本任务不完整重写 NodeInfo 的原生 knowledge metadata 展示。

## 用户故事

- 作为使用 Cards Knowledge 视图的用户，我希望系统有原生 UA Knowledge Graph 数据时能直接展示原生知识图，而不是永远展示代码结构投影。
- 作为开发者，我希望原生数据源缺失或格式异常时有结构化 diagnostics，而不是让页面白屏。
- 作为后续功能开发者，我希望数据加载、adapter、UI 渲染的边界清晰，后续可接入真实后端产物。

## 输入输出

- 输入:
  - `projectId`
  - 现有 `/projects/{id}/graph/map/geojson` 响应
  - 可选 UA 原生 Knowledge Graph 响应
- 输出:
  - `CardsGraphModel`
  - 可选 `CardsKnowledgeGraph`
  - 可选 diagnostics

## 影响范围

- 前端 Cards 页面加载层。
- Cards Knowledge 视图数据选择逻辑。
- UA Knowledge adapter 与 graph contract 相关测试。

## 约束

- 必须 fail-closed：原生 graph 失败不得影响原有页面可用性。
- 不得把所有逻辑堆进 `CardsGraphView`，加载和转换边界要清晰。
- 不得修改无关脏文件。
- 必须保持中英文文案可用。

## 风险

- 如果后端当前没有对应 endpoint，前端只能先做可选加载和 fallback。
- 如果前端直接探测不存在 endpoint，真实浏览器会记录 404 console error；因此必须由后端提供稳定 204 占位端点，或由显式配置开启探测。
- 如果 endpoint 名称后续调整，需要把候选路径集中在 helper 内，避免散落。
- 如果原生 graph 很大，后续还需要性能预算和虚拟化/分层策略。

## 验收

- 原生 Knowledge Graph 可被 helper 拉取、解析并转换。
- 404 / 204 / 格式非法时回退到投影 Knowledge 图。
- 当前没有原生 graph 产物时，后端 `/projects/{id}/graph/knowledge` 返回 204，浏览器不产生 404 console error。
- Knowledge 视图优先使用传入的原生 `CardsKnowledgeGraph`。
- 现有 Cards smoke、Knowledge prototype、adapter 测试继续通过。
- 部署到 3000 后，真实页面仍可打开 Knowledge 视图且无 console error。
