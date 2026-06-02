# commands.md：Phase C1 + S3b/S4 图范式收尾

## Phase C1

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|------|-----------|----------|----------|
| 1 | `go build ./pkg/api/space/...` | 编译 space 包，检查语法与类型 | 通过，无输出 |
| 2 | `go test ./pkg/api/space/... -v -run TestListMyFiles` | 运行新增的 4 个 ListMyFiles 单测 | 4 个 PASS |
| 3 | `go test ./pkg/api/space/...` | 运行 space 包全量测试 | ok |
| 4 | `go build ./...` | 全仓库构建（验证路由注册、import 变更等） | 通过，无输出 |
| 5 | `cd web/app && npx tsc --noEmit` | TypeScript 类型检查（验证前端新类型 + 调用） | 通过，无输出 |

## S3b/S4 图范式收尾

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|------|-----------|----------|----------|
| 6 | `go build ./...` | 全仓库构建（含 diagramparadigm Fork + market 图范式聚合） | 通过，无输出 |
| 7 | `go test ./pkg/api/diagramparadigm/ -v` | 图范式全量单测（19 项，含 engine 过滤 + 4 个 fork 场景） | 19 PASS |
| 8 | `go test ./pkg/api/market/ -v` | market 全量单测（含图范式卡片聚合验证） | 1 PASS |
| 9 | `cd web/app && npm ci` | 安装前端依赖（worktree 首次） | 完成，无错误 |
| 10 | `cd web/app && ./node_modules/.bin/tsc --noEmit` | TypeScript 类型检查（@图范式选择器 + Market 图范式卡 + Fork） | 通过，无输出 |
