# 03 方案设计

## 候选方案

### 方案 A: 前端继续从 map/geojson 投影

- 优点: 已经可用。
- 缺点: `/graph/knowledge` 永远不是原生源，无法推进 UA 全量对标。

### 方案 B: 后端实时从 `GetProjectGraph` 派生 UA KnowledgeGraph

- 优点: 不新增事实源，不改数据库，能快速形成真实 producer。
- 缺点: 第一版仍受 `max_nodes` 与实时查询性能约束。

### 方案 C: 新增持久化 materialized view

- 优点: 性能最好，适合最终形态。
- 缺点: 涉及 DB schema、worker、版本失效和重建，本任务范围过大。

## 最终方案

采用方案 B，作为第一版 producer。后续再升级为方案 C。

## 映射策略

- Neo4j / GraphResponse node -> UA knowledge node:
  - 文件、模块、包等结构性节点优先映射为 `article`。
  - 函数、方法、类、接口、类型、常量、变量等代码实体映射为 `entity`。
  - 包、目录、框架、社区等聚合概念可映射为 `topic`。
  - 第一版不主动生成 `claim` / `source`，除非现有数据中已有明确来源字段。
- Neo4j edge -> UA knowledge edge:
  - 调用、引用、依赖、读写等关系映射为 `mentions` 或 `links_to`。
  - 包含/层级关系映射为 `categorized_under`。
  - 依赖/继承等语义依赖映射为 `builds_on`，实现关系映射为 `exemplifies`。
  - `RELATED` / `SIMILAR_TO` 映射为 UA 原生 knowledge `related`。
  - 其它未知关系保守映射为 `links_to`。

## 输出稳定性

- 节点按 type order + name + id 排序。
- 边按 type order + source + target 排序。
- id 保留原 graph node id，避免前端无法反查。
- `summary`、`tags`、`complexity` 必填，不能让前端 guard 失败。

## 性能策略

- 第一版复用 `GetProjectGraph` 缓存，设置 producer 内部上限。
- 不在请求内调用 LLM。
- 后续将读模型物化到 artifact/space 或新表，由 worker 按 analysis version 重建。

## 变更点

- 后端:
  - 新增 UA KnowledgeGraph DTO。
  - 新增 producer 函数。
  - `GetCardsUaKnowledgeGraph` 返回 graph response。
  - 测试 200、鉴权、schema 基础字段。
- 前端:
  - 原有 source helper 无需改，后端直接返回 graph 对象。
  - Knowledge graph contract 接受 UA 原生 `related` 边，避免后续接 UA 原生产物时被 guard 误拒。

## 验证方案

- `go test ./pkg/api/graph`。
- 前端 source/helper/adapter 相关 Vitest。
- `npx tsc --noEmit`。
- 部署 server 和 frontend。
- 真实 3000 浏览器验证 Cards Knowledge 视图，确认 console error 为 0。

## 回滚

- revert 本任务 commit。前端回到 204 fallback 机制。

## 高风险附加说明

- 风险评估: 新增只读 API 输出内容从 204 变为 200 JSON，影响仅 Cards optional source；鉴权沿用项目读取权限。
- 回滚方案: revert 后恢复 204，占位端点继续可用。
- 灰度建议: 观察 `/graph/knowledge` latency、payload size、5xx 和前端 adapter diagnostics。
- 监控观察点: graph 节点/边数量、响应大小、浏览器 console error、Cards Knowledge 渲染耗时。
