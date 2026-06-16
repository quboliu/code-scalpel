## 验证环境

当前分支：

```text
feat/graph-file-region-geometry
```

预览部署：

```text
前端：http://192.168.67.3:3002
后端：http://192.168.67.3:8082
页面：http://192.168.67.3:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

## 自动化验证

### 后端测试

```text
go test ./pkg/api/graph
```

结果：通过。

```text
go test ./pkg/api/...
```

结果：通过。

覆盖点：

- `symbolLayout` 输出 `nearestSpacing` 与 `visibilityRank`。
- `symbolRevealZoomForNeighborSpacing` 对充足间距、紧密间距、首个符号均有正确边界行为。
- `buildRooms` 输出的 symbol feature 均带 `revealZoom` 与 `visibilityRank`。

### 前端合同测试

```text
PATH=<主 worktree node_modules/.bin> NODE_PATH=<主 worktree node_modules> npm test -- --run src/__tests__/codesets/map-style-symbol-core.test.ts
```

结果：通过，3 个测试通过。由于 feature worktree 本身没有 `node_modules`，首次直接 `npm test` 失败；随后借用主 worktree 现有依赖执行成功。执行时有 `vitest.config.ts` 模块解析 warning，但测试结果为通过。

覆盖点：

- `symbol-core` 没有 `text-field`。
- `symbol-core` 设置 `icon-allow-overlap:true` 与 `icon-ignore-placement:true`。
- `symbol-label` 是 text-only 辅助层。
- 旧 `symbol` 图层 id 不存在。
- 交互源码不查询 `symbol-label`。

### Docker 构建

```text
docker build -f deployments/docker/Dockerfile.server -t code-scalpel-server:file-region-preview .
```

结果：通过。

```text
docker build -f web/app/Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://192.168.67.3:8082 -t code-scalpel:file-region-preview web/app
```

结果：通过。Next build 仅输出既有 lint warnings，无新增阻断错误。

## 部署验证

重新部署预览容器：

- `codescalpel-server-file-region-preview` → `8082:8080`
- `codescalpel-frontend-file-region-preview` → `3002:3000`

健康检查：

```text
curl -fsS http://127.0.0.1:8082/health
```

结果：

```json
{"service":"code-scalpel-api","status":"healthy"}
```

页面检查：

```text
curl -I -fsS http://127.0.0.1:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

结果：HTTP 200。

## 数据验证

真实登录后拉取 GeoJSON：

```text
GET /api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/map/geojson
```

结果：

- symbol 总数：6284
- 缺 `revealZoom`：0
- 缺 `visibilityRank`：0

`revealZoom` 分布：

```text
z8  <= 1249
z10 <= 2065
z12 <= 2418
z14 <= 2837
z16 <= 3187
z20 <= 3675
z22 <= 6284
```

结论：符号不是同一 zoom 全部冒出，spacing-aware 渐进显现生效。

## 真实浏览器症状级验证

验证脚本：

```text
agentic/tasks/202606160552-symbol-core-reveal-zoom/verify-symbol-core.cjs
```

使用 `frontend-verify` harness 打真实 `3002/8082`，自动登录，不落盘 token。

验证结果：

- `symbol-core` 存在。
- `symbol-label` 存在。
- 旧 `symbol` layer 不存在。
- `symbol-core` 的 `icon-allow-overlap=true`。
- `symbol-core` 的 `icon-ignore-placement=true`。
- `symbol-core` 没有 `text-field`。
- `ContextAssembler` 从 z8.25、z10、z12、z16、z20、z22 均能查询到 `symbol-core`。
- `NewContextAssembler` 从 z8.25、z10、z12、z16、z20、z22 均能查询到 `symbol-core`。
- `RunAnalyze` 从真实出现层级 z21.25 到 z22 均能查询到 `symbol-core`。
- 真实点击 `ContextAssembler` 的 `symbol-core` 后，右侧信息框打开 `symbol` 详情。
- focus filter 包含 `ContextAssembler` 与 `NewContextAssembler`，说明一跳关系联动仍正常。
- console error：0。

截图：

```text
/tmp/code-scalpel-symbol-core-monotonic.png
```

## 发现与处理

1. MapLibre filter 中的 `['zoom']` 在实测中按整数 zoom 阶段生效。因此 `revealZoom=20.14` 的符号真实首次出现会落在 21.x，而不是 20.14 附近。这个行为是保守延迟，不破坏“出现后不消失”。验证脚本已按真实出现层级起测。
2. 第一次点击验证使用了 `map.project()` 的容器内坐标直接喂给 `page.mouse.click()`，导致没点到符号。修正为加 canvas `getBoundingClientRect()` 偏移后，真实点击验证通过。

## 结论

本任务的核心验收已通过：符号本体由 `symbol-core` 稳定承载，不再受 collision placement 控制；名称标签独立为 `symbol-label`，可碰撞隐藏但不影响节点存在；真实浏览器验证确认低 zoom 与高 revealZoom 符号出现后继续放大不消失。
