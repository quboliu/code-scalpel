# 01 需求分析

## 背景

Java 样例项目使用预解包后的 `.class` 字节码树。当前文件浏览器通过内容 API 读取 zip 内文件，`.class` 因含二进制字节被判定为 `is_binary=true`，前端只能显示二进制占位，无法像 IDE 一样预览反编译后的 Java 源码。

## 目标

- 新增独立 decompiler sidecar，封装 CFR，对外提供 `POST /decompile` 和 `GET /health`。
- `deployments/docker-compose.yml` 增加 `decompiler` 服务，并给 `server` 注入 `DECOMPILER_URL=http://decompiler:8090`。
- `pkg/api/files/service.go` 的 `GetContent` 在读取 `.class` 时调用 sidecar，把反编译结果作为 Java 文本返回。
- DTO 新增 `Decompiled` 字段；反编译成功时返回 `IsBinary=false`、`Extension=".java"`、`Decompiled=true`。
- sidecar 不可用或反编译失败时 graceful fallback 到原本 binary 行为，不能让文件内容 API 500。
- 增加 Go 单测，用 `httptest` mock sidecar，覆盖反编译成功与 fallback。

## 非目标

- 不改前端渲染逻辑；Monaco 通过 `.java` extension 继续走现有高亮。
- 不运行任何 docker / docker compose 命令。
- 不做浏览器端到端验证；docker 镜像构建、compose 部署与浏览器验证移交 Claude 在主仓库执行。
- 不提交 Git commit。

## 输入输出

- 输入：zip 内 `.class` 原始字节、环境变量 `DECOMPILER_URL`。
- 输出：成功时返回反编译 Java 文本；失败或未配置 sidecar 时返回原二进制预览响应。

## 影响范围

- `deployments/docker/decompiler/`：新增 Dockerfile 和 Java HTTP 服务源码。
- `deployments/docker-compose.yml`：新增 decompiler service，server 增加环境变量与依赖。
- `pkg/api/files/dto.go`：新增 `decompiled` JSON 字段。
- `pkg/api/files/service.go`：新增 `.class` 反编译分支和 sidecar HTTP 调用。
- `pkg/api/files/service_test.go`：新增文件内容 API 单测。

## 约束

- 严格禁止运行 docker / docker compose。
- 本地验证只运行 `go build ./...` 和 `go test ./pkg/api/files/...`。
- 任务文档使用新加坡中文，并补齐 `01-05 + commands.md`。

## 风险

- CFR jar 下载 URL 或 Java API 使用错误需由后续 docker build 验证暴露。
- sidecar 调用增加文件预览延迟；需要 HTTP timeout 和 fallback 控制影响。
- `.class` 反编译结果缓存进入现有 contentCache，环境变量变化后需要 cache TTL 或手动失效才会刷新。

## 验收

- Go 单测证明 `.class` 成功反编译时返回 Java 文本、`.java` extension、`decompiled=true`。
- Go 单测证明 sidecar 失败时返回 binary fallback，不抛出 API 错误。
- `go build ./...` 通过。
- `go test ./pkg/api/files/...` 通过。
- `04-verification.md` 明确记录 docker 验证移交 Claude。
