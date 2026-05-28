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
