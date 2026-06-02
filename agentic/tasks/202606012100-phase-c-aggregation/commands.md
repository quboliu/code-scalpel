# commands.md：Phase C1 — Article/Diagrams 自动汇聚 codeset Space 内容

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|------|-----------|----------|----------|
| 1 | `go build ./pkg/api/space/...` | 编译 space 包，检查语法与类型 | 通过，无输出 |
| 2 | `go test ./pkg/api/space/... -v -run TestListMyFiles` | 运行新增的 4 个 ListMyFiles 单测 | 4 个 PASS |
| 3 | `go test ./pkg/api/space/...` | 运行 space 包全量测试 | ok |
| 4 | `go build ./...` | 全仓库构建（验证路由注册、import 变更等） | 通过，无输出 |
| 5 | `cd web/app && npx tsc --noEmit` | TypeScript 类型检查（验证前端新类型 + 调用） | 通过，无输出 |
