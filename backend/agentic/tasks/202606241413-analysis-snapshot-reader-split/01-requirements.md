# 需求分析：拆出 analysis snapshot readmodel seam

## 背景

前序切片已经把 `/graph/analysis/*` 下的导航、依赖、调用图、实体关系、质量分析读路径分别迁移到角色化 readmodel seam。当前剩余 `AnalysisReader` 只承载 `ListSnapshots` 与 `GetSnapshotDiff` 两个 snapshot 历史接口，名称已经不能准确表达职责。

## 目标

- 新增专用 `SnapshotReader` seam，承载 analysis snapshot 历史读取。
- 将 `/graph/analysis/snapshots` 与 `/graph/analysis/snapshots/diff` 改为通过 `SnapshotReader` 注入访问。
- 删除旧的 `AnalysisReader`、`AnalysisAdapter`、`AnalysisFake` 兼容层。
- 保持现有 HTTP 路由、响应结构和 snapshot diff 行为不变。

## 非目标

- 不调整 snapshot 数据结构、diff 语义或排序规则。
- 不重写 Neo4j `ListSnapshots` / `GetSnapshotDiff` 的 Cypher 实现。
- 不迁移 DTO 所属包。
- 不处理 Dependabot 安全告警，本轮先保持用户确认的延后策略。
- 不做更大范围业务代码重构。

## 用户故事

- 作为 graph API 维护者，我希望 snapshot 历史查询不再挂在泛化的 `AnalysisReader` 名字下，以便后续继续删除旧 Neo4j client 泄漏点时边界清晰。
- 作为测试维护者，我希望 snapshot endpoint 能用专用 fake 验证注入路径，避免继续依赖旧的 analysis 兼容 fake。

## 输入输出

- 输入：当前 `pkg/api/graph`、`pkg/graph/query`、`pkg/graph/readmodel` 的 readmodel wiring。
- 输出：新的 `query.SnapshotReader` 及 Neo4j/memstore 实现，API handler 和 facade 改为使用该 seam。

## 影响范围

- `pkg/api/graph`
- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`
- 本任务目录下的交付文档

## 约束

- 遵守 AGENTS.md 的先分析、设计、实施、验证流程。
- 不扩大到 runtime 行为改写。
- 手工编辑使用 `apply_patch`。
- 任务目录、commit message 的 `task:` 字段和目录名保持一致。

## 风险

- `ReadModel` interface 改名可能遗漏测试 helper 或组合根。
- snapshot diff endpoint 同时依赖 snapshot 列表和 diff 查询，改名时容易漏掉方法调用。
- 删除旧文件后如果有隐性引用，编译会失败。

## 验收标准

- `AnalysisReader`、`AnalysisAdapter`、`AnalysisFake` 在目标包内无剩余引用。
- `/graph/analysis/snapshots` 与 `/graph/analysis/snapshots/diff` 通过 `SnapshotReader` 注入。
- 增加或更新测试覆盖专用 snapshot fake 和 API 注入路径。
- 相关 Go 测试、构建和 `git diff --check` 通过。
