# 验证记录

## 部署动作

本轮执行了完整 compose 栈重部署，保留持久数据：

- `docker compose -f deployments/docker-compose.yml down`：成功停止并移除当前 `codescalpel-*` 容器与 compose 网络。
- `bash deployments/docker/worker-joern/build.sh`：成功用本地 Joern zip 缓存重建 `code-scalpel-worker-joern:latest`。
- `docker compose -f deployments/docker-compose.yml build server worker worker-java-runtime worker-ts-runtime decompiler hocuspocus frontend d2-renderer mermaid-renderer`：成功完成，包含上一轮未成功重建的 `code-scalpel-worker-java-soot:latest`。
- `docker compose -f deployments/docker-compose.yml up -d`：成功启动完整开发栈。

未执行：

- 未删除 `deployments/.data`。
- 未执行 `docker compose down -v`。
- 未清空数据库、Neo4j、MinIO 或 Redis 数据。

## 镜像构建结果

本轮 compose build 输出显示以下镜像为 `Built`：

- `code-scalpel-server:latest`
- `code-scalpel:latest`
- `code-scalpel-worker:latest`
- `code-scalpel-worker-java-soot:latest`
- `code-scalpel-worker-ts:latest`
- `code-scalpel-worker-joern:latest`
- `code-scalpel-decompiler:latest`
- `code-scalpel-d2-renderer:latest`
- `code-scalpel-mermaid-renderer:latest`
- `deployments-hocuspocus:latest`

补充说明：`docker image ls` 的 `CreatedSince` 对部分缓存命中的镜像显示为更早时间，但本轮 build 输出确认目标镜像构建流程完成。

## 服务健康

- `docker compose -f deployments/docker-compose.yml ps`：所有 `codescalpel-*` 服务均为 `Up`；`postgres`、`neo4j`、`minio`、`redis`、`server`、`decompiler` 为 `healthy`。
- `curl -fsS http://localhost:8080/health`：返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- `curl -fsS http://localhost:8080/ready`：返回数据库与 Neo4j 均 connected，状态为 `ready`。
- `curl -fsSI http://localhost:3000`：返回 `HTTP/1.1 200 OK`。

## 浏览器症状级验证

使用 `frontend-verify` Puppeteer harness 打真实本地端点 `http://localhost:3000`。登录凭证仅通过环境变量传入，未落盘新增凭证明文。

| 页面 | 截图 | DOM 结果 | 关键文本 | Console error |
| --- | --- | --- | --- | --- |
| `/workbench/doc` | `/tmp/cs-redeploy-workbench-doc.png` | `main=1500x855` | `Live Preview` | 0 |
| `/doc-collections` | `/tmp/cs-redeploy-doc-collections.png` | `main=1440x855` | `Document Library` | 0 |
| `/diagram-sets` | `/tmp/cs-redeploy-diagram-sets.png` | `main=1440x855` | `My Diagrams & Paradigms` / `Diagrams` | 0 |
| `/workbench/draw` | `/tmp/cs-redeploy-workbench-draw.png` | `main=1500x855` | `Mermaid` / `AI Assistant` | 0 |
| `/workbench` | `/tmp/cs-redeploy-workbench.png` | `main=1500x855` | `Workbench` | 0 |

截图人工抽查结果：

- `/workbench/doc`：文档工作台、左侧草稿列表、Live Preview 与 AI writing assistant 正常渲染。
- `/workbench/draw`：绘图工作台、Mermaid 预览图、右侧 AI Assistant 正常渲染。
- `/doc-collections`：Document Library 与文档卡片列表正常渲染。
- `/diagram-sets`：My Diagrams & Paradigms 与图集卡片列表正常渲染。

## 日志检查

对关键服务最近日志执行关键字扫描：

- 服务范围：`server`、`frontend`、`hocuspocus`、`worker`、`worker-java-runtime`、`worker-ts-runtime`、`generation-worker`。
- 关键字：`panic|fatal|exception|traceback|\berror\b`。
- 结果：无匹配项。

## 非阻断告警

- 前端 Docker build 的 `npm ci` 仍输出 Node engine warning：当前镜像使用 Node 18，部分开发依赖声明要求 Node 20/22/24。
- 前端 build 仍输出既有 React hook 与 a11y lint warning。
- Java worker Maven shade 阶段输出 overlapping classes/resources warning；构建最终成功。

这些告警未阻断镜像构建、服务启动或浏览器冒烟。安全漏洞告警沿用用户前序决策，本轮不处理。
