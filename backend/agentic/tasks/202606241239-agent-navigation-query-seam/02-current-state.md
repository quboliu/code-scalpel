# 02 现状分析

## 文档信息

- Task ID: 202606241239-agent-navigation-query-seam
- 需求标题: 收口 Agent 导航类 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

- `pkg/agent/tools/list_packages.go`
- `pkg/agent/tools/list_package_contents.go`
- `pkg/agent/tools/get_entity_detail.go`
- `pkg/agent/tools/get_file_declarations.go`
- `pkg/agent/tools/register.go`
- `pkg/graph/neo4j/analysis.go`
- `pkg/graph/readmodel/model.go`
- `pkg/graph/query/*`

## 2. 关键路径

1. `RegisterGraphTools` 注册所有 graph tools。
2. 导航类工具实例当前保存 `Client *neo4j.Client`。
3. 工具 `Execute` 直接调用 `Client.ListPackages`、`Client.ListPackageContents`、`Client.GetEntityDetail`、`Client.GetFileDeclarations`。
4. Neo4j client 在 `analysis.go` 内执行 Cypher 并返回 DTO。

## 3. 调用链与依赖关系

- Agent tool 层同时知道 tool schema、参数校验和 Neo4j client。
- readmodel facade 已存在 `InsightReader`、`TraversalReader`、`RawReader` 等角色 Interface，但没有 `NavigationReader`。
- `RegisterGraphTools` 已支持接收 `GraphReadModel`，说明组合根已有合适位置注入 reader。

## 4. 已知问题

- 导航工具 Module 的 Interface 很浅：调用者必须知道 Neo4j client，而工具本身只是把参数透传到 client。
- 测试 locality 不够：注册测试可以传 nil client，但执行测试无法不依赖存储 client。
- seam 不完整：同一注册器里部分高级 graph tools 走 query seam，导航工具仍绕过 seam。

## 5. 上下游影响

- 上游: Agent registry 与统一 Agent Harness 的 tool-use 循环。
- 下游: Neo4j 导航查询方法、Graph readmodel production wiring、memstore fake。
- 外部接口: 工具名称、参数与 JSON 返回结构属于兼容面，不能变化。

## 6. 约束与机会

- 既有 Neo4j 方法可以作为 production Adapter 的实现来源，无需改 Cypher。
- 既有 query/readmodel 目录已有 Adapter 与 fake 模式，可直接沿用。
- 当前切片适合做 tracer bullet：一组相近工具，纵贯 Interface、Adapter、fake、注册与测试。

## 7. 现状结论

可以实施。最小安全方案是在 `pkg/graph/query` 增加导航 reader，并通过 readmodel facade 注入 Agent tools；不触碰更大范围的 graph tool 迁移。
