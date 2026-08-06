# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree add ../code-scalpel-symbol-layout -b feat/symbol-radial-layout` | 在仓库父目录创建第四需求独立 worktree 和分支 | 成功 |
| 2 | `rg -n "symbol layout\|layoutSymbols\|build.*Symbol\|SymbolLayout\|placeSymbol\|file polygon\|province\|map_symbol" pkg api tests -S` | 搜索 symbol 布局相关实现 | 失败，`api` 目录不存在；随后改用正确路径继续调研 |
| 3 | `rg -n "arrangeSymbols\|computeSymbolTerritories\|symbolLayout\|kindBucket\|squarifyTreemap\|treeItem\|buildRooms\|symbol" pkg/api/graph tests -S` | 定位当前 symbol 布局调用链、测试和 territory 逻辑 | 成功 |
| 4 | `mkdir -p agentic/tasks/202606151434-symbol-radial-layout` | 创建任务文档目录 | 成功 |
| 5 | `gofmt -w pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson.go pkg/api/graph/map_geojson_test.go` | 格式化 Go 代码 | 成功 |
| 6 | `go test ./pkg/api/graph -run 'TestArrangeSymbols\|TestBuildRooms\|TestComputeSymbolTerritories'` | 运行 focused graph 测试 | 失败，Go `const` 不能调用 `math.Sqrt`；已修复 |
| 7 | `gofmt -w pkg/api/graph/map_symbol_layout.go && go test ./pkg/api/graph -run 'TestArrangeSymbols\|TestBuildRooms\|TestComputeSymbolTerritories'` | 修复后重跑 focused 测试 | 成功 |
| 8 | `go test ./pkg/api/graph` | 运行 graph 包完整测试 | 成功 |
| 9 | `go test ./...` | 运行全仓 Go 测试 | 成功 |
| 10 | `gofmt -w pkg/api/graph/map_symbol_layout.go && go test ./pkg/api/graph -run 'TestArrangeSymbols\|TestBuildRooms\|TestComputeSymbolTerritories' && go test ./pkg/api/graph && go test ./...` | 清理过期注释后重新执行格式化和完整验证 | 成功 |
| 11 | `git add pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson.go pkg/api/graph/map_geojson_test.go agentic/tasks/202606151434-symbol-radial-layout && git commit -m "feat(graph): 实现文件内符号径向布局" -m "task: 202606151434-symbol-radial-layout"` | 提交子 worktree 的实现与任务文档 | 成功 |
| 12 | `git status --short --branch` | 检查子 worktree 状态 | 成功，分支干净 |
| 13 | `git rev-parse HEAD && git show --name-only --format='%H%n%s%n%b' --stat HEAD` | 获取提交 hash 和提交文件清单 | 成功 |
| 14 | `git status --short --branch`（主 worktree） | 确认没有在本任务处理主 worktree；观察并行任务状态 | 成功，主 worktree 有并行任务产生的未提交改动，未处理 |
| 15 | `git worktree list` | 确认 worktree 路径、分支和 HEAD | 成功 |
| 16 | `git add agentic/tasks/202606151434-symbol-radial-layout/commands.md && git commit --amend --no-edit` | 补记命令记录并 amend 当前提交 | 成功 |
| 17 | `git worktree list` | 主 agent 复核子 worktree 和主 worktree HEAD | 成功 |
| 18 | `git -C ../code-scalpel-symbol-layout status --short --branch` | 检查子 worktree 是否干净 | 成功 |
| 19 | `git -C ../code-scalpel-symbol-layout show --stat --oneline --decorate --no-renames HEAD` | 复核子 agent commit 范围 | 成功 |
| 20 | `git -C ../code-scalpel-symbol-layout show --name-only --format=... HEAD` | 查看子 agent commit 文件清单 | 成功 |
| 21 | `sed -n ... 03-design.md / 04-verification.md` | 审查子 agent 设计与验证文档 | 成功 |
| 22 | `sed -n ... map_symbol_layout.go / map_geojson_test.go` | 审查径向布局实现和测试 | 成功 |
| 23 | `git cherry-pick --no-commit 0018cf640d3d519daf01818008485a81cc412c73` | 将第四需求接入主 worktree | 成功；自动合并无冲突 |
| 24 | `rg -n "labelPt = proj.pt\\(rect.CenterX\\(\\), rect.Y\\)|arrangeSymbolsInProvince|building-label|maxzoom" ...` | 确认前三个需求关键改动未被覆盖，且 `buildRooms` 已切到径向布局 | 成功 |
| 25 | `git diff --cached --stat` | 查看 staged 合并范围 | 成功 |
| 26 | `go test ./pkg/api/graph -run 'TestArrangeSymbols|TestBuildRooms|TestComputeSymbolTerritories'` | 主 worktree focused 验证 | 成功 |
| 27 | `go test ./pkg/api/graph` | 主 worktree graph 包测试 | 成功 |
| 28 | `go test ./...` | 主 worktree 全仓 Go 测试 | 成功 |
| 29 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 重建并部署 server，使 live GeoJSON 使用新布局 | 成功；因依赖关系也重建 decompiler，无 `down -v` |
| 30 | `curl -fsS http://192.168.67.3:8080/health && curl -fsS -I http://192.168.67.3:3000/codesets/.../graph` | 检查 live 后端健康与前端页面可访问 | 成功；healthy / 200 |
| 31 | `frontend-verify` Puppeteer 脚本 | 首次真实页面验证 symbol 径向分布 | 成功，但发现 `querySourceFeatures` 有重复 symbol，需要按 `symbolId` 去重后复核 |
| 32 | `frontend-verify` Puppeteer 去重脚本 | 真实页面验证 symbol 中心、polygon 内约束、角向分布和渲染 | 成功；5930 leaf symbols，0 个样本外溢，8/8 角向扇区，console errors 0 |
| 33 | `view_image /tmp/graph-symbol-radial-layout-deduped.png` | 目视检查径向布局截图 | 成功 |
| 34 | `apply_patch` | 更新 04/05 与 commands，记录主线合并和 live 验证 | 成功 |
