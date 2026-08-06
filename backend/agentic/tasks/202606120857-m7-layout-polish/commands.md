# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606120857` |
| 2 | `pwd && rg --files ...` | 定位 ADR、前后端相关文件 | 成功 |
| 3 | `sed -n '1,260p' docs/adr/0021-deterministic-map-layout.md` | 阅读 ADR 0021 | 成功 |
| 4 | `find agentic/tasks/202603100322-_template ...` | 查看任务模板 | 成功 |
| 5 | `sed -n ... agentic/tasks/202603100322-_template/...` | 阅读任务模板 | 成功 |
| 6 | `rg -n "LayoutPrecomputer|ComputeIncremental|..." pkg/graph web ...` | 勘察布局与前端图谱关键路径 | 成功 |
| 7 | `find pkg/graph/layout pkg/graph/neo4j web ...` | 列出相关文件 | 成功 |
| 8 | `rg --files web | rg ...` | 定位 V2 图谱文件 | 成功 |
| 9 | `sed -n ... pkg/graph/layout/types.go pkg/graph/neo4j/layout.go pkg/graph/layout/layout_test.go` | 阅读后端布局算法、precomputer 与测试 | 成功 |
| 10 | `rg -n "WriteIRIncremental|ComputeProjectLayout..." -g '*.go' .` | 勘察重分析和布局预计算接线 | 成功 |
| 11 | `rg -n "StructuralPackageThreshold|threshold|..." ...` | 查找阈值和配置现状 | 成功 |
| 12 | `sed -n ... internal/config/config.go pkg/worker/worker.go web/.../V2GraphView.tsx web/.../mapEdges.ts` | 阅读配置、worker 和前端画布实现 | 成功 |
| 13 | `mkdir -p agentic/tasks/202606120857-m7-layout-polish` | 创建任务文档目录 | 成功 |
| 14 | `gofmt -w internal/config/config.go pkg/graph/neo4j/layout.go cmd/worker/main.go pkg/api/router.go pkg/graph/layout/layout_test.go` | 格式化 Go 改动 | 成功 |
| 15 | `go test ./pkg/graph/...` | 用户指定 Go 图谱测试 | 失败：默认 `GOCACHE` 指向只读 `/home/quboliu/.cache/go-build` |
| 16 | `go build ./...` | 用户指定 Go 全量构建 | 失败：默认 `GOCACHE` 指向只读 `/home/quboliu/.cache/go-build` |
| 17 | `GOCACHE=/tmp/codex-go-cache go test ./pkg/graph/...` | 使用 `/tmp` cache 重跑 Go 图谱测试 | 成功 |
| 18 | `GOCACHE=/tmp/codex-go-cache go build ./...` | 使用 `/tmp` cache 重跑 Go 全量构建 | 成功 |
| 19 | `npm run build`（workdir: `web`） | 用户指定前端构建命令 | 失败：`web/package.json` 不存在，实际前端包在 `web/app` |
| 20 | `find web -maxdepth 2 -type f -name package.json ...` | 确认前端包位置 | 成功：`web/app/package.json` |
| 21 | `npm run build`（workdir: `web/app`） | 实际前端包构建 | 失败：`next: not found`，本地缺少 `node_modules` |
| 22 | `npm ci --cache /tmp/codex-npm-cache --prefer-offline`（workdir: `web/app`） | 尝试补齐前端依赖以执行 build | 失败：registry DNS/network `EAI_AGAIN`，npm 报 `Exit handler never called` |
| 23 | `sed -n ... /tmp/codex-npm-cache/_logs/...` 与 `tail -n 100 ...` | 查看 npm 失败日志 | 成功，确认网络 `EAI_AGAIN` |
| 24 | `find web/app/node_modules -depth -delete && rmdir web/app/node_modules ...` | 清理本次失败 `npm ci` 产生的部分依赖目录 | 成功 |
| 25 | `find web/app -maxdepth 1 -type d -name node_modules -print` | 确认部分依赖目录已清理 | 成功，无输出 |
| 26 | `sed -n ...` / `rg -n ...` | 实现后源码自检 | 成功 |
