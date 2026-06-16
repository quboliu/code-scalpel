# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short` | 确认开始前工作树状态 | 成功，工作树干净 |
| 2 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 成功，得到 `202606160042` |
| 3 | `node` live API 对账脚本 | 查询所有名为 `Analyze` 的 Method 及其一跳关系端点距离 | 成功，发现 `Analyze -> AnalysisResult` 到目标 symbol 距离约 `0.0744` |
| 4 | `rg` / `sed` 阅读 `routeAlongBackbone`、`buildRooms`、`routeOrthogonal` | 定位 cross/intra fallback 路由端点来源 | 成功 |
| 5 | `apply_patch` | 创建需求、现状、方案、命令记录 | 成功 |
| 6 | `apply_patch` | 新增 `symbolAnchorByID`，让 relEdge 路径端点使用实际 symbol 锚点 | 成功 |
| 7 | `apply_patch` | 新增 `routeOrthogonalAnchored`，让 intra fallback 也使用实际 symbol 锚点 | 成功 |
| 8 | `apply_patch` | 增加容器 symbol 端点回归测试 | 成功 |
| 9 | `gofmt -w ... && go test ./pkg/api/graph` | 格式化并跑图模块测试 | 首次失败，bundle 端点断言未考虑 `routerCoordEps` 量化 |
| 10 | `apply_patch` | 将 bundle 端点测试容差调整到量化尺度 | 成功 |
| 11 | `gofmt -w pkg/api/graph/map_geojson_test.go && go test ./pkg/api/graph` | 复跑图模块测试 | 成功 |
| 12 | `git diff --check` | 空白检查 | 成功 |
| 13 | `docker compose -f deployments/docker-compose.yml build server && docker compose -f deployments/docker-compose.yml up -d --no-deps server` | 构建并部署 server | 成功 |
| 14 | `curl -fsS http://localhost:8080/health` | 服务健康检查 | 成功 |
| 15 | `node` live API 对账脚本 | 复查 `Analyze -> AnalysisResult` 端点距离 | 成功，13 条候选最坏 `lineEndDistance=0`，最坏 bundle 端点距离约 `4e-7` |
| 16 | `apply_patch` | 创建真实页面验证脚本 `verify-symbol-anchor.cjs` | 成功 |
| 17 | `CS_EMAIL=... CS_PASSWORD=... node agentic/tasks/202606160042-symbol-road-anchor/verify-symbol-anchor.cjs` | 首次真实页面验证 | 失败，fitBounds 后 zoom 太低，源 symbol 未渲染 |
| 18 | `apply_patch` | 调整验证脚本为先高缩放点源，再 fitBounds 检查目标 | 成功 |
| 19 | `CS_EMAIL=... CS_PASSWORD=... node agentic/tasks/202606160042-symbol-road-anchor/verify-symbol-anchor.cjs` | 真实页面验证 | 成功，目标附近有 focus icon 和高亮 RoadSegment，Console errors 0 |
| 20 | `view_image /tmp/symbol-anchor.png` | 查看验证截图 | 成功 |
| 21 | `git diff --check` | 最终空白检查 | 成功 |
| 22 | `go test ./pkg/api/graph` | 最终图模块测试 | 成功，使用缓存 |
| 23 | `git status --short` | 提交前查看工作树 | 成功，只有本任务改动 |
| 24 | `git diff --stat` | 查看变更范围 | 成功 |
| 25 | `git add ... && git commit -m "fix(graph): 让关系路网接到符号锚点"` | 提交本任务改动 | 成功 |
| 26 | `git push` | 推送提交到远端 | 成功 |
