# 验证记录

## 静态与单元验证

- `go test ./pkg/api/graph`
  - 结果：通过。
  - 覆盖点：符号布局、容器锚点关系边、关系路网 segment 契约等图谱地图相关测试。

- `npm run lint`
  - 结果：通过。
  - 说明：存在仓库既有 React Hook / a11y 警告，本次改动没有新增 lint error。

- `npm run build`
  - 结果：通过。
  - 说明：Next.js 编译、类型检查、页面生成均通过；同样存在既有 lint warning。

## 部署验证

- 执行 `docker compose -f deployments/docker-compose.yml up -d --build server frontend`。
- 结果：`server` 与 `frontend` 已重建并重启；由于 compose 依赖配置，`decompiler` 也被重建并重启。
- 健康检查：
  - `curl -fsS http://localhost:8080/health` 返回 healthy。
  - `curl -fsS -I http://localhost:3000/codesets` 返回 HTTP 200。
  - `docker compose ... ps server frontend` 显示两者 running，server healthy。

## API 契约验证

执行 `verify-map-layout.cjs`，目标项目为 dogfood：

- projectId：`971fb8c1-fad7-4a8a-b181-33132db7f064`
- features：53435
- symbols：6284
- relEdges：3180
- bundles：41234
- filesWithSymbols：483
- filesWithDegreeSignal：393
- missingDegreeOrRank：0
- degreeRankViolations：0
- 最高 degree symbol：`Tool`，degree 58，layoutRank 0

结论：GeoJSON 的 symbol feature 已全部带 `degree/layoutRank`，且同一文件内 layoutRank 按 degree 非递增，没有发现 degree 排序违例。

## 真实前端冒烟

使用 `frontend-verify` harness 执行 `frontend-smoke.cjs`，目标页面：

`http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`

结果：

- MapLibre style loaded：true
- symbol layer 存在：true
- source symbols：13069
- symbolsWithDegree：13069
- 初始全图 zoom：5.6959，符号层未渲染，符合 LOD 预期。
- 跳转到最高 degree symbol 并 zoom=12 后，renderedSymbols：10。
- console errors：0。
- 截图：`/tmp/symbol-degree-layout.png`

结论：真实部署前端能加载地图，源数据包含新字段，放大后符号节点正常渲染。

## 已知非阻塞项

- Docker frontend build 期间 npm 输出 engine/audit warning，属于现有依赖栈问题，不是本次改动引入。
- Next lint/build 输出多处 React Hook warning，均为既有代码位置，与本次 symbol 布局改动无关。

