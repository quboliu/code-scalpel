# 验证记录

## 结构检查

`rg -n "renderDiagramBlocksMarkdown|ensureDiagramBlocksInMarkdown|markdownDiagramEngine|allowedDiagramEngine" pkg/api/doccreation`：

- 四个函数定义均位于 `pkg/api/doccreation/markdown_diagrams.go`。
- `proposal_render.go` 仍调用 `renderDiagramBlocksMarkdown`。
- `plans_generation.go` 仍调用 `ensureDiagramBlocksInMarkdown`。
- `proposal_diagrams.go` 仍调用 `allowedDiagramEngine`。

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

- `workbench-doc-diagram:` marker 检测保持不变。
- fenced code block 渲染格式保持不变。
- diagram engine 规范化和 fallback 到 `mermaid` 的行为保持不变。
- 支持的 engine 白名单保持不变。

## 结论

验证通过。本切片只改变 Workbench Doc 图表 markdown 块规则的文件归属，不改变 Proposal preview、Plan 后处理或 diagram asset 保存行为。
