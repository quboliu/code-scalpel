# 04 部署与验证 — Draw V3 UI 视觉对齐

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 验证执行日期: 2026-05-18
- 部署环境: `drawv3-smoke` 本地隔离 Docker Compose

## 部署步骤

### 镜像构建

```bash
# 从仓库根
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build
```

构建产物：
- `code-scalpel-server:drawv3` （Go server）
- `code-scalpel:drawv3` （Next.js bundle）

### 启动

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d
```

启动顺序（depends_on）：postgres → server → frontend；plantuml 并行启。

### 端口与访问

| 服务 | 容器 | Host 端口 | URL |
|---|---|---|---|
| frontend | drawv3-frontend | 3200 | `http://localhost:3200/draw` |
| server   | drawv3-server   | 8280 | `http://localhost:8280/health` |
| postgres | drawv3-postgres | 5533 | `postgres://postgres:postgres@localhost:5533/codescalpel` |
| plantuml | drawv3-plantuml | （仅容器网络） | `http://plantuml:8080`（server 容器内） |

**前端 NEXT_PUBLIC_API_URL=http://localhost:8280 烧死在 bundle**，浏览器必须从 `localhost` 访问。

### Demo 凭证

```
email:    admin@codescalpel.local
password: Admin123456!
```

由 `DEMO_USER_ENABLED=true` 自动注入；首次启动 postgres 数据卷为空时创建。

### 关键环境变量

| 变量 | 值 | 备注 |
|---|---|---|
| `EMBEDDING_DIMENSIONS` | `1024` | 钉死，DB 已写入 1024 维 SiliconFlow bge-m3（commit f2b611f） |
| `DB_PASSWORD` | `postgres` | smoke 默认 |
| `NEO4J_PASSWORD` | `（空）` | drawv3-smoke 不起 neo4j；/ready 会因此 503，但 draw 不依赖 |
| LLM/Embedding 凭证 | （空） | smoke 模式留空，需手动配 env 或外部传入；CORS 路径 + draw 静态部分不受影响 |

## 验证执行记录

### 1. 镜像与容器状态

```
$ docker ps --format 'table {{.Names}}\t{{.Status}}'
NAMES               STATUS
drawv3-frontend     Up 22 minutes
drawv3-server       Up 2 hours
drawv3-plantuml     Up 3 hours
drawv3-postgres     Up 7 hours (healthy)

$ docker images --filter 'reference=code-scalpel-*:drawv3'
REPOSITORY:TAG                 CREATED          SIZE
code-scalpel:drawv3   22 minutes ago   300MB
code-scalpel-server:drawv3     5 hours ago      49.8MB
```

**判定**：4 个服务全 Up；frontend 镜像 22 分钟前 build（含 U7 模板库 modal commit 53850a5），server 镜像 5 小时前 build（含 CORS 修 e6d83d7、embed 维度钉死 f2b611f）。本次 U8 收口的 U1b/U2b 文档变更不影响镜像 → **跳过 rebuild**。

### 2. 健康检查

```
$ curl -sf -o /dev/null -w '%{http_code}\n' http://localhost:8280/health
200
$ curl -s http://localhost:8280/ready
{"error":"neo4j connection error","status":"not ready"}
```

**判定**：
- `/health` 200 → server 进程健康
- `/ready` 503 → 仅因 neo4j 连接缺失（drawv3-smoke 没起 neo4j）；**draw 模块不依赖 neo4j**，readiness 不影响 draw 功能

### 3. Demo 登录 + Bearer token

```
$ curl -s -X POST http://localhost:8280/api/v1/auth/login \
    -H 'Content-Type: application/json' \
    -d '{"email":"admin@codescalpel.local","password":"Admin123456!"}'
→ TOKEN_LEN=327
```

**判定**：登录端点工作正常；JWT 长度 327 字符（合理范围）。

### 4. `/api/v1/diagrams` 接口冒烟（CORS 修复重点验证）

```
$ curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8280/api/v1/diagrams?page=1&page_size=3"
→ 返回 items 数组，第一条：
  id: 42691151-a410-4330-94a8-0698d8f22434
  name: 空白画布（Draw.io）
  engine: drawio
  source_kind: builtin
  tags: [{user/blank}, {user/basic}, {auto/drawio}, {auto/structured}]
  created_at: 2026-05-18T02:21:01Z
```

**判定**：
- 接口 200 + JSON 解析成功
- builtin templates 已 seed 入库
- CORS 修复有效（之前 `credentials: 'include'` + `AllowCredentials=false` 导致 client 端 Failed to fetch；当前 Bearer-only 路径全通）

### 5. PlantUML 子服务连通性

```
$ docker run --rm --network drawv3-smoke curlimages/curl \
    -sf -o /dev/null -w '%{http_code} %{size_download}b\n' \
    "http://plantuml:8080/svg/SyfFKj2rKt3CoKnELR1Io4ZDoSa70000"
plantuml: 200 3059b
```

**判定**：PlantUML server 容器网络内可达，返回 3 KB SVG → PlantUML 引擎 server-side 渲染通路正常。

### 6. 静态资源

```
$ curl -sf -o /dev/null -w '%{http_code}\n' http://localhost:3200/draw
200
```

**判定**：`/draw` 路由 SSR 200，frontend 静态部分加载正常。

## 7. 浏览器症状级自动化验证（puppeteer-core + headless chromium）

**用 puppeteer-core + 系统 chromium 自动跑 31 项症状级断言 + 截 10 张图**（脚本 `scripts/draw-v3-ui-smoke.mjs`，工具装包记录在 commands.md）。**结果：31 pass · 0 fail · 31 total**。

### 运行命令

```bash
node scripts/draw-v3-ui-smoke.mjs
```

### 通过项汇总

| 类别 | 通过项 |
|---|---|
| 登录 + 页面加载 | 登录后 `localStorage.token` 存在 / `/draw` SSR + 网络空闲后渲染 / 两栏布局有效 |
| 6 引擎切换 + 渲染 | mermaid / plantuml / graphviz / d2 / excalidraw / drawio 全部切换 + 有渲染产物（svg / canvas / iframe） |
| 模板库 modal | mermaid / plantuml / graphviz / excalidraw 4 个有 builtin 模板的引擎 modal 打开 + 卡片插入；d2 / drawio 无 builtin 模板（依赖 `useEngine` 默认 source 渲染，仍 ✓） |
| Excalidraw 588px bug 回归 | ToolIcon SVG 尺寸 16×16，远低于阈值 60px ✓ |
| PlantUML SVG normalize | `preserveAspectRatio != "none"` + viewBox 有值 ✓（commit 3ea5ec9 生效） |
| DrawIo iframe 高度 | 978×704 px，远高于 100px 阈值 ✓（commit 4c10288 生效） |
| Source 浮窗 | 点 TopToolbar 的 Source 按钮 → 右下浮窗浮起（截图 `07-source-floating.png` 显示 `Draw.io Source / Live / xml` 完整 chrome） |
| Dark mode | `<html class="dark">` 真生效 + Draw shell 视觉全切（截图 `09-mermaid-dark.png` 深底） |

### 截图证据（位于 `smoke-shots/`）

| 文件 | 内容 |
|---|---|
| `00-default.png` | /draw 默认两栏布局（左 AIChat 28% / 右 CanvasArea 72%，与 ref-shots/05-editor-real.png 视觉接近） |
| `01-mermaid.png` | Mermaid 流程图渲染（开始→输入数据→校验通过？→执行处理→写入数据库 / 报错） |
| `02-plantuml.png` | PlantUML 泳道图渲染（用户/前端/后端/数据库），**比例正常未被拉伸** |
| `03-graphviz.png` | Graphviz 架构图渲染（客户端→API网关→业务服务→数据库/缓存） |
| `04-d2.png` | D2 架构图渲染（API Gateway → 认证/用户/订单服务 → Redis/PostgreSQL/支付/Kafka） |
| `05-excalidraw.png` | Excalidraw 画布工具栏 **正常尺寸**（ToolIcon 16×16，588px 巨型 bug 未复发） |
| `06-drawio.png` | DrawIo iframe 加载状态（DOM 确认高度 704px） |
| `07-source-floating.png` | Source 浮窗右下浮起（Live chip + Copy/X + Monaco loading） |
| `08-dark-mode.png` | Dark mode 切换后 Draw shell 整体深底 |
| `09-mermaid-dark.png` | Dark mode + Mermaid 在深背景下渲染（验证 dark mode 真实视觉对比度） |
| `results.json` | 31 项结构化结果（per-case ok + detail） |

### 中途发现并修复的 dark mode CSS 漏写

**首轮 smoke 发现真实 bug**：`<html class="dark">` 已加但 Draw shell 视觉无变化。根因：`globals.css` 中 dark vars 只在 `[data-theme="dark-luxury"]`（Graph 模块专属子树）下生效，**根本没定义通用的 `.dark { ... }` 选择器块**。所以 shadcn token 完全没切换，只有 Tailwind `dark:bg-orange-900/30` 等显式 dark variant 的样式有反应。

**修复**：补 `.dark { ... }` 块到 `:root` 之后（约 40 行，反转 light vars + surface 三阶暗色 + 保留鹅黄品牌色），rebuild frontend image 重启容器，重跑 smoke ✅ 通过。这属于本任务 C3「dark mode 必须工作」+ A6 验收的范围内必修项，由用户授权后落地（参见 commit 列表）。

### 自动化覆盖率说明

| 维度 | 自动化覆盖 | 仅人眼 |
|---|---|---|
| 引擎渲染 / 关键 bug 回归 | ✅ 31 项 DOM 断言 |  |
| 模板库 modal / Source 浮窗 / dark mode toggle | ✅ click + 状态校验 |  |
| 接口 CORS / 端到端 token | ✅ §1-6 curl 验证 |  |
| 「视觉感觉接近 ref-shots」主观判断 |  | ⚠ 截图可看，最终需人眼 |
| 动效手感（hover / 过渡） |  | ⚠ 静态截图无法捕捉 |
| 字体渲染细节 |  | ⚠ headless 无系统字体差异 |

主观部分由用户参考截图 + 必要时浏览器实操确认。

## 浏览器症状级人工最终确认（建议）

按 CLAUDE.md「调试纪律」规定，自动化 ✅ + 截图证据已大幅缩小人眼范围。建议你按以下 3 步过一遍剩余主观项：

### 建议的人眼最终扫一眼（自动化覆盖之外的主观项）

自动化已覆盖布局 / 6 引擎渲染 / 模板库 / Source 浮窗 / dark mode / CORS 等所有客观断言，建议你只需快速过：

> 1. 浏览器打 `http://localhost:3200/draw`（demo 凭证已 prefill，直接点登录）
> 2. 总体感觉与 `ref-shots/05-editor-real.png` **是否视觉接近**（色调 / 间距 / 圆角节奏 / 字号层次）
> 3. AIChat 输入消息 → SSE event 时间线 / @ mention 等**交互手感**（自动化不便完整模拟）
> 4. 触发任一引擎 + 改 Source 浮窗 Monaco 代码 → Canvas **实时跟随**（双向绑定的体感）
> 5. dark mode 切到深色后整体**对比度满意度**（CSS 已 land，主观风格仍可后续 polish）

### 已知非阻塞偏差

- `/ready` 503（neo4j 缺失） — drawv3-smoke 设计如此，不影响 draw
- LeftPanel / CenterPanel / library/* 等死代码仍在文件树（DrawShell 不 import） — 不影响运行，05 列入遗留待清理
- AIChat 实时 SSE 流（chat.delta / source.delta 等）未在 smoke 内自动验证（需 LLM 凭证 + 完整对话状态），仍属交互级人眼项

## 验证证据汇总

| 验收项 | 证据级别 | 状态 |
|---|---|---|
| A1 design tokens 落地 | 代码级 | ✅ 02 文档 §「实际使用确认」9 处 grep |
| A2 主页视觉对齐 ref-shots | 症状级 | ✅ 自动化截图 `00-default.png` + 主观感觉建议人眼 |
| A3 TopToolbar 风格 | 症状级 | ✅ 自动化所有截图均含 TopToolbar |
| A4 AIChat 视觉 | 症状级 | ✅ 自动化截图（圆形 send + 空状态 + 3 attach icon 可见）|
| A5 模板库 modal | 症状级 | ✅ 自动化截图（modal 打开 + 卡片 + 分类 tab） |
| A6 Source 浮窗 | 症状级 | ✅ 自动化截图 `07-source-floating.png`（Live + Copy + Monaco）|
| A7 dark mode | 症状级 | ✅ 自动化截图 `08-dark-mode.png` + `09-mermaid-dark.png`（中途修了 `.dark` CSS 漏写）|
| A8 6 引擎渲染 | 症状级 | ✅ 自动化 6 引擎截图 + DOM 断言（含 Excalidraw 16×16 / PlantUML viewBox / DrawIo 704px）|
| A9 V3 功能不退化 / `/diagrams` 不 Failed to fetch | 接口级 | ✅ `/api/v1/diagrams` 200 + JSON |
| A10 commit 拆分清晰 + push | git 级 | ✅ commit 12 项 + 后续 docs/.dark fix |
| A11 THIRD_PARTY_NOTICES | 文档级 | ✅ 仓库根 `THIRD_PARTY_NOTICES.md` 已落地 |
| A12 04/05/commands 收口 | 文档级 | ✅ 本文档 + 05 + commands.md |

## 后续若要 rebuild

源码后续若有变更，重新出镜像：

```bash
# 构建（约 60-90 秒）
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build

# 滚动重启（保留数据卷）
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d

# 看 server 日志
docker logs -f drawv3-server --tail 80
```

## 关联

- 部署脚本：`deployments/docker-compose.drawv3-smoke.yml`
- 关联记忆：[[project_draw_v3_status]]
