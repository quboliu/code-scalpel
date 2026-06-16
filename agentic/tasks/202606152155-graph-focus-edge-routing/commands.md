# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `view_image /home/quboliu/WorkSpace/DataVolume/pics/PixPin_2026-06-16_09-53-52.png` | 查看用户截图，确认箭头/线条症状 | 成功 |
| 2 | `rg -n "focusSymbol|relGeom|FOCUS_SOURCE|focus-edge|arrow|..." web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map` | 搜索前端聚焦线与箭头实现 | 成功 |
| 3 | `rg -n "relEdge|build.*route|EdgeRoute|routes|arrow|LineString|..." pkg/api/graph pkg/graph/layout` | 搜索后端 relEdge 和路由生成逻辑 | 成功 |
| 4 | `git status --short && date +%Y%m%d%H%M` | 确认工作树状态并生成任务 ID | 成功，得到 `202606152155` |
| 5 | `sed -n '480,730p' MapLibreView.tsx` | 查看 `edgeLine()` 和 `focusSymbol()` | 成功 |
| 6 | `sed -n '600,650p' lib/style.ts` | 查看 `focus-edge-arrow` 图层配置 | 成功 |
| 7 | `sed -n '1080,1325p' pkg/api/graph/map_geojson.go` | 查看 `buildRooms()` 和 relEdge 输出 | 成功 |
| 8 | `sed -n '650,825p' pkg/api/graph/map_geojson.go` | 查看路网和 backbone route 逻辑 | 成功 |
| 9 | `sed -n '1,220p' geojsonApi.ts` | 查看前端 GeoJSON 拉取入口 | 成功 |
| 10 | `rg -n "map.*geo|geojson|GraphMap|map/geo|/graph/map" pkg/api/graph pkg/api` | 定位 map geojson API | 成功 |
| 11 | `rg -n "parseReadsAndWrites|parseWriteTargets" .` | 确认截图中的函数来源 | 成功，位于 `pkg/analyzer/javajdt/expressions.go` |
| 12 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ... fetch /graph/map/geojson ...` | 从 live GeoJSON 抽取 `parseReadsAndWrites` 相关符号和 relEdge | 成功，确认路由绕行比例和首尾点问题 |
| 13 | `mkdir -p agentic/tasks/202606152155-graph-focus-edge-routing` | 创建任务目录 | 成功 |
| 14 | `apply_patch` | 写入需求、现状、设计文档 | 成功 |
| 15 | `apply_patch` | 修改 `MapLibreView.tsx`，增加聚焦路由绕行降级 | 成功 |
| 16 | `apply_patch` | 修改 `lib/style.ts`，提高聚焦箭头 spacing | 成功 |
| 17 | `cd web/app && npx tsc --noEmit` | TypeScript 检查 | 成功 |
| 18 | `git diff -- MapLibreView.tsx lib/style.ts` | 复核代码 diff | 成功 |
| 19 | `make test-frontend` | 运行前端测试 | 成功，26 个测试文件、154 个用例通过 |
| 20 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 构建并部署 live frontend | 成功，frontend / server / decompiler 启动 |
| 21 | `curl -fsS http://192.168.67.3:8080/health && curl -fsSI http://192.168.67.3:3000/codesets/.../graph \| head -n 1` | 部署后健康检查和页面访问检查 | 成功，healthy 与 HTTP 200 |
| 22 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 检查容器状态 | 成功，server healthy，frontend running |
| 23 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ... click parseReadsAndWrites ...` | 第一次症状级验证 | 失败，硬编码坐标查询时序下未命中 rendered symbol |
| 24 | `rg -n "id: 'symbol'|symbolKind|icon-image|..." lib/style.ts` | 查看 symbol layer 的 minzoom 和碰撞配置 | 成功 |
| 25 | `sed -n '500,705p' lib/style.ts` | 复核 symbol/focus layers | 成功 |
| 26 | `git diff --stat && git status --short` | 查看当前变更范围 | 成功 |
| 27 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ... symbol scan ...` | 多 zoom 扫描目标符号是否可点击 | 成功，zoom 16-22 均命中 |
| 28 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ... click + screenshot ...` | 点击 `parseReadsAndWrites` 并截图验证 | 成功，panel 打开，console error 为 0，截图 `/tmp/graph-focus-edge-routing.png` |
| 29 | `view_image /tmp/graph-focus-edge-routing.png` | 视觉检查修复后线条 | 成功，关系线清晰，箭头不再重复刷屏 |
| 30 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ... rendered stats ...` | 统计 focus line / arrow layer 渲染数量 | 成功，`arrowRendered=1`，console error 为 0 |
| 31 | `git diff --check` | 最终 diff 空白检查 | 成功 |
| 32 | `git status --short && git diff --stat` | 提交前查看变更范围 | 成功 |
| 33 | `git add ... && git commit -m "fix(graph): 修正符号聚焦关系线绕行" ...` | 提交本次修复 | 成功，提交 `53e781dd` |
