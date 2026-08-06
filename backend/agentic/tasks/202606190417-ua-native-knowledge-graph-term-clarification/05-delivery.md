# 05 交付总结

本任务为术语澄清，不修改业务代码。

结论：Neo4j 仍然应该是 Code Scalpel 的统一唯一事实源。我之前说的 “UA Native Knowledge Graph” 不应该理解为第二套事实源，而应该理解为“面向 Understand Anything UI/交互协议的派生读模型 / materialized projection”。它从 Neo4j 的代码语义图谱、分析结果、文档/解释产物中生成，输出为 UA 原生前端习惯消费的 graph JSON shape，例如 `kind: "knowledge"`、`article/entity/topic/claim/source` 节点、`cites/mentions/builds_on` 等边，以及 project/layers/tour/metadata。当前 `/graph/knowledge` 返回 204，意思不是底层没有 Neo4j 知识图谱，而是还没有实现这份 UA 视图读模型的 producer。

后续建议在术语上避免直接叫“原生知识图谱”，改称“UA KnowledgeGraph 读模型”或“UA KnowledgeGraph 投影产物”，以免和 Neo4j 事实源混淆。
