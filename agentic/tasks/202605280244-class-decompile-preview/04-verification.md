# 04 验证

## 验证范围

本轮严格遵守用户补充约束：不运行任何 docker / docker compose 命令。验证范围仅包括 Go 构建和 Go 单测；docker 镜像构建、sidecar 容器 curl、compose 部署、浏览器端到端验证全部移交 Claude 在主仓库执行。

## 已执行验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w pkg/api/files/dto.go pkg/api/files/service.go pkg/api/files/service_test.go` | 通过 |
| files package 单测 | `GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go test ./pkg/api/files/...` | 通过 |
| 全仓构建 | `GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go build ./...` | 通过 |

## 失败与处理记录

- 直接运行 `gofmt` 失败：`gofmt` 不在 PATH。处理：定位到 `/usr/local/go/bin/go` 后使用 `/usr/local/go/bin/gofmt`。
- 直接运行 `/usr/local/go/bin/go test ./pkg/api/files/...` 与 `/usr/local/go/bin/go build ./...` 失败：默认 `~/.cache/go-build` 在沙箱内只读。处理：设置 `GOCACHE=/tmp/code-scalpel-go-build-cache` 后重跑。
- 初版 `httptest.NewServer` 单测失败：当前沙箱不允许监听本地 socket，报 `operation not permitted`。处理：保持 `httptest` mock 语义，改为 `httptest.ResponseRecorder` + 自定义 RoundTripper，不依赖真实 socket。

## 覆盖点

- `.class` 反编译成功：mock sidecar 收到原始 class bytes，`GetContent` 返回 Java 文本、`Extension=".java"`、`Encoding="utf-8"`、`IsBinary=false`、`Decompiled=true`。
- sidecar 失败 fallback：mock sidecar 返回 500，`GetContent` 不报错，返回原 base64 binary 内容、`Extension=".class"`、`Encoding="base64"`、`IsBinary=true`、`Decompiled=false`。

## 未执行验证

- docker 验证移交 Claude：包括 `deployments/docker/decompiler` 镜像构建、临时容器 `GET /health`、真实 `.class` `POST /decompile` curl 验证。
- 浏览器端到端验证移交 Claude：包括重建 server + sidecar 后打开 spring-core `.class`，确认前端显示反编译 Java 而非二进制占位。
- compose 配置解析未执行，因为用户明确要求绝对不要运行任何 docker / docker compose 命令。

## 验证结论

本地允许范围内的 Go 构建与单测已通过。症状级浏览器验收和 docker 层验证未在本轮执行，已按约束明确移交 Claude。
