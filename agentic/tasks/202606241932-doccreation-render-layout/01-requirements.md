# 需求分析

## 背景

`pkg/api/doccreation/service.go` 当前降至 674 行，但仍承载 Proposal markdown preview、markdown section 替换、diagram block 渲染、默认 Space 路径和 Proposal summary 等输出生成 helper。这些函数服务的是 Document / Plan / Proposal 的 markdown 呈现，而不是 Service 构造。

本轮继续结构整理，拆出 Proposal markdown/render Module。

## 目标

- 新增 `pkg/api/doccreation/proposal_render.go`，集中承载 Proposal markdown preview、section 操作、diagram block 渲染和相关标题/摘要 helper。
- 让 `service.go` 只保留构造、依赖注入、归一化和通用 JSON/string helper。
- 保持 Plan 生成、markdown patch、Proposal diagram block 解析和 Document Export to Space 行为不变。

## 非目标

- 不改 markdown 输出文案。
- 不改 section replacement 算法。
- 不改 diagram engine 白名单。
- 不移动 `truncateString`，因为它被 Document、Distillation、Paradigm、Template、Proposal diagram 等多个非 render 文件复用。
- 不处理 Dependabot 漏洞告警。

## 用户故事

作为维护者，我希望 Proposal preview 和 markdown section 处理逻辑集中在一个 render 文件中，这样排查 Proposal 生成正文、append/replace section 或 diagram block 注入时，不需要穿过 Service 构造和通用 helper。

## 输入输出

- 输入：`service.go` 中 Proposal markdown/render 相关 helper。
- 输出：新增 `proposal_render.go`，`service.go` 删除对应函数。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/proposal_render.go`
- 本任务文档目录

## 约束

- 只做同 package 机械搬迁。
- 不改函数签名、返回内容、fallback 文案或 engine 白名单。
- `truncateString`、JSON helper 和 clean string array helper 保持原位。

## 风险

- `splitMarkdownLines`、`parseATXHeading`、`markdownHeadingTitle` 被 `markdown_patch.go` 和 `proposal_diagrams.go` 复用，搬迁后必须保持同 package 可见。
- `defaultSpacePathForDocument` 被 Document Export to Space 使用，搬迁后不能改变 slug 规则。
- 输出文案是用户可见行为，必须保持完全不变。

## 验收

- Proposal markdown/render 相关 helper 位于 `proposal_render.go`。
- `service.go` 不再承载这些 render helper。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
