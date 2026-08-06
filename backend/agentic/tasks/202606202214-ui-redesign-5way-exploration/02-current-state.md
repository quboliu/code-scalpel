# 02 现状分析

## 前端

- `web/app`，Next.js app router。约 **60 个 `page.tsx`**，集中在 `src/app/(dashboard)/` 路由组：
  codesets（list/detail/graph/map/files/analysis/insights/catalog/lexicon/qa/query/space/upload/agent…）、
  graph-db、diagram-sets、doc-collections、market、skills、studio、tack（hooks/llm/memory/skills/tools/workflows）、
  tasks（agent/all/routines/services）、workbench（code/doc/draw）+ `/`、`/login`、`/register`。
- 数据层统一在 `src/lib/api.ts`：
  - `RAW_API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'`
  - `normalizeApiBase()` 自动补 `/api/v1`（已含则不重复）。
  - `resolveApiBase()` 在浏览器端把 loopback host 自适应为当前访问 host → 本机/远程访问都可用。
- 全局壳 / 布局：`src/app/(dashboard)/layout.tsx` + `src/components/layout/`。
- 组件库：`src/components/ui/` + 各 feature 目录。

## 部署拓扑（主栈 = 不可碰）

- 主栈 project=`deployments`，server `:8080`、旧前端 `:3000`、postgres `:5433`、neo4j `:7474/7687`、minio `:9000/9001`、redis `:6379` 等。**本任务全程不碰。**

## Seed 机制

- `cmd/server/main.go` 在 MinIO 连接成功后，**无条件**依次 seed 7 个 demo codeset：
  gin(Go)、java、rust、c、cpp、python、typescript（`bootstrap.Ensure*DemoCodeset`）。
- 样例 zip 预置在仓库根 `example/`，只读挂进 server `/app/example`。
- 原本无任何语言开关。

## CORS

- server 对预检 / 请求**反射 Origin**（`Access-Control-Allow-Origin: <请求 Origin>`），放行任意来源 → `:3010-3014` 均通过。Bearer token 鉴权，不依赖 cookie。

## 关键约束来源（项目记忆）

- `feedback_ui_no_dark_base`：仅亮色基调，黑色只上组件，对标 Vercel/Stripe 亮模式。
- `feedback_no_function_loss_elegant_refactor`：重构不丢功能、对等才算过。
- `lessons_probe_overstates_verify_by_running`：subagent 系统性夸大 → 必须运行级验证。
- `feedback_codex_no_live_stack` / Docker iron rules：隔离栈用 named volume，不碰主栈容器/卷。
