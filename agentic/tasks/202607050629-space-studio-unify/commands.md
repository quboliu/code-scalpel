# commands.md

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Explore agent ×2 | Studio 前端架构 / Space 页+后端产物路径勘察 | 两份报告 |
| 2 | go build ./... && go vet（4 包） | M1 编译静态检查 | 干净 |
| 3 | go test ./internal/bootstrap -run TestPlanFlatten... | 迁移规划器单测 | ok |
| 4 | go test ./pkg/artifact ./pkg/api/graph ./pkg/api/space ./pkg/api/artifact | M1 回归 | 全 ok |
