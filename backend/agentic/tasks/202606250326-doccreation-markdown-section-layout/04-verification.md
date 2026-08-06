# 验证记录

## 结构检查

`rg -n "extractMarkdownSectionByHeading|replaceMarkdownSection|findMarkdownSectionLines|splitMarkdownLines|parseATXHeading|normalizeMarkdownHeadingText|markdownHeadingTitle|defaultSpacePathForDocument" pkg/api/doccreation`：

- markdown section / heading 工具定义位于 `pkg/api/doccreation/markdown_sections.go`。
- `defaultSpacePathForDocument` 定义位于 `pkg/api/doccreation/documents_space_paths.go`。
- 调用点保持在 `proposal_render.go`、`markdown_patch.go`、`proposal_diagrams.go`、`documents_space_export.go`。

## 测试

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| doccreation 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API + agent 宽范围测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| diff 检查 | `git diff --check` | 通过 |

`go build ./cmd/server` 生成的本地 `server` 二进制已删除。

## 行为保持检查

本次移动未修改函数名、参数或函数体逻辑：

- ATX heading 解析规则保持不变。
- section 查找和替换的 heading normalize 规则保持不变。
- line ending 归一化规则保持不变。
- Space 导出默认路径 slug 生成规则保持不变。

## 结论

验证通过。本切片只改变 markdown section helper 与 Space path helper 的文件归属，不改变 Proposal preview、markdown patch、diagram extraction 或 Export to Space 行为。
