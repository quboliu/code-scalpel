| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `view_image ~/WorkSpace/DataVolume/pics/PixPin_2026-06-16_18-41-23.png` | 查看用户截图并确认症状 | 成功；F-S 是端点，线在 M 处折返 |
| 2 | `rg -n \"symbolBackbone|buildRooms|roadSegmentIDsForPolyline|segmentIds|relationshipPathID|reledge|bundle|RETURNS|filletPolyline|routeAlongBackbone\" ...` | 定位后端路由和关系路径代码 | 成功；同文件关系走 `symbolBackbone` |
| 3 | `rg -n \"road-bundle-highlight|focusSymbol|collectSymbolRoads|...\" ...` | 定位前端点击高亮逻辑 | 成功；前端按 `relEdge.segmentIds` 高亮已有 bundle RoadSegment |
| 4 | `sed -n '1190,1465p' pkg/api/graph/map_geojson.go` | 阅读 `buildRooms()` 关系路由实现 | 成功 |
| 5 | `sed -n '825,1045p' pkg/api/graph/map_geojson.go` | 阅读 `backbone`、Gabriel graph、`pointsToBackbone()` 实现 | 成功 |
| 6 | `curl /health` / `docker compose ps server frontend` | 确认主服务运行 | 成功；后端 healthy，前端运行 |
| 7 | `curl auth/login` + `curl /graph/map/geojson -o /tmp/code-scalpel-map.geojson` | 获取当前项目 GeoJSON | 成功；17596 个 feature |
| 8 | `jq` 查询 `NewHandler`、`Handler`、`GetUploadURL` 符号坐标和 `RETURNS` relEdge | 验证实际几何与路径归属 | 成功；relEdge 几何为 `NewHandler -> GetUploadURL -> Handler` |
| 9 | `node` 计算 Gabriel 直径圆条件 | 验证为什么直接边被删除 | 成功；`GetUploadURL` 落在直径圆内 |
| 10 | `date +%Y%m%d%H%M` / `git status --short --branch` | 创建任务记录前确认上下文 | 成功；任务 id `202606161016`，工作区原先干净 |
| 11 | `apply_patch` | 写入诊断交付和命令记录 | 成功 |
