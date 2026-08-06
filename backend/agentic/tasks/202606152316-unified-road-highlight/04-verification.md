# 验证记录

## 静态与单元验证

- `gofmt -w pkg/api/graph/map_router.go pkg/api/graph/map_layout.go pkg/api/graph/map_geojson.go pkg/api/graph/map_geojson_test.go pkg/api/graph/map_router_test.go`：通过。
- `go test ./pkg/api/graph`：通过。
- `cd web/app && npx tsc --noEmit --pretty false`：通过。

## 部署验证

- `docker compose -f deployments/docker-compose.yml build server frontend`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps server frontend`：通过，只重启 server/frontend。
- `curl -fsS http://localhost:8080/health`：最终通过，返回 `{"service":"code-scalpel-api","status":"healthy"}`。首次紧接重启执行时出现 `Recv failure: Connection reset by peer`，属服务尚未完成启动，等待后复查健康。

## API 产物对账

对 live 项目 `971fb8c1-fad7-4a8a-b181-33132db7f064` 抽样符号：

- 符号：`func:github.com/quboliu/code-scalpel/backend/cmd/bench-neo4j.benchmarkQueries`
- 一跳关系 RoadSegment ID：58 个。
- 对应 bundle RoadSegment：58 个。
- 缺失 bundle：0 个。
- 最近 RoadSegment 端点到符号中心距离：`4.4721359536386583e-7` 地图单位，确认 access stub 已接到符号中心。

## 前端症状级验证

使用 `agentic/tasks/202606152316-unified-road-highlight/verify-road-highlight.cjs` 访问真实页面 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`，注入真实登录态并点击可见符号。

结果：

- `focus-edge-line` 渲染数：0，旧独立 focus 线未出现。
- `road-bundle-highlight` 渲染数：2，新 RoadSegment 高亮出现。
- 信息框：存在。
- 信息框类型：`symbol`。
- 信息框关系路径包含 `道路段：40` 与 `道路段：23`。
- Console errors：0。
- 截图：`/tmp/road-highlight.png`。

## 中途发现与修正

- 初版验证脚本误把 MapLibre canvas 内坐标当页面坐标，导致点击落到文件面而非符号；已修正为加上 canvas bounding rect 偏移。
- 点中符号后曾出现 `segmentIds` 与 `bundle` 对齐但高缩放下 `road-bundle-highlight` 不渲染。根因是文件内 router 的 RoadSegment 起点在路由列/房间边缘，不在真实符号中心；高缩放视口只覆盖徽章附近。已把符号中心到路由信道的 access stub 纳入同一套 RoadSegment。
