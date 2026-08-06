# 04 部署与验证

## 文档信息

- Task ID: 202606160410-graph-symbol-clearance
- 需求标题: 图谱地图符号标签避让与边界安全距
- 日期: 2026-06-16
- 执行人: Codex
- 部署环境: 本机 Docker 预览，frontend `3002`，server `8082`

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 后端镜像 | `docker build -f deployments/docker/Dockerfile.server -t code-scalpel-server:file-region-preview .` | 通过 | 使用 feature worktree |
| 前端镜像 | `docker build -f web/app/Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://192.168.67.3:8082 -t code-scalpel:file-region-preview web/app` | 通过 | 含 `npm ci` + `next build`；仅既有 lint warning |
| 本地前端 | `npm run build` | 未通过 | worktree 未安装 `node_modules/next`，改用 Docker build 作为真实门禁 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| graph map | `go test ./pkg/api/graph` | 通过 | 覆盖安全距布局、min zoom 换算、GeoJSON 字段 |
| api 相关包 | `go test ./pkg/api/...` | 通过 | 全量相关后端测试 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 预览 API | `curl -fsS http://127.0.0.1:8082/health` | 通过 | 返回 healthy |
| 预览页面 | `curl -fsSI http://127.0.0.1:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` | 通过 | HTTP 200 |
| GeoJSON | 拉取 `/graph/map/geojson` | 通过 | 17596 个 feature，symbol 带 `boundaryClearanceWorld` / `minSymbolZoom` |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 包标签遮蔽 | symbol LOD 下 `district-label` 不再遮蔽 symbol | 浏览器图层显示 `district-label maxzoom=8`、`symbol minzoom=8` | 是 |
| `NewContextAssembler` | 拉近到 symbol LOD 后默认可 query 到目标 symbol | z=8.2 下 query 到 `NewContextAssembler` 和 `ContextAssembler` | 是 |
| 2.5x 安全距 | 所有已可见 symbol 满足边界距离 `>=2.5x` | z=8/8.5/9/10/12/13 违规数均为 0 | 是 |
| 浏览器错误 | 真实页面无 console error | `CONSOLE_ERRORS: 0` | 是 |

## 5. 部署步骤记录

1. 构建 server 预览镜像。
2. 构建 frontend 预览镜像，API 指向 `http://192.168.67.3:8082`。
3. 删除旧 `codescalpel-server-file-region-preview` / `codescalpel-frontend-file-region-preview` 容器。
4. 以新镜像启动 server 到 `8082`，接入 `deployments_codescalpel` 与 `deployments_render-internal` 网络。
5. 以新镜像启动 frontend 到 `3002`。

## 6. 实际验证结果

### 6.1 成功项

- 后端测试通过。
- Docker 前端构建通过。
- `3002/8082` 修复版预览已部署。
- `NewContextAssembler` 在目标 zoom 下可被浏览器 query 到。
- 数据级 2.5x 可见性约束全局通过。

### 6.2 失败项

- `npm run build` 在 worktree 本地失败，因为没有安装 `node_modules/next`；该失败不代表业务代码构建失败，Docker build 已通过。

### 6.3 无法验证项

- 无。

## 7. 验证证据

- 截图: `/tmp/code-scalpel-symbol-clearance-target-z12.png`
- GeoJSON: `/tmp/code-scalpel-preview-map-fixed.geojson`
- 浏览器脚本输出: z=8.2 可 query 到 `NewContextAssembler`，console error 0。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 无。
