# 设计方案

## 候选方案

### 方案 A：只在前端根据 Knowledge 节点生成 tour

优点：不用改后端。

缺点：继续丢弃 UA graph 顶层 `tour` 字段，无法对标 UA schema，也让前端承担 producer 职责。

结论：不采用。

### 方案 B：后端生成真实 tour，前端只保留并消费

优点：符合 UA KnowledgeGraph schema；前端消费读模型，职责清晰；后续可把启发式算法替换为 LLM / 持久化产物。

缺点：需要同时改后端和前端。

结论：采用。

## 最终方案

1. 后端把 `buildCardsUaKnowledgeTour` 改为接收 `nodes/edges/layers`。
2. 生成逻辑对齐 UA 启发式 tour：
   - 按 node type 区分 `concept-like` 与普通节点。
   - 用边计算入度与拓扑顺序；循环或孤立节点按稳定排序补齐。
   - 有 layer 时按拓扑顺序生成 layer 步骤。
   - 无 layer 时按固定批次生成步骤。
   - claim/topic/source 等语义节点可作为 Knowledge Concepts 步骤。
3. 语义资产合并后重新生成 tour，确保新加入的 Lexicon、Insight、Profile、Space 文档也进入导览。
4. 前端 `CardsKnowledgeGraph` 增加 `tour` 字段，adapter 保留并过滤 UA tour。
5. `CardsLearnPanel` 改为接收外部 `tourSteps`，默认结构图仍用 `buildCardsTourSteps`。
6. `useCardsTour` 改为消费通用 tour step nodeIds，而不是直接依赖 `model.layers`。
7. `CardsGraphView` 根据当前模式选择 tour：
   - structural/domain：使用结构图 tour。
   - knowledge：使用 native Knowledge tour。

## 数据结构

- 新增前端 `CardsKnowledgeTourStep`，字段对齐 UA `CardsUaTourStep`。
- 扩展 `CardsTourReference.kind` 支持 `knowledge`。
- `CardsTourStep` 增加可选 `metricLabel`，避免 Knowledge tour 在 UI 中误显示为“文件数”。

## 验证方案

- Go：`go test ./pkg/api/graph -run 'KnowledgeGraph|CardsUaKnowledge'`
- 前端：`cd web/app && npm test -- ua-cards-knowledge-native-adapter.test.ts ua-cards-learn-panel-parity.test.tsx ua-cards-tour-highlight.test.tsx`
- 构建：`cd web/app && npm run build`
- 部署：`docker compose -f deployments/docker-compose.yml up -d --build server frontend`
- 症状级验证：真实 3000 页面切到 Cards Knowledge 模式，打开学习模式并启动导览，断言 Knowledge 节点选中、LearnPanel 展示原生 tour、console error 为 0。

## 回滚方案

本切片不改数据库 schema。如出现问题，可回滚当前提交；前端仍可 fallback 到结构图 projection，后端接口仍保留原 schema。
