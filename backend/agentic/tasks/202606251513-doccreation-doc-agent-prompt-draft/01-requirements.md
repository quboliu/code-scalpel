# 01 需求分析

## 背景

`docAgentInput` 负责把 `DocAgentRequest` 转成 agent skill input。它目前直接在 raw `map[string]any` 上多次修改 `goal` 和 `instructions`：

- 默认创作提示。
- `replace_range` 选区精修提示。
- 写作范式指导提示。
- 非选区场景的整篇文档包装提示。

这些规则有固定叠加顺序，且 `goal` 与 `instructions` 必须一起移动。当前 Implementation 让 raw map 同时承载结构化输入和 prompt 草稿，Locality 不够。

## 目标

- 新增包内私有 `docAgentPromptDraft` Module，集中表达 Doc Agent 的 goal / instructions 草稿。
- 让 `docAgentInput` 通过 prompt draft 完成选区、写作范式和整篇文档提示叠加，再一次性写入 input map。
- 保持 agent skill input 字段、prompt 文案、HTTP Interface、DTO 和数据库 schema 不变。
- 补充测试覆盖 `replace_range` 不被写作范式和整篇文档包装覆盖。
- 严格遵守用户纪律：不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端、删卷或清理式重置命令。

## 非目标

- 不改 `EngineDocAgentRunner`。
- 不改 skill slug 或 agent 执行逻辑。
- 不重写 prompt 文案。
- 不处理 npm audit、Node engine warning 或前端依赖告警。

## 用户故事

- 作为维护者，我希望 Doc Agent prompt 的 goal / instructions 叠加规则集中在一个 Module 内，避免后续新增 prompt 分支时忘记同步 instructions。
- 作为测试者，我希望直接验证 prompt draft 的关键不变量，而不是从 raw input map 的多次 mutation 中推断行为。

## 输入输出

- 输入：`pkg/api/doccreation/agent_input.go` 中的 `docAgentInput`。
- 输出：`docAgentPromptDraft` Module、调用点迁移、最小测试和任务文档。

## 影响范围

- `CONTEXT.md`
- `pkg/api/doccreation/agent_input.go`
- `pkg/api/doccreation/agent_request_test.go`
- `agentic/tasks/202606251513-doccreation-doc-agent-prompt-draft/`

## 约束

- 不改公开 Interface。
- 不改数据库 schema。
- 不改既有 prompt 文案内容。
- 不新增跨包 Adapter。
- 不执行任何仓库删除、重置清理、删卷或远端删除命令。
- Commit message 的 `task:` 必须与目录名一致。

## 风险

- `replace_range` 的选区 prompt 必须保持最高优先级，不被写作范式或整篇文档包装覆盖。
- 写作范式指导必须继续在非选区场景注入 goal，并保留 `document_template` 输入。
- 非选区场景必须继续经过 `buildFullDocumentAgentGoal` 和 `fullDocumentAgentInstructions`。

## 验收标准

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build -o /tmp/code-scalpel-server-check ./cmd/server` 通过。
- `git diff --check` 通过。
- 真实 Chromium `/workbench/doc` console 冒烟通过。
- 提交并推送成功；工作区最终干净。
