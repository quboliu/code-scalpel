# 01 需求分析

- **task-id**：202607051645-runtime-config-injection
- **级别**：**P**（部署配置 + 凭证暴露面变更）
- **来源**：架构评审红线 **R4**、一步到位项 **A4**；交接项：前端 Dockerfile node:18 EOL（A7 记账）。

## 背景

1. `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_HOCUSPOCUS_URL` 构建期内联进浏览器 bundle（`Dockerfile:12-19` ARG/ENV + `next.config.js:27-29` env 块 + `api.ts:5`）——同一镜像不可跨环境复用，改后端地址必须重建镜像；`resolveApiBase()` 的 loopback 改写是对该缺陷的 workaround（`api.ts:17-40`）。
2. **默认口令三重烤入**：`Admin123456!` 不仅在 Dockerfile ARG 与 compose 默认值里，还**直接硬编码在源码 fallback**（`src/app/login/page.tsx:12-13` autofill）——任何构建产物都含明文口令。
3. `Dockerfile` 基镜像 node:18-alpine（EOL 2025-04），与 CI node 22 漂移；vitest 4 在 18 上无法运行，证明测试从未在生产 node 版本上跑过。

## 目标

1. API base 与 Hocuspocus URL 改为**运行时注入**（容器 entrypoint 生成 `__cs-config.js`，`window.__CS_RUNTIME_CONFIG__`），镜像跨环境复用（改地址 = 改 env 重启，不重建）；
2. 登录页 autofill 与全部默认口令注入链（源码 fallback / Dockerfile ARG / compose / .env.example）删除；
3. `resolveApiBase()` loopback workaround 随根治移除；
4. 基镜像升级 node:22-alpine（三处 FROM），与 CI/vitest 对齐。

## 非目标

- `NEXT_PUBLIC_MAP_FONT/GLYPHS`、`STUDIO_REAL`、`ENABLED/DISABLED_MODULES` 保持构建期（功能开关/静态资源，非环境拓扑差异；模块开关运行时化记后续）；
- npm 13 个 high 漏洞清账（独立依赖升级任务）；
- 同源反代方案（`/api/cs` 全量代理化，留 Phase 2 RSC 时代评估）。

## 验收标准（症状级）

1. 同一镜像：以 `CS_API_URL=http://a:8080` 启动 → 浏览器加载的 `__cs-config.js` 含 a；仅改 env 为 `http://b:8080` 重启（不重建）→ config 变 b；
2. `grep -r "Admin123456" src/ Dockerfile docker-compose.yml .env.example` 零命中；
3. 部署后前端登录页正常（手输凭证可登录）、codesets 列表可加载（API base 运行时解析生效）；
4. lint/typecheck/test/build 全绿；docker build 成功（node 22）。

## 约束与风险（P 级）

- `__cs-config.js` 浏览器缓存会延迟地址变更生效 → `headers()` 对该路径下发 `no-store`；
- autofill 删除后 dev 体验：登录需手输一次（浏览器记住密码可补偿），frontend-verify 脚本若依赖 autofill 需同步检查；
- node 18→22：Next 14.2 官方支持 node ≥18.17，22 在支持矩阵内；风险在原生依赖重编译（alpine + npm ci 全新安装，须 docker build 实测）。
