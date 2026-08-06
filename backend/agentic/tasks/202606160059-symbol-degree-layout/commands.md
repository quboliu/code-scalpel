# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务目录时间前缀 | 成功，得到 `202606160059` |
| 2 | `git status --short` | 检查工作区初始状态 | 成功，初始无未提交改动 |
| 3 | `rg -n "arrangeSymbolsInProvince|symbolLayout|symbol.*degree|relEdge|Symbol|symbolAnchorByID|relation|Relationship|CALLS|REFERENCES|DEFINES|CONTAINS" pkg/api/graph tests pkg -g'*.go'` | 定位符号布局和关系数据链路 | 成功，确认 `relEdges` 已进入 `buildRooms` |
| 4 | `sed -n '80,130p' pkg/graph/neo4j/symbols.go` | 阅读房间级关系边查询 | 成功，确认关系类型为 `CALLS/RETURNS/IMPLEMENTS/EMBEDS` |
| 5 | `sed -n '1070,1360p' pkg/api/graph/map_geojson.go` | 阅读 buildRooms 符号输出和关系路由 | 成功，确认容器锚点是独立特殊逻辑 |
| 6 | `sed -n '690,815p' pkg/api/graph/map_geojson_test.go` | 阅读现有符号布局测试 | 成功，确认测试覆盖容器聚合、径向布局、确定性 |
| 7 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -printf '%f\\n' | sort` | 查看任务模板文件 | 成功 |
| 8 | `git status --short` | 中断后重新检查工作区 | 成功，仍无业务代码改动 |
| 9 | `sed -n '360,450p' pkg/api/graph/map_geojson.go` | 阅读 GeoJSON 构建调用位置 | 成功，确认 `buildRooms` 在路网前生成 |
| 10 | `rg -n "computeSymbolTerritories|groupOf|roomRectsByFile|symbolAnchor|isContainer|memberCount|glyphScale|symbolKind" web pkg/api/graph -g'*.go' -g'*.ts' -g'*.tsx' -g'*.js' -g'*.jsx'` | 检查后端布局结果和前端消费点 | 成功，定位前端 symbol sort key |
| 11 | `sed -n '1,95p' pkg/graph/neo4j/symbols.go` | 阅读 ProjectSymbol 数据结构和读取过滤条件 | 成功 |
| 12 | `sed -n '235,315p' pkg/api/graph/map_territory.go` | 确认 symbol territory 当前调用影响 | 成功，当前主 GeoJSON 未直接调用 |
| 13 | `sed -n '600,635p' web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts` | 阅读 symbol 图层样式 | 成功，确认碰撞排序未使用 degree |
| 14 | `sed -n '1,520p' pkg/api/graph/map_router.go` | 阅读符号级路由器对种子矩形的依赖 | 成功，确认仍需输出 room rect |
| 15 | `mkdir -p agentic/tasks/202606160059-symbol-degree-layout` | 创建任务目录 | 成功 |
| 16 | `apply_patch` | 新增需求、现状、设计和命令记录 | 成功 |
| 17 | `apply_patch` | 修改后端 symbol layout 结构与 degree 优先布局算法 | 成功 |
| 18 | `apply_patch` | 修改 `buildRooms`，统计 degree、统一容器输出、暴露 `degree/layoutRank` | 成功 |
| 19 | `apply_patch` | 更新后端布局测试，新增 degree rank 测试 | 成功 |
| 20 | `apply_patch` | 更新前端 MapLibre symbol 碰撞排序为 degree 优先 | 成功 |
| 21 | `gofmt -w pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson.go pkg/api/graph/map_geojson_test.go` | 格式化 Go 代码 | 成功 |
| 22 | `go test ./pkg/api/graph` | 运行图谱地图后端单元测试 | 成功 |
| 23 | `npm run lint` | 运行前端 lint | 成功；仅有既有 warning |
| 24 | `npm run build` | 运行前端生产 build 与类型检查 | 成功；仅有既有 warning |
| 25 | `find . -maxdepth 3 \( -name 'docker-compose*.yml' -o -name 'compose*.yml' -o -name 'deploy*.sh' -o -name 'Makefile' \) -print \| sort` | 查找部署入口 | 成功 |
| 26 | `rg -n "3000|8080|8088|server|frontend|next|compose|deploy|restart" README.md docs deployments scripts Makefile docker-compose*.yml -g'*'` | 查找部署说明 | 失败；命令范围过宽扫入 node_modules 和不可读数据卷，后续改用窄范围命令 |
| 27 | `ps -ef \| rg "(next|code-scalpel|go run|air|node server|npm run dev)" \| rg -v rg` | 查看本机相关进程 | 成功 |
| 28 | `sed -n '1,220p' .agents/skills/frontend-verify/SKILL.md` | 读取 frontend-verify 技能说明 | 成功 |
| 29 | `docker compose -f deployments/docker-compose.yml ps --format json` | 查看主栈服务状态 | 成功 |
| 30 | `docker compose -f deployments/docker-compose.yml up -d --build server frontend` | 重建并部署 server/frontend | 成功；compose 依赖也重建了 decompiler |
| 31 | `curl -fsS http://localhost:8080/health` | 后端健康检查 | 成功，返回 healthy |
| 32 | `curl -fsS -I http://localhost:3000/codesets` | 前端 HTTP 检查 | 成功，返回 HTTP 200 |
| 33 | `docker compose -f deployments/docker-compose.yml ps server frontend --format json` | 检查部署后 server/frontend 状态 | 成功，server healthy，frontend running |
| 34 | `curl ... /api/v1/auth/login && curl ... /api/v1/projects` | 使用 demo 登录后列出项目，确认可验证的 projectId | 成功；未打印 token |
| 35 | `apply_patch` | 新增 `verify-map-layout.cjs` API 契约验证脚本 | 成功 |
| 36 | `CS_EMAIL=... CS_PASSWORD=... node agentic/tasks/202606160059-symbol-degree-layout/verify-map-layout.cjs` | 验证 GeoJSON symbol 的 degree/rank 契约和 rank 排序 | 成功，0 个缺字段，0 个排序违例 |
| 37 | `sed -n '1,220p' .agents/skills/frontend-verify/verify.cjs` | 阅读 frontend-verify harness 参数 | 成功 |
| 38 | `apply_patch` | 新增 `frontend-smoke.cjs` 真实前端冒烟脚本 | 成功 |
| 39 | `CS_BASE_URL=... node agentic/tasks/202606160059-symbol-degree-layout/frontend-smoke.cjs` | 第一次运行真实前端冒烟 | 失败；脚本使用了当前 puppeteer 版本没有的 `page.waitForTimeout` |
| 40 | `apply_patch` | 修复冒烟脚本，改用 `ctx.sleep` | 成功 |
| 41 | `CS_BASE_URL=... node agentic/tasks/202606160059-symbol-degree-layout/frontend-smoke.cjs` | 第二次运行真实前端冒烟 | 成功；源数据全部有 degree/rank，console error 0，但初始 LOD 下 renderedSymbols 为 0 |
| 42 | `view_image /tmp/symbol-degree-layout.png` | 查看全图截图 | 成功，确认地图非空 |
| 43 | `apply_patch` | 增强冒烟脚本：跳到最高 degree symbol 并 zoom=12 验证符号渲染 | 成功 |
| 44 | `CS_BASE_URL=... node agentic/tasks/202606160059-symbol-degree-layout/frontend-smoke.cjs` | 第三次运行真实前端冒烟 | 成功；zoom=12 后 renderedSymbols=10，console error 0 |
| 45 | `view_image /tmp/symbol-degree-layout.png` | 查看 zoom 后符号级截图 | 成功，确认符号节点和关系线可见 |
| 46 | `apply_patch` | 新增验证记录和交付总结，补充命令记录 | 成功 |
| 47 | `git status --short` | 检查最终工作区范围 | 成功，仅包含本任务代码与文档 |
| 48 | `git diff --stat` | 查看最终改动规模 | 成功 |
| 49 | `git diff --check` | 检查空白错误 | 成功，无输出 |
| 50 | `apply_patch` | 补充最终 git 检查命令记录 | 成功 |
| 51 | `git add ... && git commit ...` | 提交本次功能升级 | 成功 |
| 52 | `git push` | 推送到远端 | 成功 |
