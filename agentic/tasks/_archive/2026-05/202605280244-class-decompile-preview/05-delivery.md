# 05 交付总结

本任务已按 brief 完成代码与文档落地，未运行 docker / docker compose，未执行 git commit。

## 实施内容

- 新增 `deployments/docker/decompiler/Dockerfile` 与 `DecompilerServer.java`：
  - `GET /health` 返回健康状态。
  - `POST /decompile` 接收 `.class` bytes，写入临时文件后调用 CFR jar 输出 Java 文本。
  - Dockerfile 使用 `eclipse-temurin:21-jdk` 构建、`eclipse-temurin:21-jre` 运行，并下载 `cfr-0.152.jar`。
- 更新 `deployments/docker-compose.yml`：
  - 新增 `decompiler` 服务，container name 为 `codescalpel-decompiler`。
  - server 增加 `DECOMPILER_URL=http://decompiler:8090`。
  - server 增加对 decompiler healthy 的依赖。
- 更新 `pkg/api/files/service.go`：
  - `.class` 且配置 `DECOMPILER_URL` 时读取完整 class bytes 调 sidecar。
  - 成功时返回 Java 文本、`.java` extension、`IsBinary=false`、`Decompiled=true`。
  - sidecar 失败、不可达、非 2xx、空响应或非 UTF-8 时 graceful fallback 到原 binary 行为。
  - 成功或 fallback response 继续进入现有 contentCache。
- 更新 `pkg/api/files/dto.go`：新增 `decompiled` 字段。
- 新增 `pkg/api/files/service_test.go`：
  - 覆盖反编译成功。
  - 覆盖 sidecar 失败 fallback。

## 验证结果

- 通过：`GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go test ./pkg/api/files/...`
- 通过：`GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go build ./...`
- docker 验证移交 Claude。
- 浏览器端到端验证移交 Claude。

## 闭环结论

代码层闭环已完成：后端现在可在 sidecar 可用时把 `.class` 预览转换为 Java 文本，并在 sidecar 异常时保持原 binary fallback。部署与症状级浏览器验收仍需 Claude 在主仓库完成 docker 构建和 live stack 验证后最终确认。

---

## Claude 部署级验证（2026-05-28）

主仓库 `docker build` decompiler sidecar 镜像 + `docker compose build server`
（含 B2 代码）+ `docker compose up -d decompiler`（healthy）+ `--no-deps
--force-recreate server`（设 DECOMPILER_URL=http://decompiler:8090，未碰 DB）。

真实 API 端到端验证（走前端实际调用的 files/content 端点）：
- `GET /api/v1/projects/{spring-core}/files/content?path=springframework/aot/generate/AccessControl$Visibility.class`
- 返回：`extension=.java`、`is_binary=false`、`decompiled=true`、`line_count=131`
- content 为真实 CFR 0.152 反编译 Java（package org.springframework.aot.generate
  + import + 类体），非 binary 占位。

sidecar 层验证（更早）：`docker run --rm` 临时起 decompiler，真实
`WildcardTypeName.class`(6492B) → `/decompile` 返 4681B 可读 Java；`/health` 200。

前端零改动：is_binary=false + extension=.java 走既有 MonacoViewer Java 高亮路径
（该路径被所有文本文件复用，无需 B2 专门改前端）。Decompiled 字段供后续可选
「字节码反编译」横幅。

闭环：.class 在文件浏览器可作可读 Java 预览，达 IDE 同等体验。
