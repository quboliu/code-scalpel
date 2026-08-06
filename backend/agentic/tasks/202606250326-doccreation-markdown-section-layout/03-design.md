# 设计方案

## 候选方案

| 方案 | 内容 | 取舍 |
| --- | --- | --- |
| 保持现状 | 不移动函数 | 无行为风险，但 `proposal_render.go` 继续承载共用 markdown 工具 |
| 移动到 `markdown_sections.go` | section/heading 工具成为独立 package-private Module | locality 明确，调用方 Interface 不变 |
| 移动到 `markdown_patch.go` | section 工具靠近 patch apply | 会让 diagram extraction 依赖 patch 文件语义 |
| 抽成新 package | 建独立 markdown 包 | 当前无跨 package 需求，Seam 过早 |

## 最终方案

- 新增 `markdown_sections.go`：承载 markdown heading / section / line splitting 工具。
- 新增 `documents_space_paths.go`：承载 `defaultSpacePathForDocument`。
- 从 `proposal_render.go` 删除这些工具，保留 Proposal preview 渲染相关函数。

## 架构判断

- Module：markdown section helper。
- Interface：package-private 函数组，调用方只知道 heading/section 解析与替换，不关心 ATX 规则细节。
- Implementation：ATX heading 解析、heading normalize、section line range 查找、section replacement。
- Depth：小 Interface 隐藏 markdown section 处理规则，供 preview/patch/diagram 多处复用。
- Seam：package-private 函数层，不新增 Adapter。
- Leverage：三处调用复用同一套 section 规则。
- Locality：markdown 结构规则集中，Proposal preview 文件回到渲染职责。

## 实施切片

1. 创建 `markdown_sections.go` 并移动 markdown section/heading 函数。
2. 创建 `documents_space_paths.go` 并移动 default Space path 函数。
3. 从 `proposal_render.go` 删除对应函数。
4. `gofmt`。
5. 运行 rg 和 Go 测试。

## 兼容性

函数名、参数、返回值全部保持不变。无 HTTP、DB、前端 Interface 变化。

## 回滚

回滚本任务提交即可。无数据变更。

## 验证方案

- `rg` 确认函数位置与调用点。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
