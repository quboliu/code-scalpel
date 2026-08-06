# 验证记录

## 部署结果

当前 `HEAD`：`88885250`。

先执行全 compose 源码重建：

```bash
docker compose -f deployments/docker-compose.yml up -d --build --force-recreate
```

结果：失败。失败点在 `worker-rust-runtime` 构建阶段，Docker 试图解析 `docker.io/library/joern_cache:latest`，但该本地基础镜像不存在且远端无权限：

```text
pull access denied, repository does not exist or may require authorization
```

该失败发生在 worker runtime 构建链路，不是本轮重构主要影响的 `server` / `frontend` 编译失败。

随后执行目标部署路径源码重建：

```bash
docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server frontend
```

结果：通过。实际被构建并 recreate 的镜像/容器：

- `code-scalpel-server:latest`：镜像创建时间 `2026-06-25T03:41:08-04:00`
- `code-scalpel:latest`：镜像创建时间 `2026-06-25T03:43:43-04:00`
- `code-scalpel-decompiler:latest`：镜像创建时间 `2026-06-25T03:41:24-04:00`，由依赖链带出

前端 Next production build 成功，过程中存在既有 ESLint warning，主要是 React Hook dependency、`<img>`、ARIA 属性等；构建未失败，本任务不处理这些既有告警。

## 服务状态

`docker compose -f deployments/docker-compose.yml ps server frontend postgres neo4j minio redis decompiler hocuspocus plantuml-server d2-renderer mermaid-renderer`：

- `codescalpel-server`：重新创建，Up，healthy，`8080`
- `codescalpel-frontend`：重新创建，Up，`3000`
- `codescalpel-decompiler`：重新创建，Up，healthy，`8090`
- PostgreSQL / Neo4j / MinIO / Redis：保持运行且 healthy
- Hocuspocus / PlantUML / D2 / Mermaid renderer：保持运行

HTTP 门禁：

- `http://localhost:8080/health`：`200`
- `http://localhost:8080/ready`：`200`
- `http://localhost:3000`：`200`
- `http://192.168.67.3:3000`：`200`

## 浏览器症状级验证

使用 `.agents/skills/frontend-verify/verify.cjs`，真实 Chromium，真实 `localhost:3000` / `localhost:8080` endpoint，登录凭证只从 compose 环境变量注入进进程，未打印、未落盘。

| 页面 | DOM 结果 | 截图 | Console error |
| --- | --- | --- | --- |
| `/` | `main 1500x2250`，33 个可见按钮/链接，H1 正常 | `/tmp/code-scalpel-redeploy-refresh-home.png` | 0 |
| `/workbench/doc` | `main 1500x855`，64 个可见按钮/链接 | `/tmp/code-scalpel-redeploy-refresh-doc.png` | 0 |
| `/workbench/draw` | `main 1500x855`，75 个可见按钮/链接，mermaid 图可见 | `/tmp/code-scalpel-redeploy-refresh-draw.png` | 0 |
| `/codesets` | `main 1440x855`，37 个可见按钮/链接，H1 为 `Code` | `/tmp/code-scalpel-redeploy-refresh-codesets.png` | 0 |
| `/codesets/new` | `main 1440x855`，17 个可见按钮/链接 | `/tmp/code-scalpel-redeploy-refresh-codesets-new.png` | 0 |
| `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064` | `main 1440x855`，120 个可见按钮/链接，H1 为 `code-scalpel (dogfood)` | `/tmp/code-scalpel-redeploy-refresh-codeset-detail.png` | 0 |

截图已目检：首页、Doc 工作台、Draw 工作台、dogfood codeset 详情均非空白页，主要内容可见。

## 日志抽查

- Frontend 日志显示 Next.js 启动成功并 `Ready in 114ms`。
- Server 近 5 分钟日志显示浏览器冒烟触发的核心 API 请求返回 `200`。
- 仍有一条 artifact status 查询关联的 `record not found` 数据级日志，但对应 `/api/v1/projects/.../artifacts/status` HTTP 状态为 `200`，不构成本次部署冒烟阻塞。

## 结论

当前开发期主栈已完成 `server` / `frontend` 源码级重建和容器 recreate，并通过 HTTP 与真实浏览器冒烟。全 compose 重建仍被 `joern_cache:latest` 基础镜像问题阻断，这是 worker runtime 构建链路的独立问题，需要后续单独处理。
