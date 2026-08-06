# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606111208` |
| 2 | `sed -n '1,260p' docs/adr/0021-deterministic-map-layout.md` | 读取 M7 ADR 约束 | 成功 |
| 3 | `sed -n '1,260p' /tmp/m7-p1-report.md` | 读取 P1 交付报告 | 成功 |
| 4 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print` | 查找任务模板 | 成功 |
| 5 | `rg --files pkg/api/graph pkg/graph/layout pkg/graph/neo4j pkg/worker web/app | head -200` | 初步定位相关文件 | 成功 |
| 6 | `sed -n ... pkg/api/graph/... pkg/graph/... pkg/worker/... web/app/...` | 阅读 API、layout、worker、V2 前端现状 | 成功 |
| 7 | `rg -n ...` | 搜索 graph API、V2 React Flow、增量写入相关入口 | 成功 |
| 8 | `sed -n '1,180p' agentic/tasks/202603100322-_template/commands.md` | 读取 commands 模板 | 失败，模板目录没有该文件 |
| 9 | `mkdir -p agentic/tasks/202606111208-m7-map-layout-p2` | 创建任务目录 | 成功 |
| 10 | `gofmt -w ...` | 格式化 Go 修改文件 | 成功 |
| 11 | `GOCACHE=/tmp/go-build-cache-m7-p2 go build ./...` | Go 构建验证 | 失败，`ResultWithContext` 无 `Close` 方法 |
| 12 | `gofmt -w pkg/graph/neo4j/layout.go` | 修复后格式化 Neo4j layout 文件 | 成功 |
| 13 | `GOCACHE=/tmp/go-build-cache-m7-p2 go build ./...` | Go 构建验证 | 成功 |
| 14 | `GOCACHE=/tmp/go-build-cache-m7-p2 go test ./...` | Go 全量测试 | 失败，增量不变性测试暴露未受影响社区被误判 |
| 15 | `gofmt -w pkg/graph/layout/types.go` | 修复增量组合逻辑后格式化 | 成功 |
| 16 | `GOCACHE=/tmp/go-build-cache-m7-p2 go test ./...` | Go 全量测试 | 成功 |
| 17 | `npm ci --no-audit --no-fund` | 安装前端依赖 | 成功 |
| 18 | `npx tsc --noEmit` | 前端 TypeScript 验证 | 成功 |
| 19 | `npm run build` | 前端 Next 生产构建 | 成功，有既有 lint warnings |
| 20 | `GOCACHE=/tmp/go-build-cache-m7-p2 go build ./...` | 最终 Go 构建验证 | 成功 |
| 21 | `apply_patch` | 写入代码、测试、任务文档与 `/tmp/m7-p2-report.md` | 成功 |
