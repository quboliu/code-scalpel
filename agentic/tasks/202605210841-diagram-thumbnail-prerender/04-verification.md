# 部署与验证

## 文档信息

- Task ID: 202605210841-diagram-thumbnail-prerender
- 日期: 2026-05-21
- 任务分级: P 级

## 一、构建 / 编译检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端编译 | `go build ./...` | ✅ 通过 |
| 后端静态检查 | `go vet ./pkg/diagramsets/... ./pkg/api/diagramset/...` | ✅ 通过 |
| 后端单元测试 | `go test ./pkg/diagramsets/ -run 'Thumbnail\|Render\|Sanitize'` | ✅ 9/9 通过 |
| 依赖整理 | `go mod tidy` | ✅ 新增 goccy/go-graphviz 及传递依赖 |
| 前端类型检查 | `tsc --noEmit` | ✅ 本次改动文件无错（仅 `src/__tests__/` 存量无关报错） |
| mermaid 渲染镜像 | `docker compose build mermaid-renderer` | ✅ Built |
| server 镜像 | `docker compose build server` | ✅ Built |
| frontend 镜像 | `docker compose build frontend`（内含 `next build`） | ✅ Built |

## 二、部署步骤

```bash
docker compose -f deployments/docker-compose.yml build server frontend mermaid-renderer
docker compose -f deployments/docker-compose.yml up -d server frontend mermaid-renderer
```

- `up` 自动创建 `render-internal`（internal）网络与 `mermaid-renderer` 容器，
  并因 networks 变更重建 `server`。
- 部署后 server `/ready` 返回 200。

## 三、数据库迁移验证

`diagram_sets` 经 AutoMigrate 新增 `thumbnail_status` 列：

```text
thumbnail_status | character varying | 'pending'::character varying
```

存量 143 行因列默认值即 `pending`，被 reconciler 自动接管回填（无需回填 CLI）。

## 四、渲染流水线验证（reconciler + 各引擎后端）

ThumbnailRunner 启动后自动回填存量。最终状态分布（`thumbnail_status`）：

```text
engine    ready  failed
d2          71      7
graphviz    37      2
mermaid     20      1
plantuml     3      0
drawio       0      1   (无服务端渲染路径，预期)
excalidraw   0      1   (无服务端渲染路径，预期)
合计       131     12   (pending 0)
```

- **131 / 141 可渲染图（93%）已预渲染为缩略图。**
- graphviz 走 `goccy/go-graphviz` 进程内 WASM 渲染、d2/plantuml 复用现有
  容器、mermaid 走新增容器——四引擎后端均产出缩略图。
- 12 个 failed = 10 个真实渲染失败（源码或渲染器限制）+ 2 个无渲染路径
  （drawio/excalidraw）。failed 行前端降级到客户端渲染 / 占位，不报错。
- 其中 7 个 d2 failed：客户端 d2 预览同样调用 `d2-renderer` 容器，这些源码
  在改动前的客户端路径也无法渲染——非本次回归。

### mermaid 渲染容器独立验证

```text
GET  /health           -> 200 "ok"
POST /render  (graph TD; A[Start]-->B[End];)  -> 200 image/svg+xml，合法 SVG
```

## 五、缩略图代理端点验证（症状级）

`GET /api/v1/diagrams/:id/thumbnail`：

```text
HTTP/1.1 200 OK
Content-Type: image/svg+xml
Cache-Control: public, max-age=604800
Etag: "af32b5b9d39256d328ed0758a067fd1e"
X-Content-Type-Options: nosniff
Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'
body: 合法 SVG（50680 bytes）

带 If-None-Match 复请求 -> 304 Not Modified
```

缓存头、ETag、CSP、条件请求 304 均符合设计。

## 六、列表 API DTO 验证

`GET /api/v1/diagrams?page_size=200`（带 admin token）：

- 143 条，其中 **131 条 `thumbnail` 字段为可访问 URL**，格式
  `/diagrams/<id>/thumbnail?v=<updated_at>`，与 ready 数量一致。
- failed / 无缩略图行的 `thumbnail` 为空 → 前端降级，符合设计。

## 七、失败模式验证（有界重试）

构造场景：d2 图 `28179402…` 源码畸形，`d2-renderer` 持续返回
HTTP 500（`failed to read output`，d2-renderer 把编译错误也包装成 5xx）。

- 修复前：5xx 判定为 transient → 永久每 10s 重试一次（日志已观测到无限循环）。
- 修复后：transient 失败计数，达上限（5 次）后给出
  `thumbnail giving up after transient retries` 并落 `failed`。实测
  attempt 1→5 后该行转 `failed`，`pending` 归零，无限循环根治。

## 八、核心场景冒烟

| 场景 | 验证 | 结果 |
| --- | --- | --- |
| server 健康 | `/ready` | ✅ 200 |
| mermaid-renderer 健康 | 容器内 `/health` | ✅ ok |
| 缩略图代理 | `/api/v1/diagrams/:id/thumbnail` | ✅ 200 + SVG |

## 九、待用户浏览器目测

以下为客户端渲染行为，headless 环境无法验证，需用户在浏览器确认：

1. 打开 `/diagram-sets`：可渲染引擎的卡片直接走 `<img>` 显示预渲染缩略图，
   Network 面板出现 `/diagrams/:id/thumbnail` 请求，**不再触发客户端
   mermaid/viz 渲染**。
2. 刷新页面：缩略图请求返回 `304` / `from disk cache`，无「空白→渲染」过程。
3. 滚动列表：新进视口的卡片即时出图（`<img loading="lazy">`）。
4. 渲染失败的 10 张图（及 drawio/excalidraw）：卡片降级到客户端渲染或
   彩色占位，不白屏、不报错。

## 十、验证结论

- 构建、单测、迁移、渲染流水线、代理端点、列表 DTO、失败模式：**全部通过**。
- 服务端预渲染链路端到端打通，131/141 可渲染图已产出缩略图。
- 客户端「卡片走 `<img>`、刷新秒出」的症状级验证需用户浏览器确认（见第九节）。
