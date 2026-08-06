# 方案设计

## 候选方案

### 方案 A：完全复制 UA 当前行为

两种模式继续走同一个 fuzzy engine，只保留按钮。

优点：最贴近 UA 当前源码，实现最小。

缺点：本地按钮仍然缺少实际差异，后续全量对标时会留下明显功能债。

### 方案 B：前端实现图谱上下文语义搜索

Fuzzy 保持直接文本匹配；Semantic 使用同一个 Cards 图谱模型构造上下文词袋，纳入 package、file、symbol、relation、入边/出边、邻居节点等信息进行排序与高亮。

优点：不依赖后端新能力，能够让 Semantic 成为真实能力，并且符合我们“知识图谱数据接入 UA 交互”的方向。

缺点：不是 embedding 语义搜索，需要在文案中明确。

### 方案 C：接入后端 embedding / LLM

通过后端生成向量或大模型检索结果。

优点：语义能力最强。

缺点：涉及后端接口、存储、并发、缓存、成本与部署，超过本轮切片。

## 最终方案

采用方案 B。

## 设计要点

- 增加 `SearchMode` 参数，让 `buildSearchHits` 和 `buildSearchResults` 同时消费搜索模式。
- Fuzzy：
  - 保持当前直接文本 `includes` 逻辑与排序特征。
- Semantic：
  - 对查询做 token 化。
  - 为每个 selection 构造上下文文本：
    - layer：layer 名称、包名、文件名、统计信息。
    - package：包名、layer 名称、文件名、符号名、统计信息。
    - file：文件名、路径、package 名称、符号名、符号类型、统计信息。
    - symbol：符号名、类型、文件路径、package 名称、入边/出边类型、邻居符号名。
  - 用 token 覆盖率、label 命中、detail 命中、上下文命中、符号度数等信号计算 relevance。
  - 返回最多 5 个结果，保持 UA dropdown 交互密度。
- 画布高亮：
  - Fuzzy 按直接文本命中高亮。
  - Semantic 按相同上下文评分命中高亮，并继续补亮祖先 file/package，保证定位不丢上下文。
- 文案：
  - 中文说明“语义模式基于图谱上下文排序”。
  - 英文说明“Semantic mode ranks by graph context”。

## 实施切片

1. 扩展搜索工具函数签名与评分逻辑。
2. 更新 `CardsGraphView` 调用点，把 `searchMode` 纳入 memo 依赖。
3. 更新文案。
4. 补单元测试覆盖 Fuzzy / Semantic 分流与上下文命中。
5. 构建、部署、真实前端冒烟。

## 兼容性

- Fuzzy 保持原行为。
- SearchMode 类型不变。
- 无后端 API 与数据结构变更。

## 回滚方案

回滚本任务 commit 即可恢复到单一文本搜索实现。

## 验证方案

- 运行目标单元测试。
- 运行 TypeScript 检查。
- 运行前端生产构建。
- 部署到 3000。
- 使用真实浏览器验证 Cards 页面打开、搜索输入、模式切换、结果渲染、console error。
