# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606160410` |
| 2 | `git status --short --branch` | 确认 feature worktree 状态 | 成功，干净 |
| 3 | `sed ... agentic/tasks/202603100322-_template/...` | 查看任务文档模板 | 成功；`commands.md` 模板不存在，改用 AGENTS 表格格式 |
| 4 | `sed ... map_geojson.go / map_geojson_test.go / MapLibreView.tsx` | 阅读相关实现和测试 | 成功 |
| 5 | `mkdir -p ... && cp -a ... && rm -rf ...` | 纠正任务文档误落 main，移动到 feature worktree | 成功，main 恢复干净 |
| 6 | `gofmt -w pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson.go pkg/api/graph/map_geojson_test.go` | 格式化 Go 改动 | 成功 |
| 7 | `go test ./pkg/api/graph` | 局部 graph map 回归测试 | 首次失败，暴露安全距候选未按最近边界硬过滤；修复后通过 |
| 8 | `go test ./pkg/api/...` | 后端相关包测试 | 成功 |
| 9 | `npm run build` | 尝试本地前端构建 | 失败，worktree 未安装 `node_modules/next`；改以 Docker build 作为门禁 |
| 10 | `docker build -f deployments/docker/Dockerfile.server -t code-scalpel-server:file-region-preview .` | 构建预览后端镜像 | 成功 |
| 11 | `docker build -f web/app/Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://192.168.67.3:8082 -t code-scalpel:file-region-preview web/app` | 构建预览前端镜像，含 `npm ci` 和 `next build` | 成功，仅既有 lint warning |
| 12 | `docker rm -f codescalpel-server-file-region-preview codescalpel-frontend-file-region-preview` | 替换预览容器前清理旧容器 | 成功 |
| 13 | `docker run ... code-scalpel-server:file-region-preview` | 启动修复版预览后端到 `8082` | 成功 |
| 14 | `docker network connect deployments_render-internal codescalpel-server-file-region-preview` | 让预览后端接入内部渲染网络 | 成功 |
| 15 | `docker run ... code-scalpel:file-region-preview` | 启动修复版预览前端到 `3002` | 成功 |
| 16 | `curl -fsS http://127.0.0.1:8082/health` | 后端 health 冒烟 | 成功 |
| 17 | `curl -fsSI http://127.0.0.1:3002/codesets/.../graph` | 前端页面 HTTP 冒烟 | 成功，HTTP 200 |
| 18 | `curl ... /graph/map/geojson -o /tmp/code-scalpel-preview-map-fixed.geojson` | 拉取修复版真实 GeoJSON | 成功，17596 个 feature |
| 19 | `node - <<'NODE' ... visible symbol clearance scan ... NODE` | 全局检查可见 symbol 的 2.5x 边界安全距 | 成功，z=8/8.5/9/10/12/13 违规数均为 0 |
| 20 | `frontend-verify` harness 自定义脚本 | 真实浏览器打开预览页面并定位 `NewContextAssembler` | 成功，z=8.2 可 query 到目标 symbol，console error 0 |
