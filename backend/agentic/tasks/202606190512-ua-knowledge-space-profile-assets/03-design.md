# 03 方案设计

## 候选方案

### 方案 A：graph service 直接读 Space/Profile models

- 优点：不耦合 space HTTP API，延迟低，容易测试。
- 缺点：需要在 graph 包内了解 Space 数据结构。

### 方案 B：graph service 调用 space service

- 优点：复用既有内容读取逻辑。
- 缺点：跨 API service 耦合，可能带入权限/DTO/副作用。

### 方案 C：先生成持久化 UA 文档读模型

- 优点：长期性能最好。
- 缺点：涉及 schema / worker，本轮范围过大。

## 最终方案

采用方案 A。

Graph service 直接用 GORM 查询 Space / Profile 表，不反向调用 Space HTTP/API service。文档内容覆盖 `ContentText` 与 inline blob；object blob-only 文档本轮跳过，避免 graph service 引入 MinIO blob reader 依赖。

## 文档映射

- Profile Card -> UA `source`
  - ID：`source:profile-card:<space-item-id>`
  - `summary`：markdown 去格式后的短摘要。
  - `knowledgeMeta.assetKind=profile_card`
  - `knowledgeMeta.path`
  - `knowledgeMeta.excerpt`
- Space 文档 -> UA `article`
  - ID：`article:space:<space-item-id>`
  - `summary`：markdown 去格式后的短摘要。
  - `knowledgeMeta.assetKind=space_document`
  - `knowledgeMeta.path`
  - `knowledgeMeta.excerpt`

## 读取策略

- Profile Card：
  - 主路径：latest succeeded `artifact_runs(track=profile,status=succeeded,space_item_id IS NOT NULL)`。
  - fallback：旧 `profile_role=project_profile` Space file，优先中文。
  - 排序：`finished_at DESC NULLS LAST, updated_at DESC, created_at DESC`。
- Space 文档：
  - latest succeeded profile artifact 的 `analysis_version` 用作 artifact path version。
  - 只取 `artifacts/<analysis_version>/...` 或非 artifact path。
  - 排除 `artifacts/%/lexicon/%` 和 `artifacts/%/profile/%`。
  - 只取 markdown、project visibility、live current revision。

## 边策略

- Profile Card -> Graph Insights source：`cites`，如果 source 节点存在。
- Space 文档 -> 相关 file/article：`mentions`，只做 path 精确或后缀匹配。
- Space 文档 -> Lexicon term：本轮可选；若实现复杂则延后。

## 限量策略

- Profile Card：最多 1 个。
- Space 文档：最多 24 个。
- 单节点 `summary` 最多 240 字符。
- `knowledgeMeta.excerpt` 最多 1200 字符。
- DB 查询层 content 最多截取 8192 字符，避免把大文档整段拉入 producer。

## 实施切片

1. 调研 Profile / Space 读取模型和前端展示能力。
2. 新增文档资产 loader 和纯 builder。
3. 合并到 `loadCardsUaSemanticAssets`。
4. 增加单元测试。
5. 部署 3000 并做 API / 前端症状级验证。

## 后续切片

- 为 native Knowledge node 增加详情面板，展示 `knowledgeMeta.excerpt/path/assetKind`。
- 让 `cardsUaKnowledgeAdapter` 显式保留 `excerpt`，优先级可为 `content -> excerpt -> summary -> tags`。

## 回滚

revert 本任务 commit；KnowledgeGraph 回到 Neo4j + Lexicon + Insights。

## 高风险附加说明

- 风险评估：只读 DB 查询和 markdown 摘要化，无 schema 变更。
- 回滚方案：revert commit。
- 灰度建议：观察 `/graph/knowledge` payload 体积、节点数、响应耗时、浏览器 console。
- 监控观察点：文档节点数量、文档节点内容长度、Knowledge canvas render count。
