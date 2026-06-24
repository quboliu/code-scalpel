# 需求分析

## 背景

`doccreation` 已逐步把对 `diagramset`、`space`、`doccollection` 的 HTTP response 与写入 seam 收口到本 module 内部。但 Doc Workbench 的 structured `@` / `/` 输入仍通过 type alias 直接复用 `composerctx.Reference` 和 `composerctx.CommandInvocation`。

按 ADR 0015 与 `CONTEXT.md`，Composer Context Resolution 是共享 Module；各 surface 应把解析结果适配到自己的消费形态。Doc Workbench 的 HTTP request 表面应由 `doccreation` 拥有，`composerctx` 只应出现在解析 adapter 内。

## 目标

- `doccreation.Reference` 与 `doccreation.CommandInvocation` 改成本地 struct，不再是 `composerctx` type alias。
- `CreatePlanRequest` 的 JSON 契约保持不变：`references[].kind/id/label` 与 `command.skill_slug/builtin` 不变。
- `references.go` 作为 Doc Workbench 到 Composer Context Resolution 的 Adapter，显式转换本地 request 类型到 `composerctx` 类型。
- `applyComposerContextToPlanReq` 不再把 `composerctx.CommandResult` 泄露给 `service.go` 调用点。
- 现有 structured `@` 与 `/` 行为保持。

## 非目标

- 不改 ADR 0015 的 Composer 语义。
- 不改 `pkg/composerctx` resolver、types 或 projection。
- 不改前端、route、request body 或 response JSON。
- 不处理 GitHub/Dependabot 安全告警。

## 用户故事

1. 作为维护者，我希望 Doc Workbench 的 HTTP request 类型由 `doccreation` 自己拥有，以便共享 `composerctx` Module 增减内部字段时不自动改变 doc creation 表面。
2. 作为实现者，我希望 `references.go` 清楚表达 adapter 责任：过滤 doc surface 支持的 `@` kind、转换输入、合并 Plan effects。
3. 作为测试维护者，我希望现有 `@` 引用和 `/` 命令测试继续覆盖 HTTP 表面行为，而不是隐式依赖共享 resolver 的类型别名。

## 输入与输出

- 输入：当前 `Reference` / `CommandInvocation` type alias、`CreatePlanRequest`、`applyComposerContextToPlanReq`。
- 输出：doccreation-local request structs、composerctx 转换 helper、本地 command result、更新后的测试与任务文档。

## 影响范围

- 后端代码：
  - `pkg/api/doccreation/references.go`
  - `pkg/api/doccreation/references_test.go`
- 不涉及数据库 schema、生产配置、部署脚本、鉴权策略或前端。

## 约束

- JSON tag 必须保持：`kind`、`id`、`label`、`skill_slug`、`builtin`。
- Doc surface 仍只支持 `codeset`、`diagram_set`、`writing_paradigm` 三种 `@` 引用。
- 旧 template id 兼容输入仍由 `composerctx` resolver 处理。
- `/` 命令仍以 `skill_slug` 触发，把 skill prompt 拌进 goal。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| JSON tag 漏改 | 前端 structured `@` 或 `/` 请求解析失败 | 本地 struct 保持原 tag，并跑 doccreation 测试 |
| command 转换漏字段 | `/` 命令行为异常 | 保留 `skill_slug` 与 `builtin` 字段，补转换测试 |
| adapter 过度改动 resolver 语义 | owner-scoped / Fork-first 校验漂移 | 不改 `composerctx`，只做输入/输出转换 |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | type alias 移除 | `rg` 确认 `type Reference =` 与 `type CommandInvocation =` 不再存在于 `pkg/api/doccreation` |
| AC-2 | JSON 契约不变 | 单元测试覆盖本地 request 到 `composerctx` request 的字段透传 |
| AC-3 | 回归通过 | `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/composerctx`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 通过 |
