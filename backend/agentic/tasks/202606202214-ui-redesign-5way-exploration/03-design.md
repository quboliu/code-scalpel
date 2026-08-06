# 03 方案设计

## 总体编排

```
                ┌─────────── 隔离 Go-only 后端 (project=csui) ───────────┐
                │ csui-server :8085  (CS_DEMO_SEED_LANGS=gin → 1 Go 项目) │
                │ postgres :5435 / neo4j :7476·7689 / minio :9006·9007    │
                │ redis :6382 / worker(go) / generation-worker / 渲染器   │
                └──────────────────────┬─────────────────────────────────┘
                                        │ 浏览器直连 :8085/api/v1（CORS 反射放行）
        ┌──────────┬──────────┬────────┼─────────┬──────────┐
   csui-frontend-hf  -linear   -vercel   -notion   -github
   :3010            :3011      :3012      :3013      :3014
   (worktree 1)     (2)        (3)        (4)        (5)
```

- 主栈（`codescalpel-*`、:8080/:3000…）**完全不碰**。第一不变量。
- 5 份前端共用同一隔离后端；各自独立镜像 / 容器 / 端口。

## 5 路对标分配

| # | 方向 | worktree | 端口 | 容器 / 镜像 |
| - | - | - | - | - |
| 1 | Hugging Face | `feat/ui-redesign-hf` | 3010 | `csui-frontend-hf` |
| 2 | Linear | `feat/ui-redesign-linear` | 3011 | `csui-frontend-linear` |
| 3 | Vercel / Stripe | `feat/ui-redesign-vercel` | 3012 | `csui-frontend-vercel` |
| 4 | Notion | `feat/ui-redesign-notion` | 3013 | `csui-frontend-notion` |
| 5 | GitHub / Sourcegraph | `feat/ui-redesign-github` | 3014 | `csui-frontend-github` |

每个 agent 动手前先**检索 + 竞品分析**（多参考、不单一对标），把发现写进自己的 02/03。

## 隔离后端实现

- 新增 `deployments/docker-compose.csui.yml`（`name: csui`）。
- 后端 seed 开关：`cmd/server/main.go` 加 `CS_DEMO_SEED_LANGS`（逗号分隔；空=全部，保持主栈/生产行为不变；`go==gin` 别名）。隔离栈设 `=gin`。
- server 镜像独立 tag `code-scalpel-server:csui`（不覆盖 `:latest`）；worker/renderer/hocuspocus 复用现有镜像。
- 全部 named volume（`csui_*`），偏移端口，独立 network。

## 单 agent 覆盖范围（统一设计系统 + 核心页深做 + 其余继承）

1. **设计系统**：Tailwind tokens（色板/间距/圆角/阴影/字体）、全局 CSS、app 外壳（dashboard layout + 侧栏/顶栏导航）、核心组件库（button/card/table/form/input/modal/tabs/badge/empty/skeleton）。
2. **~12 个核心页深度重做**：`/`、`/login`(+register)、`/codesets`、`/codesets/[id]`、graph/map、files、analysis、insights、`/market`、`/skills`、`/tasks`、`/workbench`。
3. **其余 ~48 页继承**新设计系统并保持可用、不破坏。
4. graph/map：只重做**周边 chrome**（工具栏/侧栏/图例/控件）与主题，**deck.gl/canvas 渲染逻辑当黑盒，不重写**（该区域有其他并行任务在改）。

## 部署配方（每个 agent 在自己 worktree 执行）

```bash
cd <worktree>/web/app
docker build -t csui-frontend-<v>:latest \
  --build-arg NEXT_PUBLIC_API_URL=http://localhost:8085 -f Dockerfile .
docker rm -f csui-frontend-<v> 2>/dev/null || true
docker run -d --name csui-frontend-<v> --network csui --restart unless-stopped \
  -p 30XX:3000 -e PLANTUML_BASE_URL=http://plantuml-server:8080 \
  csui-frontend-<v>:latest
```

## 验证

- 每 agent 用 puppeteer（frontend-verify skill / verify.cjs）打 `http://localhost:30XX`：登录 → 截 12 个核心页 → console error 门禁 → 量关键几何。打真实 endpoint，禁模拟。诚实报告 + 截图证据 + 已知问题。

## 兼容 / 回滚

- 不丢功能：所有路由可达、真实数据渲染、交互对等。
- 回滚：删 worktree + `docker rm -f csui-frontend-*` + `docker compose -p csui -f deployments/docker-compose.csui.yml down -v`。主栈不受影响。
- seed 开关默认 off，主栈/生产行为零变化。

## 三高说明

- 本任务为**前端 UI 探索**，非生产路径；性能/并发/可用性按探索级即可，不做过度工程。后端共用隔离栈，资源验收后即焚。
