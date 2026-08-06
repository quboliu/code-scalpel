# 设计方案

## 候选方案

| 方案 | 内容 | 取舍 |
| --- | --- | --- |
| 保持现状 | 图表块规则继续放在 `proposal_render.go` | 无行为风险，但 locality 差 |
| 移动到 `markdown_diagrams.go` | 图表 markdown 块规则独立成 package-private Module | 行为不变，规则集中 |
| 移动到 `proposal_diagrams.go` | 靠近 diagram asset 保存 | preview 渲染会反向依赖 asset 保存文件语义 |
| 抽到新 package | 做跨包 markdown diagram Module | 当前没有跨 package 需求，Seam 过早 |

## 最终方案

新增 `markdown_diagrams.go`，移动以下函数：

- `ensureDiagramBlocksInMarkdown`
- `renderDiagramBlocksMarkdown`
- `markdownDiagramEngine`
- `allowedDiagramEngine`

`proposal_render.go` 保留 Proposal preview、模板和来源范围渲染。

## 架构判断

- Module：Workbench Doc markdown diagram block helper。
- Interface：package-private 函数组，输入 markdown / diagram references / engine，输出 markdown block 或 boolean。
- Implementation：marker 检测、fenced code block 渲染、engine normalization、engine 白名单。
- Depth：调用方只知道“确保图表块存在”或“渲染图表块”，不需要知道 marker 与 fenced code 细节。
- Seam：package-private 函数层，不新增 Adapter。
- Leverage：preview 生成、Plan 后处理、diagram asset extraction 共享同一 engine 白名单。
- Locality：图表 markdown 块规则集中维护，避免散落在 preview 与 asset 保存流程。

## 实施切片

1. 创建 `markdown_diagrams.go` 并移动四个函数。
2. 从 `proposal_render.go` 删除对应函数。
3. `gofmt`。
4. 运行 `rg` 确认函数位置和调用点。
5. 运行 Go 测试和 server build。

## 兼容性

函数名、返回值、支持的 engine 列表、marker 文本和 fallback 行为全部保持不变。无 HTTP、DB、前端 Interface 变化。

## 回滚

回滚本任务提交即可。无数据变更。

## 验证方案

- `rg` 定位检查。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
