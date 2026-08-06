# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606191215` |
| 2 | `mkdir -p agentic/tasks/202606191214-map-geojson-project-meta` | 创建任务目录 | 成功，但 task-id 分钟与 date 输出不一致 |
| 3 | `rmdir agentic/tasks/202606191214-map-geojson-project-meta && mkdir -p agentic/tasks/202606191215-map-geojson-project-meta` | 修正 task-id 目录 | 成功 |
| 4 | `rg ... pkg/api/graph/map_geojson.go ...` | 定位 GeoJSON 生成链路与测试 | 成功 |
| 5 | `rg -n "codesets|projects|CodeSet|Project" internal cmd pkg migrations -g '*.go'` | 初步查找项目模型与 API | 失败；`migrations` 路径不存在，后续改用正确路径 |
| 6 | `gofmt -w pkg/api/graph/map_geojson.go pkg/api/graph/map_geojson_test.go` | 格式化 Go 改动 | 成功 |
| 7 | `go test ./pkg/api/graph -run 'TestBuildMapGeoJSONContract|TestBuildMapProjectMetaUsesProjectAndLatestAnalysis|TestMapGeoCacheVersionIncludesProjectAndAnalysisMeta'` | Focused Go tests | 成功 |
| 8 | `go test ./pkg/api/graph` | graph API 包测试 | 成功 |
| 9 | `go test ./...` | 全量 Go 测试 | 成功 |
| 10 | `rg -n "services:|server:|api:|backend:|code-scalpel-server|container_name|Dockerfile.server" deployments/...` | 确认后端 compose 服务名 | 成功 |
| 11 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 部署后端 server | 成功；server 重建并启动，decompiler 因依赖关系也重建 |
| 12 | `docker ps --filter name=codescalpel-server ...` | 检查后端容器状态 | 成功，server healthy |
| 13 | `curl -s -o /tmp/server-health.out -w '%{http_code}\n' http://localhost:8080/health` | 后端健康检查 | 成功，返回 200 |
| 14 | `curl ... /api/v1/projects/.../graph/map/geojson` | live GeoJSON project meta 检查 | 成功，`properties.project` 存在并含真实项目元信息 |
| 15 | `node scripts/verify-ua-cards-parity.cjs` | Cards live smoke | 成功，10 个检查全部通过，console error 0 |
| 16 | `frontend-verify withPage` | 真实浏览器验证 Overview 显示项目元信息 | 成功，h2 为 `code-scalpel (dogfood)`，截图 `/tmp/ua-cards-project-meta-overview-live.png` |
