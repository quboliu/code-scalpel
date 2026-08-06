| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 提交前确认当前 worktree 状态 | 成功 |
| 2 | `find agentic/tasks/202606160531-symbol-visibility-monotonic-analysis -maxdepth 1 -type f -printf '%f\n' | sort` | 确认待提交审核文件 | 成功 |
| 3 | `apply_patch` | 补记审核任务命令日志 | 成功 |
| 4 | `git add agentic/tasks/202606160531-symbol-visibility-monotonic-analysis && git commit ... && git push` | 开工前提交并推送 Claude 审核上下文 | 成功；提交 `0d660529` |
| 5 | `date +%Y%m%d%H%M` | 生成实现任务 task-id | 成功；`202606160552` |
| 6 | `nl -ba pkg/api/graph/map_symbol_layout.go | sed -n '1,320p'` | 阅读后端符号布局实现 | 成功 |
| 7 | `nl -ba pkg/api/graph/map_geojson.go | sed -n '1180,1285p'` | 阅读 symbol GeoJSON 输出位置 | 成功 |
| 8 | `rg -n "layers:\s*\[.*symbol|on\('click', 'symbol'|queryRenderedFeatures\([^\n]*symbol|\['symbol'|\"symbol\"" ...` | 搜索前端交互锚定 `symbol` 的位置 | 成功 |
| 9 | `mkdir -p agentic/tasks/202606160552-symbol-core-reveal-zoom` | 创建实现任务目录 | 成功 |
| 10 | `apply_patch` | 创建需求、现状、设计和命令日志文档 | 成功 |
| 11 | `rg -n "symbolBoundaryClearance|symbolCircleDiameter|pixelsToWorld|worldToPixels|MinZoom|fitZoom|type mapProjection|func \(.*\) pt|roundCoord" ...` | 查找后端 zoom/像素/世界坐标换算 helper | 成功 |
| 12 | `apply_patch` | 修改 `map_symbol_layout.go`，输出 `nearestSpacing` 与 `visibilityRank` | 成功 |
| 13 | `apply_patch` | 修改 `map_geojson.go`，新增 spacing-aware `revealZoom` 输出 | 成功 |
| 14 | `nl -ba .../style.ts` / `nl -ba .../MapLibreView.tsx` | 阅读前端图层与交互代码 | 成功 |
| 15 | `apply_patch` | 拆分 `symbol-core` / `symbol-label` 图层，新增 `symbolRevealFilter` | 成功 |
| 16 | `apply_patch` | 将前端点击、hover、右键、清空护栏迁移到 `symbol-core` | 成功 |
| 17 | `rg -n "symbolSafetyFilter|symbolRevealFilter|\['symbol'|'symbol'|\"symbol\"|SYMBOL_CORE_LAYER_ID|SYMBOL_LABEL_LAYER_ID" ...` | 检查旧 `symbol` layer id 残留 | 成功；仅语义 kind 与测试字符串保留 |
| 18 | `cat web/app/package.json` / `rg -n "vitest|jest|tsx|ts-node|node:test|npm test|lint" ...` | 确认前端测试体系 | 成功；`rg package.json` 中根目录无 `package.json` 报错，但输出了 web/app 结果 |
| 19 | `apply_patch` | 新增 Vitest 样式合同测试 | 成功 |
| 20 | `apply_patch` | 补充后端 GeoJSON 与布局单元测试 | 初次失败；上下文不匹配 |
| 21 | `nl -ba pkg/api/graph/map_geojson_test.go | sed -n ...` | 精确定位测试插入点 | 成功 |
| 22 | `apply_patch` | 分块补充后端测试 | 成功 |
| 23 | `gofmt -w pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson.go pkg/api/graph/map_geojson_test.go` | Go 代码格式化 | 成功 |
| 24 | `npm test -- --run src/__tests__/codesets/map-style-symbol-core.test.ts` | 尝试在 feature worktree 跑前端测试 | 失败；worktree 无 `node_modules`，`vitest: not found` |
| 25 | `go test ./pkg/api/graph` | 后端图谱包测试 | 成功 |
| 26 | `git diff -- ... | sed -n '1,260p'` | 审查主要代码差异 | 成功 |
| 27 | `go test ./pkg/api/...` | 后端 API 包测试 | 成功 |
| 28 | `git diff --check` | 检查空白错误 | 成功 |
| 29 | `rg -n "layers:\s*\[[^\]]*SYMBOL_LABEL_LAYER_ID|map\.on\('click',\s*SYMBOL_LABEL_LAYER_ID|layers:\s*\['symbol'|map\.on\('click',\s*'symbol'|id:\s*'symbol'" ...` | 静态确认交互不命中 `symbol-label`，旧 `symbol` layer id 不再存在 | 成功 |
| 30 | `PATH=... NODE_PATH=... npm test -- --run src/__tests__/codesets/map-style-symbol-core.test.ts` | 借用主 worktree 依赖执行新增 Vitest 测试 | 成功；有模块解析 warning，测试 3 通过 |
| 31 | `docker build -f deployments/docker/Dockerfile.server -t code-scalpel-server:file-region-preview .` | 构建 server 预览镜像 | 成功 |
| 32 | `docker build -f web/app/Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://192.168.67.3:8082 -t code-scalpel:file-region-preview web/app` | 构建前端预览镜像 | 成功；仅既有 lint warnings |
| 33 | `docker ps --format ... | rg 'codescalpel-(server|frontend)-file-region-preview|:3002|:8082'` | 确认预览端口占用 | 成功 |
| 34 | `docker inspect codescalpel-server-file-region-preview ...` | 读取旧预览容器 env/mount/network | 成功 |
| 35 | `docker rm -f codescalpel-server-file-region-preview codescalpel-frontend-file-region-preview` | 移除旧预览容器 | 成功 |
| 36 | `docker run -d --name codescalpel-server-file-region-preview ... code-scalpel-server:file-region-preview` | 启动新 server 预览容器 | 成功 |
| 37 | `docker network connect deployments_render-internal codescalpel-server-file-region-preview` | 将 server 接入 render 内部网络 | 成功 |
| 38 | `docker run -d --name codescalpel-frontend-file-region-preview ... code-scalpel:file-region-preview` | 启动新前端预览容器 | 成功 |
| 39 | `docker ps --format ...` / `curl -fsS http://127.0.0.1:8082/health` / `curl -I -fsS http://127.0.0.1:3002/.../graph` | 预览容器、健康检查、页面 HTTP 验证 | 成功 |
| 40 | `curl login + curl geojson + jq ...` | 真实 API 拉取 GeoJSON，检查符号字段 | 成功；6284 个符号均有 `revealZoom` 与 `visibilityRank` |
| 41 | `jq '[.features[] | select(.properties.kind=="symbol") | .properties.revealZoom] | ...'` | 检查 `revealZoom` 分布 | 成功；z8=1249、z10=2065、z22=6284 |
| 42 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 读取 frontend-verify skill 指令 | 成功 |
| 43 | `apply_patch` | 新增真实浏览器验证脚本 `verify-symbol-core.cjs` | 成功 |
| 44 | `node agentic/tasks/.../verify-symbol-core.cjs` | 首次浏览器验证 | 失败；发现 MapLibre filter 中 `['zoom']` 按整数 zoom 阶段生效，脚本起测 zoom 过早 |
| 45 | `apply_patch` | 调整验证脚本按真实整数门槛起测 | 成功 |
| 46 | `node agentic/tasks/.../verify-symbol-core.cjs` | 第二次浏览器验证 | 成功；单调性通过，console error 0 |
| 47 | `view_image /tmp/code-scalpel-symbol-core-monotonic.png` | 目视确认浏览器截图非空且符号可见 | 成功 |
| 48 | `apply_patch` | 扩展浏览器脚本，验证真实点击 `symbol-core` 打开信息框 | 成功 |
| 49 | `node agentic/tasks/.../verify-symbol-core.cjs` | 第三次浏览器验证 | 失败；测试脚本使用了容器内坐标，真实鼠标需要页面视口坐标 |
| 50 | `apply_patch` | 修正点击验证坐标，加 canvas `getBoundingClientRect()` 偏移 | 成功 |
| 51 | `node agentic/tasks/.../verify-symbol-core.cjs` | 第四次浏览器验证 | 成功；单调性、点击信息框、focus filter、console error 0 均通过 |
| 52 | `git status --short --branch` / `git diff --stat` / `git diff --name-only` | 交付前查看变更范围 | 成功 |
| 53 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补全命令日志 | 成功 |
| 54 | `git diff --check` / `git status --short --branch` / `git diff --stat` | 提交前空白和变更范围检查 | 成功 |
| 55 | `apply_patch` | 补记最终检查命令 | 成功 |
