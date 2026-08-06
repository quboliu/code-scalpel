# 方案设计

## 文档信息

- Task ID: 202605210841-diagram-thumbnail-prerender
- 日期: 2026-05-21
- 状态: 待评审（送 agy / gemini / opencode 三方评审后定稿）

## 一、候选方案对比

### 方案 A — 服务端预渲染缩略图（业界标准）

每张图在后台渲染一次 → 产出 SVG → 落 MinIO → URL 进 `thumbnail` 字段 →
列表卡片走 `<img loading="lazy">`，浏览器 HTTP 缓存接管。

- 优点：符合业界标准（缩略图是烤好的产物，不是每次现算）；二次打开秒出、
  零 JS 渲染；多用户共享同一份产物。
- 代价：mermaid / graphviz 需服务端渲染能力（见 §三）。

### 方案 B — 客户端首渲染回写（write-back cache）

首个浏览器照旧客户端渲染，成功后把 SVG PATCH 回 `thumbnail`。

- 优点：零新基础设施，复用现有客户端渲染器。
- 缺点：首个用户仍要等；依赖有人先访问才有缓存；回写内容来自浏览器，需做
  大小 / 内容安全校验；不是「构建期产物」，非最标准做法。

### 方案 C — 纯前端缓存（IndexedDB + 去防抖）

渲染结果按 `engine+source` hash 存 IndexedDB；静态预览去掉 300ms 防抖。

- 优点：最轻、纯前端、当天可上。
- 缺点：治标——「每次打开」靠浏览器本地缓存，清缓存 / 换设备即复发；首次
  仍要现算；多用户不共享。

### 结论

用户已确认「使用最标准的方案」。**选方案 A。** 方案 C 的「去 300ms 防抖 +
`rootMargin` 预热」作为附带的客户端 fallback 优化一并纳入（成本极低），但
不作为主方案。

## 二、最终方案（方案 A）总体设计

### 渲染时机

挂在已有的 `pkg/diagramsets/Indexer.Index()`：该函数已按 diagram 粒度跑、
已加载 `engine`+`source`、已幂等、Create/Update/Reindex/seed 均触发。在写
auto tags 之后追加一步「渲染并持久化缩略图」，**best-effort**——渲染失败
只记日志、不返回 error，不影响 tags / embeddings 与图集主流程。

Runner 运行在 server 进程，可直达 d2-renderer / plantuml-server / MinIO，
**无需改动 worker**。

### 存储与 URL

- 渲染产物为 SVG（各引擎与 Kroki 均原生输出 SVG；SVG 经 `<img>` 加载时
  浏览器禁用脚本，安全）。
- 上传 MinIO，对象 key：`diagram-thumbnails/<diagram_id>.svg`。
- `diagram_sets.thumbnail` 列**存对象 key**（不存绝对 URL，保持环境无关）。
- 新增 server 路由 `GET /diagrams/:id/thumbnail`：从 MinIO 流式回源，
  响应头 `Content-Type: image/svg+xml` + `Cache-Control: public,
  max-age=604800` + `ETag`。
- DTO `DiagramSetResponse.thumbnail` 在响应时由 service 组装为浏览器可访问
  的相对 URL：`/diagrams/<id>/thumbnail?v=<updated_at unix>`。`?v=` 随
  `updated_at` 变化，图集更新后自然 cache-bust。
- 选此「server 代理路由」而非「MinIO 公开桶 / presigned URL」：presigned URL
  会过期、不适合长期缓存的 `<img src>`；公开桶需暴露 MinIO 外网端点。代理
  路由给出稳定 URL、命中浏览器缓存、不暴露 MinIO。

### 存量回填

143 行存量需一次性回填：在 bootstrap 阶段把 `thumbnail` 为空的行批量
enqueue 进索引队列（复用 `diagramsets.Queue`），由 Runner 后台逐步渲染。
幂等，重复执行安全。

## 三、关键待评审点：mermaid / graphviz 的服务端渲染后端

d2 / plantuml 已有服务端渲染容器；mermaid / graphviz 当前仅客户端渲染。
预渲染必须补这两个引擎的服务端渲染能力，有两条子路线：

### 子方案 A1 — 引入 Kroki 统一渲染服务

用 `yuzutech/kroki`（+ `kroki-mermaid` 等 companion 容器）统一渲染全部
4 个引擎。Kroki 是社区最标准的自托管多引擎图渲染服务。

- 优点：一个逻辑服务覆盖全引擎，最标准、最干净。
- 代价：新增 2~3 个容器；与现有 d2-renderer / plantuml-server 功能重叠
  （可后续下线，但本任务范围内是净增）。

### 子方案 A2 — 渐进式，复用现有设施

- graphviz：server 镜像 `apt install graphviz`，调 `dot -Tsvg`（零新容器、
  二进制极轻）。
- plantuml / d2：复用现有 `plantuml-server` / `d2-renderer` 容器。
- mermaid：新增**一个** mermaid 渲染容器（`mermaid-cli` 或 `kroki-mermaid`，
  二者都需 headless chromium）。

- 优点：新增面最小（仅 1 个新容器 + 1 个 apt 包）；现有渲染链路不动，
  blast radius 最小。
- 代价：渲染后端分散在 4 处，不如 Kroki 统一。

### 倾向

倾向 **A2**：它同样是「服务端预渲染」这一标准方案的实现，只是渲染后端
复用现存容器、新增面最小；Kroki 的统一性收益在「未来要接入更多图种」时
才显著，当前 4 引擎已被现有容器覆盖 3 个。**此点连同其余设计细节一并送
三方评审，按评审意见定稿。**

## 四、变更点清单（以 A2 为基线，A1 则渲染后端部分相应替换）

| # | 文件 / 位置 | 变更 |
| --- | --- | --- |
| 1 | `pkg/diagramsets/thumbnail.go`（新增） | `ThumbnailRenderer`：按 engine 路由到 dot / d2-renderer / plantuml-server / mermaid 容器，返回 SVG 字节 |
| 2 | `pkg/diagramsets/indexer.go` | `Indexer` 注入可选 `thumbnailer` + `s3` 客户端；`Index()` 末尾追加 best-effort 缩略图渲染 + 上传 + 回写 `thumbnail` |
| 3 | `pkg/api/router.go` | 构造 `Indexer` 时注入 thumbnailer / s3；新增路由 `GET /diagrams/:id/thumbnail` |
| 4 | `pkg/api/diagramset/handler.go` | 新增 `Thumbnail` handler：流式回源 MinIO 对象 |
| 5 | `pkg/api/diagramset/dto.go` + `service.go` | `DiagramSetResponse.thumbnail` 组装为 `/diagrams/<id>/thumbnail?v=<ts>` |
| 6 | `internal/bootstrap/`（新增或并入现有） | 启动时回填：`thumbnail` 空的行批量 enqueue |
| 7 | `deployments/docker-compose.yml` | A2：新增 mermaid 渲染容器；server 镜像装 graphviz。A1：新增 kroki 容器组 |
| 8 | `web/app/.../library/DiagramCard.tsx` | `<img>` 补 `loading="lazy" decoding="async"` |
| 9 | `web/app/src/components/graph-renderer/index.tsx` | static 模式跳过 300ms 防抖（fallback 路径优化） |
| 10 | `DiagramCard.tsx` IntersectionObserver | 加 `rootMargin: '400px'` 预热（fallback 路径优化） |

## 五、接口 / 数据结构 / 配置变更

- 数据库：**无表结构变更**（复用 `thumbnail varchar(512)`，存对象 key）。
- 新增接口：`GET /diagrams/:id/thumbnail`（返回 `image/svg+xml`，带缓存头）。
- `GET /diagrams` / `GET /diagrams/:id` 响应的 `thumbnail` 字段：由「恒为空」
  变为「有缩略图时是可访问 URL」——属契约增强，旧前端忽略该字段也不受影响。
- 配置：A2 新增 mermaid 渲染容器的 compose 服务定义；A1 新增 kroki 容器组。
  Docker 镜像 server 端 A2 需装 `graphviz`。

## 六、兼容性影响

- 前端三级 fallback 保留：缩略图未就绪的新图仍走客户端渲染 / 占位，无回归。
- `thumbnail` 字段语义增强，旧客户端不受影响。
- 渲染容器为新增服务，不改动 `/draw`、`/diagram-sets/[id]` 的实时预览链路。

## 七、回滚方案

- 纯增量改动。回滚 = `git revert` 本次提交 + 移除新增 compose 服务。
- 数据层面：`thumbnail` 字段回填的是 URL/key，回滚后前端不读即可，无需清库；
  如需彻底清理可一条 `UPDATE diagram_sets SET thumbnail=''` 复位。
- 无数据库结构变更，无破坏性操作。

## 八、验证方案

1. 构建：后端 `go build ./...` / `go vet`；前端 `tsc` / Docker `next build`。
2. 单元：`ThumbnailRenderer` 按引擎路由的单测（mock 各渲染后端）。
3. 集成：起 compose，新建一张各引擎的测试图集，确认后台流水线产出缩略图、
   `GET /diagrams/:id/thumbnail` 返回 SVG 且带缓存头。
4. 存量回填：确认 143 行在 Runner 跑完后 `thumbnail` 非空。
5. **症状级验证**：浏览器打开 `/diagram-sets`——
   - 卡片直接走 `<img>` 出图，Network 面板看到 `/diagrams/:id/thumbnail`
     请求、不再有客户端 mermaid/viz 渲染；
   - 刷新页面，缩略图状态码 `304` / `from disk cache`，无「空白→渲染」；
   - 滚动列表，新进视口的卡片即时出图。
6. 降级：构造一张渲染会失败的图，确认卡片降级到客户端渲染 / 占位，不白屏。

## 九、待评审清单（交给 agy / gemini / opencode）

1. 渲染后端选 A1（Kroki 统一）还是 A2（渐进复用）？
2. 缩略图渲染挂进 `Indexer.Index()` 是否合适，是否该独立 job 类型？
3. URL 策略：server 代理路由 vs MinIO 公开桶 vs presigned，是否还有更优解？
4. 产物格式 SVG 是否合适，是否该栅格化为 WebP（体积 / 渲染一致性权衡）？
5. 存量 143 行的回填方式是否稳妥。
6. 有无遗漏的失败模式 / 安全面 / 回滚风险。

---

## 十、评审结论与设计修订（V2，2026-05-21）

设计稿送 `gemini` 与 `opencode` 两家评审（`agy` 因需 Google 登录、非交互
超时，放弃）。两家一致认可主方案「服务端预渲染」，并提出多处修订意见。

### 10.1 两家一致意见（直接采纳）

| # | 意见 | 处理 |
| --- | --- | --- |
| 1 | 缩略图渲染**不应内联进 `Indexer.Index()`**——mermaid 走 headless chromium 可能秒级甚至挂起，会阻塞同 batch 的 tags/embeddings 任务 | 采纳：渲染与索引解耦，独立超时、失败互不影响 |
| 2 | 所有渲染后端 HTTP 调用**必须设 context 超时**（graphviz/d2/plantuml ≈5s，mermaid ≈15s），超时仅记日志不抛错 | 采纳 |
| 3 | **mermaid 渲染容器存在 SSRF 风险**（headless 浏览器可被 source 诱导访问内网）——必须网络隔离（`network_mode: none` 或仅可达 server） | 采纳，列为强制项 |
| 4 | URL 策略（server 代理 + `Cache-Control` + `ETag`）正确，无更优解；代理 handler 补 `Content-Security-Policy: default-src 'none'` 响应头 | 采纳 |
| 5 | 产物用 SVG 合适，不必栅格化 WebP；代理回源前对 SVG 做最小清洗（strip `<script>`、外部 `href`）作纵深防御 | 采纳 |
| 6 | 回滚后 MinIO 缩略图成为孤儿对象——回滚步骤补 `mc rm --recursive` 清理说明 | 采纳 |
| 7 | diagram 删除时应级联删除 MinIO 缩略图对象（否则长期积累孤儿） | 采纳，并入 `service.Delete` |
| 8 | 存量回填若与用户 create/update 共享队列会堵塞用户任务——需分批 / 降优先级 | 采纳：回填走一次性 CLI 命令，分批入队 |
| 9 | SVG 大小炸弹——畸形 source 可产出数 MB SVG，Upload / 代理回源需设大小上限 | 采纳：渲染产物设大小上限（如 2MB），超限按失败处理 |

### 10.2 评审分歧点（需用户裁决）

**渲染后端 A1 vs A2，两家结论相反：**

- `gemini` → **A1（Kroki）**：架构统一、收拢超时/重试/监控；认为在 server
  镜像 `apt install graphviz` 是反模式；未来接入更多图种零成本。
- `opencode` → **A2（渐进）**：graphviz 用 `dot` 二进制是明显最优（零容器、
  零网络）；Kroki 的统一收益要到第 5+ 引擎才显现，当前 4 引擎已覆盖 3 个，
  引入 Kroki 的 Java 堆开销与 2~3 容器与本任务收益不成比例。

裁决：见 04 / 05 文档记录的用户决定。设计倾向 **A2 改良版**——即所有引擎
均走「独立 HTTP 渲染容器」统一模式（复用现有 d2-renderer / plantuml-server，
新增 mermaid 容器、graphviz 容器），不污染应用镜像、不引入 Kroki Java 单体。

### 10.3 其余修订

- **任务分级上调为 P 级**：`opencode` 指出新增 compose 容器属部署变更，
  按 CLAUDE.md 应归 P 级。叠加下条状态列的库结构变更，确定为 **P 级**，
  需补风险评估 / 灰度 / 监控观察点（见 04 文档）。
- **新增 `diagram_sets.thumbnail_status` 列**（enum：`pending` / `ready` /
  `failed`）：`gemini` 指出仅存 URL 无法区分「未渲染」与「渲染失败」。前端
  仅在 `ready` 时走 `<img>`，`failed` / `pending` 直接走 fallback，彻底消除
  等待 404 造成的视觉抖动。此列为库结构变更，是本任务定级 P 的关键依据。
- **缓存失效精度**：`opencode` 指出 `?v=updated_at` 为秒级、同秒两次更新会
  撞缓存。评估为低危（图集库极少同秒重复编辑），保留 `?v=updated_at` 并以
  强 `ETag`（内容哈希）兜底，不再单设版本列。
- **缩略图端点鉴权**：`<img src>` 无法携带 Bearer header。当前图集库以
  builtin / 共享内容为主、敏感度低，缩略图端点设为**免鉴权只读**；若后续
  引入私有图集，再补 URL 签名 token。此点在 04 文档作为已知限制记录。

### 10.4 最终落地决策（V2.1，去风险化）

定稿前补充勘察，得到两项关键事实，据此把 A2 进一步去风险：

- **引擎分布**（143 行）：d2 78、graphviz 39、mermaid 21、plantuml 3、
  drawio/excalidraw 各 1。d2+plantuml 共 81 张已有现成渲染容器。
- `docker/d2-renderer` 构建源码**未纳入 git**，无法照抄；现有 d2-renderer /
  plantuml-server 容器实测可用（`POST /render` 返回 SVG）。

**最终渲染后端分配：**

| 引擎 | 数量 | 渲染方式 | 新增容器 |
| --- | --- | --- | --- |
| d2 | 78 | 复用现有 `d2-renderer` 容器 | 无 |
| plantuml | 3 | 复用现有 `plantuml-server` 容器 | 无 |
| graphviz | 39 | `goccy/go-graphviz` v0.2.x（纯 Go + WASM，无 cgo、无系统依赖），server 进程内渲染 | 无 |
| mermaid | 21 | 新增 `mermaid-renderer` 容器（基于官方 `minlag/mermaid-cli`，含 headless chromium，已确认有 arm64 镜像） | 1 |

→ 仅新增 **1 个容器**。graphviz 改为 Go module 内渲染，既消解 gemini「污染
应用镜像」的反模式顾虑（是 Go 依赖、非系统包），也满足 opencode「零容器」
倾向。mermaid 容器置于 `internal: true` 专用网络，仅 server 可达、自身不可
出网，治理 SSRF。

**流水线改用 reconciler 模式**（取代「独立 job 表」与「一次性回填 CLI」）：

- `diagram_sets.thumbnail_status` 列（`pending` / `ready` / `failed`，默认
  `pending`、建索引）即是「队列」本身。
- 后台 `ThumbnailRunner` 循环：每隔 N 秒取一小批 `pending` 行，逐张渲染
  （带 context 超时、并发受限），成功写 `thumbnail`+`ready`，失败写 `failed`。
- 图集 create/update 时把 `thumbnail_status` 置 `pending`，循环自动接管。
- 存量 143 行：AutoMigrate 加列时默认值即 `pending`，循环自动逐步回填，
  **无需单独的回填 CLI**。
- 与 `Indexer.Index()` 完全解耦：独立循环、独立超时，渲染失败不影响
  tags/embeddings。reconciler 有批量上限 + 间隔，不会队列风暴。

### 10.5 修订后的实施顺序（五阶段）

1. **库结构**：`diagram_sets` 加 `thumbnail_status` 列（AutoMigrate）。
2. **渲染核心**：`pkg/diagramsets/thumbnail.go` —— `ThumbnailRenderer` 按
   engine 路由（graphviz 走 go-graphviz；d2/plantuml/mermaid 走 HTTP，
   带 context 超时、产物 ≤2MB 上限、SVG 清洗）。
3. **流水线**：`ThumbnailRunner` reconciler 循环；create/update 置 `pending`；
   `service.Delete` 级联删 MinIO 对象。
4. **存储与 API**：渲染产物 Upload MinIO（key `diagram-thumbnails/<id>.svg`）；
   `GET /diagrams/:id/thumbnail` 代理路由（`Cache-Control`+`ETag`+CSP）；
   DTO 组装 `/diagrams/<id>/thumbnail?v=<updated_at>`（仅 `ready` 时给值）。
5. **基建与前端**：compose 新增 `mermaid-renderer` 容器（internal 网络）；
   `DiagramCard` 点亮 `<img loading=lazy decoding=async>`（仅 `ready` 走）；
   `GraphRenderer` static 模式去 300ms 防抖；observer 加 `rootMargin`。
