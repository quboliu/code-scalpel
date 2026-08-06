# 02 现状分析

## 文档信息

- Task ID: 202606200026-ua-cards-native-codegraph-source
- 需求标题: UA Cards Native CodeGraph source
- 日期: 2026-06-20
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`
- 结构模型: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`
- Knowledge native source: `cardsUaKnowledgeApi.ts` / `cardsUaKnowledgeAdapter.ts`
- Domain native source: `cardsUaDomainApi.ts` / `cardsUaDomainAdapter.ts`
- UA graph contract: `cardsUaGraphTypes.ts` / `cardsUaGraphGuards.ts`
- 后端 graph routes: `pkg/api/graph/handler.go`
- 后端 Knowledge/Domain read model: `pkg/api/graph/knowledge_graph.go`、`domain_graph.go`、相关 builder。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsGraphPage.tsx` | 拉取 GeoJSON/Knowledge/Domain 并构建 Cards model | 是 |
| `cardsModel.ts` | 将 GeoJSON 转为 `CardsGraphModel`，供 search/export/path/tour 共用 | 是 |
| `cardsUaGraphTypes.ts` | UA graph 类型词汇 | 是 |
| `cardsUaGraphGuards.ts` | UA graph runtime guard | 是 |
| `pkg/api/graph/handler.go` | 注册 graph route | 是 |
| `pkg/api/graph/knowledge_graph_types.go` | UA read model DTO | 是 |
| `pkg/api/graph/*code*` | Native CodeGraph endpoint/builder | 新增 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
CardsGraphPage
  -> fetchMapGeoJSON(projectId)
  -> buildUaCardsModel(geojson)
  -> CardsGraphView(model)
  -> search/export/path/tour/selection 统一消费 CardsGraphModel
```

Knowledge/Domain 可选链路:

```text
CardsGraphPage
  -> fetchOptionalCardsUaKnowledgeGraph / fetchOptionalCardsUaDomainGraph
  -> native loaded 时传给对应 canvas/搜索/tour
  -> missing/invalid/request_error 时不阻塞 structural
```

后端 native read model 链路:

```text
GET /api/v1/projects/:id/graph/knowledge|domain
  -> auth middleware + project authorization
  -> latestGraphAnalysisVersion
  -> getCardsUaKnowledgeBaseGraph
  -> neo4j.GetProjectKnowledgeFacts
  -> BuildCardsUaKnowledgeGraph / BuildCardsUaDomainGraph
```

### 2.2 关键调用说明

- `CardsGraphPage` 当前必须先获得 GeoJSON，否则 `status=empty/error`。
- `buildUaCardsModel` 内部从 GeoJSON feature 的 `district/building/symbol/relEdge` 推导 package/file/symbol/relation。
- `CardsGraphView` 的结构搜索、路径、导出和 tour 全部依赖 `CardsGraphModel`，因此 Native CodeGraph 最稳妥的切入点是仍生成同一个 model。

## 3. 当前实现机制

### 3.1 功能行为

- Structural: 使用 Map GeoJSON 派生模型。
- Knowledge: 优先 native KnowledgeGraph，缺失时从 structural model 投影。
- Domain: 优先 native DomainGraph，缺失时回退到结构派生/不可用提示。

### 3.2 关键逻辑

- `buildUaCardsModel` 做了关系投影：若符号超过 render limit，会把关系聚合到文件节点。
- `CardsGraphModel` 已包含 package/file/symbol、relations、neighbors、edgeIds、project meta、issues。
- `cardsUaGraphTypes.ts` 已经有 `CardsUaCodeGraph` 类型，但没有前端 API/adapter，也没有后端 endpoint。

### 3.3 已有保护/约束

- Knowledge/Domain source 会把 404/501/204 视作 missing，不阻塞页面。
- malformed JSON / invalid schema 会转为 diagnostics 和 warning issue。
- 后端 routes 已统一放在鉴权 group 内。

## 4. 已知问题

- Structural source 不是 native optional source，缺少与 Knowledge/Domain 同等级的 source contract。
- `CardsGraphPage` 同时请求 GeoJSON 和 native sources，GeoJSON 缺失会让 structural 空，而不是先尝试 native code。
- 当前 UA CodeGraph type 未明确 package/file/symbol 结构角色，直接靠 UA node type 不足以恢复 Cards structural 模型。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards structural source。
- Graph API read model。
- Neo4j code facts。

### 5.2 相关接口

- 既有: `/api/v1/projects/:id/graph/knowledge`
- 既有: `/api/v1/projects/:id/graph/domain`
- 既有 fallback: `/api/v1/projects/:id/graph/map/geojson`
- 新增: `/api/v1/projects/:id/graph/code`

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无新增表。
- 复用 Neo4j 的 `Entity`、`Package`、`File`、关系事实。

## 6. 上下游影响

### 6.1 上游依赖

- `neo4j.GetProjectKnowledgeFacts` 需要返回 package、file、symbol 和关系节点。
- 项目权限和最新 code_analysis 版本读取保持不变。

### 6.2 下游影响

- 下游 Cards structural 功能继续消费 `CardsGraphModel`，不应感知 native/fallback 差异。
- WarningBanner 可显示 native source diagnostics。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: Structural 缺少 Native CodeGraph source。
- 后续设计重点: 后端提供 UA-shaped CodeGraph；前端增加 optional fetch/adapter；Page 调整为 native-first, GeoJSON fallback。
