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

## 浏览器症状级验证（必须由用户手动执行）

按 CLAUDE.md「调试纪律」规定，**build 通过 / curl 200 / 接口冒烟 200 都不是症状级证据**。用户报告的需求 A2~A9 必须在浏览器里实拍验证：

### 验收清单（建议用户按顺序点）

> 1. 浏览器打 `http://localhost:3200/draw`，自动登录或用 demo 凭证登录
> 2. 与 `ref-shots/05-editor-real.png` 视觉对比：
>    - 左 AIChat 栏 vs 右 Canvas 栏分割 ≈28:72 ✓
>    - TopToolbar 极简，引擎 chip 显眼 ✓
>    - AIChat 底部圆形 send button ✓
>    - 整体色调 cool gray + slate-900 ✓
> 3. 切换 6 个引擎，每个引擎都用「模板库」按钮插入一个 builtin template 看渲染：
>    - Mermaid → 流程图 ✓
>    - PlantUML → SVG 比例正常（不被拉伸） ✓
>    - Graphviz → DOT 渲染 ✓
>    - D2 → SVG fit-to-container ✓
>    - Excalidraw → 工具栏 SVG 正常尺寸（不出现 588×588 巨型 bug） ✓
>    - Draw.io → iframe 正常高度 ✓
> 4. 点 TopToolbar 的「Source」按钮 → 右下浮窗弹起 + Monaco 显示当前源码 + 编辑 → Canvas 实时跟随 ✓
> 5. 点「模板库」按钮 → modal 弹出 + 分类 tab 切换 + 卡片 hover 抬升 + 选模板插入 ✓
> 6. 切 dark mode → 整体 token 跟随 + 圆角与阴影保留 ✓
> 7. AIChat 输入消息 → SSE event 渲染（reasoning / tool_use / source delta 等） ✓

### 已知非阻塞偏差

- `/ready` 503（neo4j 缺失） — drawv3-smoke 设计如此，不影响 draw
- LeftPanel / CenterPanel / library/* 等死代码仍在文件树（DrawShell 不 import） — 不影响运行，05 列入遗留待清理

## 验证证据汇总

| 验收项 | 证据级别 | 状态 |
|---|---|---|
| A1 design tokens 落地 | 代码级 | ✅ 02 文档 §「实际使用确认」9 处 grep |
| A2 主页视觉对齐 ref-shots | 症状级 | ⏳ 待用户浏览器验证 |
| A3 TopToolbar 风格 | 症状级 | ⏳ 待用户浏览器验证 |
| A4 AIChat 视觉 | 症状级 | ⏳ 待用户浏览器验证 |
| A5 模板库 modal | 症状级 | ⏳ 待用户浏览器验证 |
| A6 Source 浮窗 | 症状级 | ⏳ 待用户浏览器验证 |
| A7 dark mode | 症状级 | ⏳ 待用户浏览器验证 |
| A8 6 引擎渲染 | 症状级 | ⏳ 待用户浏览器验证 |
| A9 V3 功能不退化 / `/diagrams` 不 Failed to fetch | 接口级 | ✅ `/api/v1/diagrams` 200 + JSON |
| A10 commit 拆分清晰 + push | git 级 | ✅ commit 1-12 见 03 文档 |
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
