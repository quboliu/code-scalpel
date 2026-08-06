# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `ls web/app/node_modules` | 检查前端依赖是否就绪 | MISSING，tsc 不可跑 |
| 2 | grep/Read 后端 market 包与 internal/models | 现状分析 | 完成 |
| 3 | `go build ./pkg/api/market/...` | 后端编译自检 | 通过（多次，最终无输出） |
| 4 | `go test ./pkg/api/market/...` | 包内单测 | TestMarketOnlyPublicAssets total=12 want 10 失败；stash 还原后同样 12，确认为 stale-base 预存在失败 |
| 5 | `git stash` / `git stash pop` | 验证基线测试是否本就失败 | 确认基线已失败（误操作但已 pop 还原全部改动） |
| 6 | `go vet ./pkg/api/market/...` | 静态检查 | 干净 |
| 7 | grep import 使用计数 | 前端无 tsc 下的人工类型/导入审查 | 所有 import 均被使用，prop 契约匹配 |
