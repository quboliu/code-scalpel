# 设计方案

## 候选方案

| 方案 | 内容 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A | `down -v` 后全量重建 | 最干净 | 会删除开发数据，风险过高 |
| B | 全 compose `up -d --build --force-recreate` | 尽量接近“彻底重新部署” | 可能受 Docker Hub 网络与重型 worker 镜像影响 |
| C | 先尝试源码构建，失败则基于本地最新镜像 recreate 关键服务 | 保留数据，能给出可用主栈 | 严格源码重建可能受外部网络阻断 |

## 最终方案

采用方案 C：

1. 先尝试从源码重建 `server` 与 `frontend` 并强制 recreate。
2. 如外部镜像源超时，记录失败点，再检查本地镜像时间与当前 `HEAD`，决定是否降级为 `--no-build --force-recreate`。
3. 不执行 `down -v`，保留 PostgreSQL、Neo4j、MinIO、Redis 等开发数据。
4. 部署后执行 HTTP 健康检查与真实 Chromium 冒烟。

## 验证页面

- `/`
- `/workbench/doc`
- `/workbench/draw`
- `/codesets`
- `/codesets/new`
- 如存在可用既有 codeset，则打开一个详情页验证数据路径。

## 回滚

如果 recreate 后服务异常，使用上一个本地镜像重新 `docker compose -f deployments/docker-compose.yml up -d --no-build server frontend`。如依赖服务异常，仅重启对应服务，不删卷。
