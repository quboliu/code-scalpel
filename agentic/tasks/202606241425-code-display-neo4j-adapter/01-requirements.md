# 需求分析：补齐 CodeDisplayReader Neo4j adapter

## 背景

`CodeDisplayReader` 已经作为 Cards native CodeGraph 的 readmodel seam 存在，并且测试侧已有 `memstore.CodeDisplayFake`。但生产 `readmodel.NewNeo4j` 仍直接把 `*neo4j.Client` 注入到 `Readers.Code`，说明 seam 只在 Graph HTTP service 层生效，组合根仍知道 `neo4j.Client` 可以直接满足该 Interface。

## 目标

- 新增 `neo4jstore.CodeDisplayAdapter`，由 adapter 满足 `query.CodeDisplayReader`。
- `readmodel.NewNeo4j` 改为注入 `neo4jstore.NewCodeDisplayAdapter(client)`。
- 保持 Cards CodeGraph endpoint、投影算法、DTO 和缓存行为不变。
- 用静态搜索证明生产 readmodel 不再通过 `Code: client` 直接注入。

## 非目标

- 不移动 `neo4j.CodeDisplayProjection`、`CodeDisplayBudget` 等 DTO。
- 不改 `/graph/code` 的 HTTP 行为。
- 不改 `BuildCardsUaCodeGraph` 投影组装逻辑。
- 不处理 Dependabot 安全告警。
- 不做 broader graph DTO ownership 重构。

## 用户故事

- 作为 Graph readmodel 维护者，我希望生产和测试都通过同一个 `CodeDisplayReader` seam 注入，以便后续移动 DTO 或替换存储实现时不需要修改组合根以外的调用方。
- 作为 Cards Graph 维护者，我希望 Cards native CodeGraph 继续共享同一 Neo4j 事实源，但 storage client 知识集中在 `neo4jstore` adapter 内。

## 输入输出

- 输入：当前 `CodeDisplayReader` interface、memstore fake、`neo4j.Client.ReadCodeDisplayProjection` 和生产 `readmodel.NewNeo4j` wiring。
- 输出：新增 Neo4j adapter，生产 wiring 改为 adapter 注入，并补充验证文档。

## 影响范围

- `pkg/graph/query/neo4jstore`
- `pkg/graph/readmodel`
- `agentic/tasks/202606241425-code-display-neo4j-adapter`

## 约束

- 遵守 AGENTS.md 的分析、设计、实施、验证流程。
- 不扩大到 DTO ownership 或 API 行为变化。
- 手工编辑使用 `apply_patch`。
- Commit message 的 `task:` 字段与任务目录一致。

## 风险

- adapter 方法签名若与 `neo4j.Client.ReadCodeDisplayProjection` 不一致会编译失败。
- 若误改投影 DTO 或 builder，会扩大 Cards Graph 行为影响面。
- 静态搜索只证明 direct injection 消失，不能证明投影算法正确；仍需运行 graph/query/readmodel/API 测试。

## 验收标准

- `neo4jstore.CodeDisplayAdapter` 编译期满足 `query.CodeDisplayReader`。
- `readmodel.NewNeo4j` 不再出现 `Code: client`。
- `*neo4j.Client itself satisfies query.CodeDisplayReader` 的临时注释被删除。
- 相关 Go 测试、构建和 `git diff --check` 通过。
