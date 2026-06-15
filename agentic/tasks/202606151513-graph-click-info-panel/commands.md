# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short && git rev-parse --abbrev-ref HEAD && pwd` | 确认新 worktree 分支和路径 | 成功，位于 `feat/graph-click-info-panel` |
| 2 | `rg` / `sed` 多次读取 `MapLibreView.tsx`、`pkg/api/graph/*`、`pkg/api/files/*`、`pkg/graph/neo4j/*` | 分析当前点击链路、GeoJSON 属性、后端 API 和文件内容能力 | 成功 |
| 3 | `node` + `puppeteer-core`（worktree 相对路径） | 打开参考项目并截图 | 失败，worktree 未安装 `web/app/node_modules/puppeteer-core` |
| 4 | `find /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀 -path '*/node_modules/puppeteer-core' -type d` | 查找可复用的 Puppeteer 依赖路径 | 成功，但扫描到若干 root-owned `.data` 目录提示 `Permission denied` |
| 5 | `node` + 主仓库 `puppeteer-core` | 打开参考项目、点击地图点并截图 | 成功，截图 `/tmp/map-of-github-before.png`、`/tmp/map-of-github-after-click.png` |
| 6 | `multi_agent_v1.wait_agent` | 查看并行子 agent 是否已返回后端方案 | 超时未返回，主流程继续 |
| 7 | `go test ./pkg/api/graph -run 'TestGetMapEntityInsight|TestMapEntityInsightHandler|TestBuildRooms'` | 验证新增 insight service/handler 和既有房间构建 | 成功 |
| 8 | `go test ./pkg/api/graph` | 验证 graph 包 | 成功 |
| 9 | 临时 `ln -s` 主仓库 `web/app/node_modules` 后执行 `cd web/app && npx tsc --noEmit` | 在 feature worktree 类型检查前端 | 首次发现 JSX `->` 和类型窄化问题；修正后通过 |
| 10 | `make test-frontend` | 在 feature worktree 验证前端测试 | 成功，26 个测试文件、154 个测试 |
| 11 | `go test ./...` | 在 feature worktree 验证全量 Go 测试 | 成功 |
| 12 | `git diff --check` | 检查补丁空白 | 成功 |
| 13 | `git apply /tmp/graph-info-panel-full.patch` | 将 feature worktree 改动应用到主 worktree | 成功 |
| 14 | `go test ./pkg/api/graph`、`cd web/app && npx tsc --noEmit`、`make test-frontend`、`go test ./...` | 主 worktree 合并后复验 | 全部成功 |
| 15 | `docker compose -f deployments/docker-compose.yml up -d --build server frontend` | 构建并部署 server/frontend | 成功；构建有既有 npm engine/audit warning 和既有 Next lint warning |
| 16 | `curl -fsS http://192.168.67.3:8080/health`、`curl -fsSI http://192.168.67.3:3000/codesets/.../graph`、`docker compose ... ps server frontend` | 部署健康检查 | 成功，server healthy，graph 页面 HTTP 200 |
| 17 | `frontend-verify` / Puppeteer 脚本 `/tmp/graph-info-verify.cjs` | 真实页面点击 package/file/symbol | 多次调试验证脚本坐标与图层命中；发现并修正文件内容路径 404 |
| 18 | `cd web/app && npx tsc --noEmit`、`make test-frontend` | 修正文件内容路径后复验前端 | 成功 |
| 19 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重新部署前端修正 | 成功 |
| 20 | `frontend-verify` / Puppeteer 脚本 `/tmp/graph-info-verify.cjs` | 最终症状级验证 | 成功，package/file/symbol 面板均打开，重复 package 命中缓存，`CONSOLE_ERRORS: 0` |
| 21 | `multi_agent_v1.close_agent` | 关闭后端调研子 agent | 成功 |
