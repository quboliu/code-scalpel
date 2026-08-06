# 05 交付总结

本任务完成 `/api/v1/projects/:id/graph/knowledge` 第一版 UA KnowledgeGraph producer：Neo4j 仍是唯一事实源，后端在请求时通过现有 graph service 派生 `kind: "knowledge"` 的 UA 读模型，返回必需的 `project`、`nodes`、`edges`、`layers`、`tour` 字段。无 Neo4j client 的测试场景仍返回 204，保留前端 fallback 能力。

实现内容包括：新增 UA KnowledgeGraph DTO 和 builder，并将 handler、类型、builder 拆成独立文件；节点映射为 `article/entity/topic`；边映射为 `categorized_under/mentions/builds_on/exemplifies/related/links_to`；过滤 dangling edge 与 self-loop；补齐 summary、tags、complexity、filePath、lineRange、knowledgeMeta。前端同步允许 knowledge 图中的 UA 原生 `related` 边，并更新 adapter 排序和契约测试。

验证已闭环：`go test ./pkg/api/graph` 通过；Cards UA 契约相关 Vitest 通过；`npx tsc --noEmit` 通过；server 与 frontend 已部署到 8080/3000；真实 API 返回 `kind=knowledge`、1775 节点、4002 边；真实浏览器点击 Knowledge 视图后 canvas 渲染 1775 节点、4002 边，warning 为 0，console error 为 0。

后续建议：本轮 v1 仍复用 `GetProjectGraph` 抽样图作为读模型输入，适合把 204 占位推进为真实 producer。下一步若要接近 UA 全量能力，应新增专用 Neo4j facts 查询或物化 read model，把 File、Lexicon、Graph Insights、Profile Card 等语义资产纳入 producer，并避免受 UI 抽样策略影响。
