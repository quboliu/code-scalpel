# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|------|----------|----------|----------|
| 1 | `go build ./...` | 全量编译验证 | 通过，零错误 |
| 2 | `go test ./pkg/api/diagramparadigm/... -v -count=1` | 新包单测 | 8/8 PASS |
| 3 | `cd web/app && npm ci --silent` | 安装前端依赖 | 通过 |
| 4 | `cd web/app && npx tsc --noEmit` | TypeScript 类型检查 | 通过，零错误 |
