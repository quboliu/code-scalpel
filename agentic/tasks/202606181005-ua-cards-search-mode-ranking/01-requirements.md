# 需求分析

## 背景

Cards 视图正在持续对标 Understand Anything。当前搜索栏已经有 `Fuzzy / Semantic` 两个模式按钮，但本地实现只把模式用于展示文字，搜索结果排序与画布高亮没有消费 `searchMode`。UA 源码也保留了 Semantic 入口，但 store 注释说明当前两种模式都走同一个 fuzzy engine，Semantic 是 embeddings 可用后的预留位。

## 目标

- 保留 UA 原生的 Fuzzy / Semantic 交互形态。
- 让本地 Cards 的 `Semantic` 模式成为真实可解释的图谱上下文搜索，而不是纯展示状态。
- Fuzzy 模式继续保持当前文本匹配行为，避免破坏既有使用习惯。
- 搜索结果 dropdown、画布节点高亮、搜索计数都必须与当前模式一致。
- 中英文文案同步说明当前 Semantic 是基于图谱上下文的排序，不声称使用 embedding。

## 非目标

- 本轮不接入后端 embedding、向量库或大模型在线检索。
- 本轮不改搜索栏视觉结构，不重做 UA 顶栏。
- 本轮不改变导航、drill in、Path Finder、过滤器逻辑。

## 用户故事

- 作为使用者，我切到 Fuzzy 时，期望按名称、路径、类型等直接文本匹配快速定位节点。
- 作为使用者，我切到 Semantic 时，期望搜索能利用 package / file / symbol 的上下文和关系信息，把语义相关的结果排到前面。
- 作为使用者，我搜索后希望画布高亮与结果列表一致，而不是列表一种逻辑、画布另一种逻辑。

## 输入输出

- 输入：搜索关键词、搜索模式、Cards 图谱模型。
- 输出：模式相关的搜索结果、节点高亮集合、结果计数。

## 影响范围

- Cards 前端搜索工具函数。
- Cards 视图中搜索结果与节点高亮调用点。
- Cards 搜索说明文案。
- 相关单元测试与前端冒烟验证。

## 风险与约束

- 搜索在前端实时执行，不能引入明显卡顿。
- 不能把 Semantic 伪装成 embedding 检索。
- 结果排序变更可能影响用户对搜索命中的预期，需要保持 Fuzzy 的兼容行为。

## 验收标准

- Fuzzy 与 Semantic 模式都会参与搜索结果和画布高亮计算。
- Fuzzy 仍能按直接文本匹配返回结果。
- Semantic 会使用图谱上下文字段，能返回与查询上下文相关的 package / file / symbol。
- TypeScript、相关测试、生产构建通过。
- 3000 已部署最新构建，真实页面无 console error。
