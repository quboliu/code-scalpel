# 需求分析

## 背景

上一批重构已把多个 graph readmodel DTO 的 ownership 收口到 `pkg/graph/query`。继续推进时发现 `pkg/api/graph/service.go` 仍为了校验 Catalog entity type 直接依赖 `pkg/graph/neo4j`，但这个校验表达的是 graph 领域的可查询实体标签集合，不是 Neo4j adapter 的私有实现细节。

## 目标

- 将 Catalog entity label allow-list 从 `pkg/graph/neo4j` 抽到存储中立的 graph vocabulary Module。
- 让 API graph Module 不再为了 Catalog entity label 校验 import Neo4j adapter。
- 保留现有错误语义、分页语义和 Catalog 查询行为。
- 用单元测试覆盖词汇校验的正反例，避免后续改动把 label 集合悄悄改坏。

## 非目标

- 不重构 Catalog readmodel seam 的 DTO 或 adapter 结构。
- 不改 Neo4j Cypher 查询语义。
- 不处理 Dependabot 安全告警。
- 不做大规模代码清理或包拆分。

## 用户故事

作为维护 Code Scalpel 的工程师，我希望 Catalog entity label 的 canonical allow-list 位于存储中立的位置，这样 API、Neo4j adapter 和未来其他 adapter 可以复用同一份词汇知识，而不需要让上层业务逻辑知道 Neo4j 包的存在。

## 输入输出

- 输入：Catalog entity type 字符串，例如 `Function`、`File`、`Package`。
- 输出：合法 label 返回正常 Catalog entity 响应；非法 label 继续返回 `unsupported entity type: <value>`。

## 影响范围

- `pkg/api/graph/service.go`
- `pkg/graph/neo4j/client.go`
- 新增 `pkg/graph/vocabulary`
- Catalog readmodel 相关单元测试

## 约束

- 保持 API 行为兼容。
- 不能把 runtime 产品内置 `skills/` 当成 dev-time agent skill。
- 修改前必须完成需求、现状、设计文档。
- 代码和文档变更完成后必须执行最小必要验证并记录命令。

## 风险

- 如果 allow-list 漏掉现有 label，会导致 Catalog 查询被错误拒绝。
- 如果 API 侧不再提前校验，非法 label 可能进入 Neo4j Cypher label 拼接路径。
- 如果新 Module 命名不清晰，后续词汇会继续散落。

## 验收标准

- `pkg/api/graph` 不再 import `pkg/graph/neo4j` 只为 Catalog entity label 校验。
- API graph 和 Neo4j catalog 查询使用同一个存储中立校验函数。
- 原有合法 label 集合保持不变。
- 新增测试覆盖合法 label、非法 label 和 API 拒绝非法 label 的行为。
- 目标测试、相关包测试、server build 和 `git diff --check` 通过。
