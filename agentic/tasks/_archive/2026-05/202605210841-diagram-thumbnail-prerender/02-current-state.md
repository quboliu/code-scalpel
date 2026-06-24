# 现状分析

## 文档信息

- Task ID: 202605210841-diagram-thumbnail-prerender
- 日期: 2026-05-21

## 一、预览图渲染现状

### 前端链路

`web/app/src/app/(dashboard)/draw/components/library/DiagramCard.tsx:131-181`
定义三级缩略图优先级：

1. `diagram.thumbnail`（URL）→ `<img className="object-cover">`
2. 客户端按需渲染：`canRender = !thumbnail && engine ∈ {mermaid,graphviz,d2,
   plantuml} && source 非空` → 经 `IntersectionObserver` 懒触发后挂
   `GraphRenderer`（static 模式、scale-0.55）
3. 引擎彩色 tint + icon 占位

`GraphRenderer`（`web/app/src/components/graph-renderer/index.tsx`）：

- `useEffect` 内 `setTimeout(render, 300)` —— 固定 300ms 防抖
- mermaid：动态 `import('mermaid')` + 主线程 `mermaid.render()`
- graphviz：动态 `import('@viz-js/viz')` WASM + 主线程渲染
- d2：`fetch POST {apiBase}/render/d2`
- plantuml：`fetch POST {apiBase}/render/plantuml`
- 渲染结果仅存组件 `svg` state，无任何持久化缓存

### 列表数据

`/diagram-sets` 页一次性 `GET /diagrams?page_size=200` 拉全量（现 143 行），
grid 全量挂载，无虚拟滚动。

## 二、后端与基础设施现状

### 数据模型

`internal/models/diagram_set.go`：

```go
Thumbnail string `gorm:"size:512" json:"thumbnail,omitempty"`
```

`varchar(512)`，设计就是存 URL。DTO `pkg/api/diagramset/dto.go` 已透出
`thumbnail` 字段；`service.go` 已支持 thumbnail-only 的 PATCH（跳过 reindex
队列）。**数据库查询确认：143 行 thumbnail 全空。**

### 索引流水线（关键复用点）

- `pkg/diagramsets/queue.go` —— `diagram_index_jobs` 队列
- `pkg/diagramsets/runner.go` —— 后台 Runner，8s 轮询、批量 4、自带 stale
  恢复；**运行在 server 进程**（`pkg/api/router.go:544` 构造，
  `StartBackgroundTasks` 启动）
- `pkg/diagramsets/indexer.go` —— `Indexer.Index(ctx, diagramID)`：加载
  diagram → 写 auto tags → （有 embedder 时）写 content/style 向量。
  **幂等**，Create / Update / Reindex / seed 均会触发。

`Indexer.Index()` 是缩略图渲染的天然挂载点：它已经按 diagram 粒度跑、已经
加载了 `engine`+`source`、已经幂等。

### 渲染容器

`deployments/docker-compose.yml`：

- `plantuml-server`（`plantuml/plantuml-server:jetty`，`:8080`）
- `d2-renderer`（自建 `./docker/d2-renderer`，`:3002`，`POST /render`）
- server 通过 `pkg/api/router.go` 的 `proxyD2` / `proxyPlantUML` 转发
- **无 mermaid / graphviz 的服务端渲染容器**

### 对象存储

- `minio` 服务 + `minio-init`（创建 alias、配 CORS）已在 compose 中
- `pkg/storage/s3/client.go` 封装好 S3 客户端：`Upload` / `Download` /
  `GetPresignedDownloadURL` / `EnsureBucket` / `ObjectExists` 等
- `pkg/generation/exports.go` 等已有「渲染产物落 MinIO」的先例

## 三、根因小结

`thumbnail` 列、`DiagramCard` 的 `<img>` 分支、worker 索引流水线、MinIO
对象存储、d2/plantuml 渲染容器——预渲染缩略图所需的设施**几乎全部就位**，
唯一缺口是：

1. 没有任何代码把渲染产物写进 `thumbnail`；
2. mermaid / graphviz 缺服务端渲染能力。

## 四、受影响的上下游

| 模块 | 关系 |
| --- | --- |
| `pkg/diagramsets/indexer.go` | 新增缩略图渲染步骤的挂载点 |
| `pkg/api/diagramset/service.go` | Create/Update 已 enqueue 索引，自动带上缩略图 |
| `internal/bootstrap/seed_diagrams.go` | builtin seed 已 enqueue 索引，自动带上 |
| `pkg/storage/s3/client.go` | 缩略图对象上传 / URL |
| `DiagramCard.tsx` | `<img>` 分支点亮，补懒加载属性 |
| `deployments/docker-compose.yml` | 视渲染后端选型可能新增容器 |
