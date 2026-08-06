# 04 验证说明

## 后端静态自检

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 编译 | `go build ./pkg/api/market/...` | 通过（无输出） |
| vet | `go vet ./pkg/api/market/...` | 干净（无告警） |
| 包内单测 | `go test ./pkg/api/market/...` | `TestMarketOnlyPublicAssets` 在 worktree base `7fb14f5` 上 total 期望 10、实际 12 失败——经核实为**预先存在**的 stale-base 失败（base 早于 main `bcd27c8` builtin 图集上架 Market），stash 还原我的改动后同样 12，**非本任务引入**。为支持 diagram `Preload("Tags")` 已在测试 schema 补 `diagram_tags` 建表（否则会 SQLite 报无此表而 500）。 |

## 前端静态自检

- worktree 与主 checkout 均无 `web/app/node_modules`，**tsc 无法运行**（已注明）。
- 人工审查：
  - 所有 import 符号均被使用（逐一 grep 计数 ≥1）。
  - 复用契约核对：`DiagramCard`(props=DiagramSetRow)、`BorrowParadigmDialog`(open/onOpenChange/paradigm)、`GraphRenderer`(engine/source/interactionMode/className)、`Button`(variant outline/primary、size sm、isLoading)、`Badge`(variant outline/secondary)、`Select`(原生 select 透传 value/onChange/className)、`resolveApiBase` 导出——全部匹配。
  - 跨 route-group 导入 `@/app/(dashboard)/workbench/draw/...` 与既有 DiagramEditor 用法一致。
  - i18n 新增 key 中英成对，全部落在 market.* 区域。

## 待组长 live 验证

- 启动栈后打开 /market：卡片按类型渲染、点卡弹 Quick-look、预览正确、Fork/借用/打开完整页可用、engine/tag/sort 过滤生效、页码翻页正确、空态/错误态正常。
