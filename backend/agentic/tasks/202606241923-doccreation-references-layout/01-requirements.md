# 需求分析

## 背景

`pkg/api/doccreation/service.go` 已经逐步拆出 Document、Collaborator、Proposal 图表和 Proposal 查询切片，但仍在 Service 构造之后承载 `@` 上下文相关的资产校验逻辑：source project、writing paradigm、diagram set 的可见性校验和引用记录查询。

这些逻辑与 `references.go` 中的 Composer `@` 引用解析同属 Context attachment / 引用处理方向，继续留在 `service.go` 会让文件顶层职责不清。

## 目标

- 将 source project、writing paradigm、diagram set 的引用校验和读取 helper 移到 `references.go`。
- 将 `diagramReference` 类型随 diagram set 引用读取一起移动。
- 让 `service.go` 顶部只保留错误定义、依赖接口、`Service` 构造与依赖注入。
- 保持 Plan、Proposal、Preset、rendering、evidence 调用行为不变。

## 非目标

- 不改变 Composer resolver 的语义。
- 不调整 owner-scoped、public visibility、published pointer 规则。
- 不改 SQL、错误值、HTTP handler 或 DTO。
- 不处理 Dependabot 漏洞告警。

## 用户故事

作为维护者，我希望 Doc Workbench 的 `@项目`、`@图集`、`@模板` 引用解析和资产校验集中在 `references.go`，这样排查 Plan 创建、Proposal 应用或 agent request 准备时，能在一个地方看到引用如何被解析、校验和水合。

## 输入输出

- 输入：`service.go` 中的 `diagramReference`、`validateSourceProjectIDs*`、`validateTemplateVersion`、`findTemplateVersionWithDB`、`validateDiagramSetIDsWithDB`、`findDiagramReferencesWithDB`。
- 输出：这些类型与 helper 移到 `references.go`，`service.go` 删除对应实现和无用 import。

## 影响范围

- `pkg/api/doccreation/service.go`
- `pkg/api/doccreation/references.go`
- 本任务文档目录

## 约束

- 只做同 package 机械搬迁。
- 不改函数名、签名、错误处理、SQL 条件或排序。
- 不把 render/evidence helper 一并移动，避免扩大本轮范围。

## 风险

- `references.go` import 会变多，需要避免未使用 import。
- `diagramReference` 被 `plans.go`、`markdown_patch.go`、`service.go` 和测试共用，移动后必须保持 package 内可见。
- 校验 helper 涉及 asset visibility scope，不能改任何 owner/public/published pointer 规则。

## 验收

- 目标类型和 helper 均位于 `references.go`。
- `service.go` 不再承载 source/template/diagram 引用校验和 `diagramReference`。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
