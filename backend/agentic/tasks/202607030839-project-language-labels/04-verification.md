# 验证记录

## 自动化测试

- `go test ./internal/bootstrap`：通过。
- `go test ./pkg/api/project`：通过。
- `go test ./pkg/worker`：通过。
- `go test ./...`：通过。

## 数据修复验证

- 修复前：`projects.language='polyglot'` 共 36 个，其中 33 个为 `seed-batch-*`。
- 按 `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/codesets` 源码目录推断主语言后，更新 33 个 `seed-batch-*` 项目。
- 修复后：`seed-batch-*` 语言分布为 Go / Java / Rust / C++ / C / Python；不再有 `seed-batch-*` 的 `language=polyglot`。
- 剩余 3 个 `polyglot` 均为 `cs-debug-*` 历史调试项目；新 API 防线已将其响应语言规范化为空，不再暴露运行时标签。

## API 验证

- `GET /health` 返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- `GET /api/v1/projects?q=seed-batch&page_size=80` 返回的 33 个 `seed-batch-*` 项目均为真实主语言，例如：
  - `seed-batch-20260703T062116Z-tidb` → `go`
  - `seed-batch-20260703T062116Z-qdrant` → `rust`
  - `seed-batch-20260703T062116Z-clickhouse` → `cpp`
  - `seed-batch-20260703T062116Z-postgresql` → `c`
  - `seed-batch-20260703T062116Z-apache-cassandra` → `java`

## 部署验证

- 已重建并重启：`server`、`worker`、`worker-java-runtime`、`worker-ts-runtime`、`generation-worker`。
- `worker-rust-runtime` / Joern 系镜像构建因 `eclipse-temurin:21-jre` 基础层下载速度异常慢而中断；当前运行中的 Joern worker 未替换。
- 本次 UI/API 的 `polyglot` 展示修复已部署在 `server`，并通过 HTTP 验证。

## 构建缓存补充

- 新增 `scripts/prefetch-docker-base-images.sh`，用于预热构建基础镜像。
- 更新 `docs/engineering/docker.md`，明确 Docker 不会每次强制下载 base image；只有本地缺 layer、cache 被清理或 base tag/digest 变化时才会下载。
