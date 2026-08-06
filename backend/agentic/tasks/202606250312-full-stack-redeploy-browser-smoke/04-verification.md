# 验证记录

## 部署结果

首次执行从源码重建镜像：

```bash
docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server frontend
```

结果：失败。失败点不是代码编译，而是 Docker Hub token 请求超时，导致无法拉取/校验 `golang:1.25.11-alpine` 与 `eclipse-temurin:21-jdk` 元数据。前端 Next build 在该失败发生时被取消。

随后检查本地镜像：

- `code-scalpel-server:latest` 创建时间：`2026-06-25T02:43:39-04:00`
- `code-scalpel:latest` 创建时间：`2026-06-25T02:45:49-04:00`
- 当前 `HEAD`：`271d752f`

在外部镜像源不可用的约束下，改用本地最新镜像强制重建容器：

```bash
docker compose -f deployments/docker-compose.yml up -d --no-build --force-recreate server frontend
```

结果：通过。`codescalpel-server` 与 `codescalpel-frontend` 已 recreate 并启动。PostgreSQL、Neo4j、MinIO、Redis、decompiler 保持运行且健康。

## 服务状态

`docker compose -f deployments/docker-compose.yml ps server frontend postgres neo4j minio redis decompiler`：

- `codescalpel-server`：Up，healthy，`0.0.0.0:8080->8080/tcp`
- `codescalpel-frontend`：Up，`0.0.0.0:3000->3000/tcp`
- PostgreSQL / Neo4j / MinIO / Redis / decompiler：healthy

HTTP：

- `http://localhost:8080/health`：`200`
- `http://localhost:3000`：`200`
- `http://192.168.67.3:3000`：`200`

## 浏览器症状级验证

使用 `.agents/skills/frontend-verify/verify.cjs`，真实 Chromium，真实 endpoint，开发密码从 compose 动态注入环境变量，未打印、未落盘。

| 页面 | 结果 | 证据 |
| --- | --- | --- |
| `/` | 通过 | 截图 `/tmp/code-scalpel-redeploy-home.png`，console error `0` |
| `/workbench/doc` | 通过 | 主区域 `1500x855`，截图 `/tmp/code-scalpel-redeploy-doc.png`，console error `0` |
| `/workbench/draw` | 通过 | 主区域 `1500x855`，截图 `/tmp/code-scalpel-redeploy-draw.png`，console error `0` |
| `/codesets` | 通过 | 主区域 `1440x855`，截图 `/tmp/code-scalpel-redeploy-codesets.png`，console error `0` |
| `/codesets/new` | 通过 | 创建入口可打开，console error `0` |
| 既有 codeset 详情 | 通过 | `code-scalpel (dogfood)` 详情页可打开，截图 `/tmp/code-scalpel-redeploy-codeset-detail.png`，console error `0` |

## 日志抽查

- frontend 日志：Next.js 启动并 `Ready in 78ms`。
- server 近 5 分钟日志：核心页面触发的 API 请求返回 `200`。其中 artifact 状态查询有一条 `record not found` 数据级日志，但对应 `/api/v1/projects/.../artifacts/status` HTTP 状态为 `200`，不构成本次冒烟阻塞。

## 结论

主栈当前可浏览，核心入口和基础交互通过真实浏览器冒烟。唯一未闭合项是“从源代码重新 build 镜像”被 Docker Hub 网络超时阻断；在本地已有最新镜像可用的前提下，容器重建和浏览器验证已完成。
