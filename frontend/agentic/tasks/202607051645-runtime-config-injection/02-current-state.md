# 02 现状分析

- **task-id**：202607051645-runtime-config-injection

## 环境值消费面（完整盘点）

| 变量 | 消费点 | 定性 |
| --- | --- | --- |
| NEXT_PUBLIC_API_URL | `src/lib/api.ts:5`（RAW_API_BASE + resolveApiBase loopback 改写 :17-40）、`next.config.js:28` env 块 | 环境拓扑差异 → **必须运行时化** |
| NEXT_PUBLIC_HOCUSPOCUS_URL | `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-collab.ts`（`ws://localhost:1234` fallback） | 同上 |
| NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL/PASSWORD | `src/app/login/page.tsx:12-13`（**源码硬编码 fallback `Admin123456!`**）、`Dockerfile:14-15,18-19`、`docker-compose.yml:9-10`、`.env.example:4-5` | 凭证 → **全链删除** |
| NEXT_PUBLIC_MAP_FONT/BOLD/GLYPHS_URL | 地图样式 `style.ts` | 静态资源名，构建期合理，不动 |
| NEXT_PUBLIC_STUDIO_REAL | `getStore.ts`（mock 开关） | dev 开关，不动 |
| NEXT_PUBLIC_ENABLED/DISABLED_MODULES | `platform/modules/flags.ts` | 功能开关，本次不动（记后续） |

## 构建与部署链

- `Dockerfile`：三阶段全部 `node:18-alpine`（:1/:6/:25）；builder 段 ARG→ENV 内联四个 NEXT_PUBLIC_*；runner 段 COPY standalone + static + public，`CMD ["node","server.js"]`，USER 情况与 public 目录写权限待实施时核实（entrypoint 需写 `public/__cs-config.js`）；
- `docker-compose.yml`：build.args 传四个 NEXT_PUBLIC_*（:7-10）；
- `next.config.js`：env 块内联 API_URL（:27-29）；`output: 'standalone'`；已有 `headers()`？（实施时核实，无则新增）；
- API 客户端统一走 `api.ts` 的 `fetchApi` → `resolveApiBase()`，**基址解析是单点收口**（改造面小）；`use-space-collab` 是 HOCUSPOCUS_URL 唯一消费点；
- `src/app/layout.tsx` 为注入 `<script>` 的落点（根 layout）；
- A5 已建 CORS 白名单（localhost + 192.168.67.3），运行时注入后跨环境部署只需同步扩白名单，互相配套。

## 已知关联

- 后端 seed 的 demo 账号凭证不变（`admin@codescalpel.local` / `Admin123456!` 是后端 compose/seed 的事——前端只是不再替用户填入）；
- `scripts/` 下 puppeteer 冒烟脚本是否依赖 autofill：实施时 grep 核实，若依赖则改为显式传参。
