# 验证记录：图谱点击详情面板

## 静态与单元验证

- `go test ./pkg/api/graph -run 'TestGetMapEntityInsight|TestMapEntityInsightHandler|TestBuildRooms'`：通过。
- `go test ./pkg/api/graph`：通过。
- `cd web/app && npx tsc --noEmit`：通过。
- `make test-frontend`：通过，26 个测试文件、154 个测试。
- `go test ./...`：通过。
- `git diff --check`：通过。

## 部署验证

- 执行 `docker compose -f deployments/docker-compose.yml up -d --build server frontend`，server/frontend/decompiler 镜像构建并重建容器成功。
- 后续修正文件内容路径后，执行 `docker compose -f deployments/docker-compose.yml up -d --build frontend`，前端重新构建和启动成功。
- `curl -fsS http://192.168.67.3:8080/health` 返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- `curl -fsSI http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` 返回 HTTP 200。
- `docker compose -f deployments/docker-compose.yml ps server frontend` 显示 server 为 healthy，frontend 为 running。

## 症状级前端验证

使用 `frontend-verify` harness + Chromium 访问真实部署：

- 页面：`http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
- 截图：
  - `/tmp/graph-info-package-cached.png`
  - `/tmp/graph-info-file.png`
  - `/tmp/graph-info-symbol.png`
- 结果：
  - package 点击打开左侧信息框，显示文件结构、文件数、岛屿数、分散度、符号数和说明。
  - file 点击打开左侧信息框，显示完整文件内容、符号列表、内部点/外部点统计和说明。
  - symbol 点击打开左侧信息框，显示基本信息、入边/出边、逐条关系路径说明和源码片段；地图上同步保留关系边和相关点高亮。
  - 重复点击 package 后，`/graph/map/insight` 返回 `cached=true`，证明懒加载缓存生效。
  - 最终验证 `CONSOLE_ERRORS: 0`。

## 中途发现与修正

- 初版验证时，file 面板对 `/tmp/.../source/...` 绝对路径调用文件内容 API，返回 404。已在前端请求文件内容前剥离 `/source/` 前缀，改用源码包内相对路径。
- 前端验证脚本初期用 bbox 中心点击 package，遇到凹形包块和 building 覆盖导致点击被文件层抢走；验证脚本改为使用 MapLibre `queryRenderedFeatures` 扫描真实可点击点，产品代码无需为此调整。
- Next.js 生产构建输出多条既有 `react-hooks/exhaustive-deps` warning，均不在本次改动路径中，构建成功。
