# 验证记录

## 部署结果

已执行全栈停止与重新拉起：

- `docker compose -f deployments/docker-compose.yml down`：成功停止并移除 `codescalpel-*` 容器与 compose 网络，未删除持久数据卷或 `deployments/.data/*`。
- `docker compose -f deployments/docker-compose.yml up -d --build`：首次失败，原因是 `worker-rust-runtime` 的 Dockerfile 使用 `--mount=from=joern_cache`，但 compose build 未提供 `joern_cache` build context，BuildKit 尝试拉取 `docker.io/library/joern_cache:latest` 后失败。
- `bash deployments/docker/worker-joern/build.sh`：成功使用本地 Joern zip 缓存重建 `code-scalpel-worker-joern:latest`。
- `docker compose -f deployments/docker-compose.yml build server worker worker-java-runtime worker-ts-runtime decompiler hocuspocus frontend d2-renderer mermaid-renderer`：除 `worker-java-runtime` 外完成。`worker-java-runtime` 因 Maven Central 拉取 `org.ow2.asm:asm-util:9.7.1` 超时失败。
- `docker compose -f deployments/docker-compose.yml build worker-java-runtime`：单独重试失败，原因是 Docker Hub `golang:1.25.11-bookworm` metadata 请求超时。
- `docker compose -f deployments/docker-compose.yml up -d`：成功恢复全栈。Java worker 使用本地已有 `code-scalpel-worker-java-soot:latest` 镜像，其余核心业务镜像已重新构建。

## 镜像状态

本轮已重新构建：

- `code-scalpel-server:latest`
- `code-scalpel:latest`
- `code-scalpel-worker:latest`
- `code-scalpel-worker-joern:latest`
- `code-scalpel-worker-ts:latest`
- `code-scalpel-decompiler:latest`
- `code-scalpel-d2-renderer:latest`
- `code-scalpel-mermaid-renderer:latest`
- `deployments-hocuspocus:latest`

未完成重建：

- `code-scalpel-worker-java-soot:latest`：受外部网络超时影响，当前沿用已有镜像。

## 服务健康

- `docker compose -f deployments/docker-compose.yml ps`：所有 `codescalpel-*` 服务均为 `Up`，关键依赖 `postgres`、`neo4j`、`minio`、`redis`、`server`、`decompiler` 为 `healthy`。
- `curl -fsS http://localhost:8080/health`：返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- `curl -fsS http://localhost:8080/ready`：返回数据库与 Neo4j 均 connected，状态为 `ready`。
- `curl -fsSI http://localhost:3000`：返回 `HTTP/1.1 200 OK`。

## 浏览器症状级验证

使用 `frontend-verify` Puppeteer harness 打真实本地端点 `http://localhost:3000`，登录态通过环境变量注入，未落盘凭证明文。

截图结果：

| 页面 | 截图 | Console error |
| --- | --- | --- |
| `/workbench/doc` | `/tmp/cs-smoke-workbench-doc.png` | 0 |
| `/doc-collections` | `/tmp/cs-smoke-doc-collections.png` | 0 |
| `/diagram-sets` | `/tmp/cs-smoke-diagram-sets.png` | 0 |
| `/workbench/draw` | `/tmp/cs-smoke-workbench-draw.png` | 0 |
| `/workbench` | `/tmp/cs-smoke-workbench.png` | 0 |

人工检查截图确认：

- `/workbench/doc` 渲染出文档工作台、文档列表、Live Preview 与 AI writing assistant。
- `/doc-collections` 渲染出 Document Library，能看到文档卡片、过滤栏和数量统计。
- `/diagram-sets` 渲染出 My Diagrams & Paradigms，能看到图集卡片、过滤栏和数量统计。
- `/workbench/draw` 渲染出绘图工作台、Mermaid 预览、图集列表与 AI Assistant。

DOM 检查：

- `/workbench/doc`：`main` 约 `1500x855`，页面文本包含文档工作台内容。
- `/doc-collections`：`main` 约 `1440x855`，页面文本包含 `Document Library`。
- `/diagram-sets`：`main` 约 `1440x855`，页面文本包含 `My Diagrams & Paradigms`。
- `/workbench/draw`：`main` 约 `1500x855`，页面文本包含图集和 Mermaid 工作台内容。

## 日志检查

`server`、`frontend`、`hocuspocus` 最近 120 行日志中未检出 `panic`、`fatal`、`exception`、`traceback`、`error` 关键字。

## 观察到的非阻断告警

- 前端 Docker build 的 `npm ci` 输出 Node engine warning：当前镜像使用 Node 18，部分开发依赖声明要求 Node 20/22。构建最终成功。
- 前端 build 输出既有 React hook / a11y lint warning。构建最终成功。
- 前端依赖审计输出 `31 vulnerabilities`，TS worker 输出 `1 moderate severity vulnerability`。本轮按用户前序决策不处理依赖漏洞。
- `worker-java-runtime` 未能完成重建，根因是外部网络超时；当前浏览器端和 doccreation 相关页面验证不依赖 Java worker 最新镜像，但“Java 分析 Worker 使用最新代码”这一点本轮未证明。
