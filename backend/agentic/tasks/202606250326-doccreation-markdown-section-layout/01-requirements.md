# 需求分析

## 背景

持续重构 `pkg/api/doccreation` 时，`proposal_render.go` 仍混放 Proposal preview 渲染、markdown section 解析/替换、heading 识别，以及 Space 导出默认路径生成。markdown section 工具已被 `markdown_patch.go`、`proposal_diagrams.go`、`proposal_render.go` 共用，继续放在 Proposal preview 文件内降低 locality。

## 目标

- 将 markdown heading / section 解析与替换工具移动到独立文件。
- 将 Space 导出默认路径生成移出 Proposal preview 文件。
- 保持所有函数 Interface、行为和错误模式不变。
- 降低 `proposal_render.go` 的职责混杂度。

## 非目标

- 不重写 markdown patch 格式。
- 不新增 partial apply 能力。
- 不修改 Proposal preview 文案或模板替换规则。
- 不修改 Space export 的路径策略。

## 用户故事

作为维护者，我希望 Proposal preview 文件只包含 preview 渲染逻辑；markdown 结构处理能在独立 Module 中被 patch、diagram、preview 调用方复用。

## 输入输出

- 输入：`proposal_render.go`、`markdown_patch.go`、`proposal_diagrams.go`、`documents_space_export.go`。
- 输出：新增 markdown section helper 文件和 Space path helper 文件。

## 影响范围

- `pkg/api/doccreation/proposal_render.go`
- `pkg/api/doccreation/markdown_sections.go`
- `pkg/api/doccreation/documents_space_paths.go`

## 约束

- 只移动 Implementation，不改变函数名和调用方式。
- `splitMarkdownLines`、`parseATXHeading`、`replaceMarkdownSection` 等函数仍保持 package-private。
- 需保留现有测试覆盖。

## 风险

- 移动后 import 未收敛导致编译失败。
- 若误改 section 识别规则，会影响 replace section Proposal 和 markdown patch apply。

## 验收

- markdown section 工具不再位于 `proposal_render.go`。
- `proposal_render.go` 继续编译并保持 preview 渲染行为。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
