# 交付总结与闭环

## 文档信息

- Task ID: 202605210841-diagram-thumbnail-prerender
- 日期: 2026-05-21
- 任务分级: P 级（新增部署容器 + `diagram_sets` 库结构变更）
- 关联：调研 202605210837 / 评审 review-feedback.md

## 一、变更说明

### 改了什么

把 `/diagram-sets` 卡片预览图从「浏览器每次实时渲染、零缓存」改为
**服务端预渲染缩略图 + 浏览器 HTTP 缓存**：每张图后台渲染一次 SVG → 落
MinIO → 列表卡片走 `<img loading="lazy">`，由 server 代理路由提供长缓存。

### 为什么这么改

调研 202605210837 用一手证据确认：143 行图集 `thumbnail` 填充率为 0，
`DiagramCard` 的 `<img>` 快路径是死代码，所有卡片每次打开 / 滑动都从零
客户端渲染且无任何缓存。业界标准解即「缩略图预渲染成静态产物」。

### 渲染后端（评审定稿 A2 改良版）

| 引擎 | 渲染方式 | 新增容器 |
| --- | --- | --- |
| graphviz | `goccy/go-graphviz`（纯 Go + WASM）server 进程内渲染 | 无 |
| d2 / plantuml | 复用现有 `d2-renderer` / `plantuml-server` 容器 | 无 |
| mermaid | 新增 `mermaid-renderer` 容器（基于官方 `minlag/mermaid-cli`） | 1 |

### 流水线（reconciler 模式）

`diagram_sets.thumbnail_status`（`pending`/`ready`/`failed`）即工作队列；
后台 `ThumbnailRunner` 扫描 `pending` 行渲染、上传、置 `ready`。与
`Indexer.Index()`（tags/embeddings）完全解耦——渲染慢 / 失败不影响索引。
存量 143 行靠列默认值 `pending` 被自动回填，无需回填脚本。

### 改动了哪些文件

| 文件 | 变更 |
| --- | --- |
| `internal/models/diagram_set.go` | 新增 `ThumbnailStatus` 列 + 枚举类型 |
| `pkg/diagramsets/thumbnail.go`（新） | `ThumbnailRenderer`：按引擎路由、超时、产物大小上限、SVG 清洗 |
| `pkg/diagramsets/thumbnail_runner.go`（新） | `ThumbnailRunner` reconciler 循环 + 有界重试 |
| `pkg/diagramsets/thumbnail_test.go`（新） | 渲染器单测 9 例 |
| `pkg/api/diagramset/service.go` | create/update 置 `pending`；Delete 级联删 MinIO 对象；`ThumbnailRef` |
| `pkg/api/diagramset/dto.go` | `thumbnail` 字段组装为代理 URL；新增 `thumbnail_status` |
| `pkg/api/diagramset/handler.go` | `GET /diagrams/:id/thumbnail` 代理 handler（免鉴权） |
| `pkg/api/router.go` | 装配 ThumbnailRenderer/Runner，启动后台循环 |
| `deployments/docker-compose.yml` | 新增 `mermaid-renderer` 服务 + `render-internal` internal 网络 |
| `deployments/docker/mermaid-renderer/`（新） | Dockerfile + 零依赖 Node HTTP 包装 + puppeteer 配置 |
| `web/app/.../library/DiagramCard.tsx` | `<img>` 点亮：`loading=lazy`/`decoding=async` + API base 拼接；observer 加 `rootMargin` |
| `web/app/src/components/graph-renderer/index.tsx` | static 模式去 300ms 防抖 |
| `go.mod` / `go.sum` | 新增 `goccy/go-graphviz` 依赖 |

### 配置 / 接口 / 数据变更

- **库结构**：`diagram_sets` 新增 `thumbnail_status varchar(16)`（默认
  `pending`、带索引），仅新增一列、无破坏性 DDL，AutoMigrate 自动完成。
- **新增接口**：`GET /api/v1/diagrams/:id/thumbnail`（免鉴权，返回
  `image/svg+xml` + 长缓存头 + ETag + CSP）。
- **接口契约增强**：`GET /diagrams` / `/diagrams/:id` 响应 `thumbnail` 字段
  由「恒空」变为「ready 时是可访问 URL」；新增 `thumbnail_status` 字段。
  旧前端忽略二者也不受影响。
- **部署**：新增 `mermaid-renderer` 容器与 `render-internal` 内网。

## 二、高风险改动附加内容（P 级）

### 风险评估

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| mermaid headless chromium SSRF | 中 | `mermaid-renderer` 仅接入 `internal: true` 网络，不可出网 |
| mermaid 渲染挂起 / OOM | 中 | 每引擎 context 超时（mermaid 20s）+ 容器内 mmdc 18s 超时；reconciler 单线程批量限流 |
| 渲染产物体积炸弹 | 低 | 渲染产物 2MB 上限、源码 256KB 上限，超限按失败处理 |
| 永久失败行无限重试 | 低 | 有界重试（5 次）后落 `failed`（已实测验证） |
| MinIO 孤儿对象 | 低 | `service.Delete` 级联删对象；回滚清理见下 |
| AutoMigrate 加列影响存量 | 低 | 仅新增一列、默认值非破坏；143 行均正常获默认值 |

### 回滚方案

1. `git revert` 本次提交。
2. `docker compose down mermaid-renderer` 并移除 compose 中的服务与
   `render-internal` 网络定义；重建并部署 server / frontend。
3. `thumbnail_status` 列与回填的 `thumbnail` 值可保留（旧代码不读、无害）；
   如需彻底清理：`UPDATE diagram_sets SET thumbnail='', thumbnail_status='pending';`
   并 `mc rm --recursive local/<bucket>/diagram-thumbnails/` 清理对象。
4. 纯增量、无破坏性 DDL，回滚安全。

### 灰度 / 分批发布建议

- 渲染流水线本身即「分批」：reconciler 每批 4 张、间隔 10s，存量回填渐进
  进行，不会瞬时打满渲染后端。
- 前端三级 fallback 始终保留：缩略图未就绪时卡片仍走客户端渲染，因此
  「先部署后端、缩略图慢慢补齐」过程对用户无感，天然支持渐进上线。

### 监控观察点

- server 日志 `subsystem=diagramsets.thumbnail`：`thumbnail rendered` /
  `transient failure` / `giving up` / `render failed`。
- `select thumbnail_status,count(*) from diagram_sets group by 1;`
  ——`failed` 异常增长说明某渲染后端故障。
- `mermaid-renderer` 容器存活与内存占用（headless chromium）。

## 三、闭环验收

### 需求是否完成

已完成。服务端预渲染链路端到端打通，131/141 可渲染图（93%）已产出缩略图，
列表卡片走 `<img>` + 浏览器缓存的标准方案落地。

### 验收项逐条核对

| # | 验收标准 | 状态 | 证据 |
| --- | --- | --- | --- |
| 1 | 可渲染引擎卡片走 `<img>` 不再客户端渲染 | ✅ 后端就绪 | DTO 131 行返回缩略图 URL；前端 `<img>` 分支点亮（浏览器目测见 04 §9） |
| 2 | 二次打开走缓存、无空白→渲染 | ✅ 机制就绪 | 代理 `Cache-Control`+`ETag`，条件请求 304 实测；浏览器目测见 04 §9 |
| 3 | 新建/更新图集缩略图自动出现 | ✅ | create/update 置 `pending`，reconciler 接管 |
| 4 | 渲染失败降级、不报错不白屏 | ✅ | 12 failed 行 `thumbnail` 空 → 前端三级 fallback |
| 5 | `go build`/`vet`/`test`、前端 `tsc`/`next build` | ✅ | 见 04 文档第一节 |
| 6 | 症状级：浏览器确认卡片直接出图、刷新秒出 | ⏳ 待用户目测 | headless 无法验证客户端渲染，见 04 §9 |

### 验证证据

见 `04-verification.md`：构建 / 单测 9 例 / 迁移 / 渲染流水线
（131 ready）/ 代理端点（200+SVG+304）/ 列表 DTO / 有界重试失败模式，
均通过。

### 遗留问题 / 已知限制

- **mermaid 渲染失败 1 张、graphviz 2 张、d2 7 张**（共 10 张真实失败）：
  源码或渲染器限制所致，降级客户端渲染。其中 7 张 d2 在客户端路径同样
  调用 `d2-renderer`、改动前即无法渲染，非本次回归。
- **缩略图端点免鉴权**：`<img>` 无法携带 Bearer header；当前图集库以
  builtin/共享内容为主、敏感度低，故设免鉴权只读。若后续引入私有图集，
  需补 URL 签名 token。
- **缩略图短暂过期窗口**：图集源码更新后到 reconciler 重渲完成之间，
  `thumbnail_status` 为 `pending`、DTO 返回空 → 卡片暂走客户端渲染，
  无错误。
- d2-renderer / plantuml-server 的 SSRF 隔离未纳入本任务（属既有服务，
  范围外）；本次仅隔离新增的 mermaid-renderer。

### 上线建议 / 是否可发布

- 后端、流水线、代理端点、失败模式均通过验证，**后端可发布**。
- 「卡片走 `<img>`、刷新秒出」的客户端症状级验证需用户浏览器确认
  （04 §9）。建议用户打开 `/diagram-sets` 目测后再视为完全闭环。

### 后续待办

- 用户浏览器目测确认（04 §9 四项）。
- 可选：排查 10 张真实渲染失败图，逐图修源码或评估渲染器替代。
- 可选：d2-renderer / plantuml-server 的网络隔离（独立任务）。
