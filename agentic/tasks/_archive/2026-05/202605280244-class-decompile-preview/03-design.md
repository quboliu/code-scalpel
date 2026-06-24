# 03 方案设计

## 候选方案

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| server 镜像内嵌 JVM + CFR | 直接在 Go server 容器内调用 Java 反编译器 | 放弃。会破坏 distroless server 镜像边界，镜像体积与攻击面变大。 |
| 独立 decompiler sidecar | Java JRE 容器运行 CFR HTTP 服务，server 通过 HTTP 调用 | 采用。符合 brief，边界清晰，失败可 fallback。 |
| 前端识别 `.class` 并提示下载 | 不做反编译，仅改善提示 | 放弃。不能达到 IDE 式预览体验。 |

## 最终方案

新增 `decompiler` sidecar，监听 `8090`：

- `GET /health` 返回 200。
- `POST /decompile` 接收 `.class` 原始字节，调用 CFR 生成 Java 文本并以 `text/plain` 返回。

server 侧：

- `GetContent` 保持原有读取和二进制判定。
- 当文件扩展名是 `.class` 且 `DECOMPILER_URL` 非空时，读取该 zip entry 的完整原始字节，POST 到 `${DECOMPILER_URL}/decompile`。
- sidecar 2xx 且返回非空文本时，覆盖响应为 Java 文本：
  - `Content=<java source>`
  - `Encoding="utf-8"`
  - `IsBinary=false`
  - `Extension=".java"`
  - `LineCount=countLines(java, false)`
  - `Truncated=false`
  - `Decompiled=true`
- 任意错误、非 2xx、空响应均回退原 binary response。
- 成功或 fallback response 都走现有 `contentCache`。

## 变更点

- 新增 `deployments/docker/decompiler/Dockerfile`。
- 新增 `deployments/docker/decompiler/DecompilerServer.java`。
- 修改 `deployments/docker-compose.yml`：
  - 新增 `decompiler` 服务。
  - `server` 增加 `DECOMPILER_URL=http://decompiler:8090`。
  - `server.depends_on` 增加 `decompiler: condition: service_healthy`。
- 修改 `pkg/api/files/dto.go`，新增 `Decompiled bool`。
- 修改 `pkg/api/files/service.go`，新增 decompiler HTTP client helper。
- 新增 `pkg/api/files/service_test.go`。

## 接口与数据结构

`FileContentResponse` 新增：

```go
Decompiled bool `json:"decompiled"`
```

新增环境变量：

```text
DECOMPILER_URL=http://decompiler:8090
```

## 兼容性

- `DECOMPILER_URL` 为空时行为完全保持原 binary 预览。
- sidecar 异常时仍返回原 binary response，不把预览 API 变成 500。
- 新增 JSON 字段对旧前端兼容。

## 回滚方案

- 移除或置空 `DECOMPILER_URL` 可立即关闭 server 侧反编译分支。
- docker-compose 中可停止 `decompiler` 服务；server 会 fallback，但若 `depends_on` 仍要求 healthy，部署层回滚需同时移除该依赖。
- 代码回滚可删除 DTO 字段和 `.class` 分支，恢复原二进制预览。

## 验证方案

- 本地执行 `go build ./...`。
- 本地执行 `go test ./pkg/api/files/...`。
- 不运行任何 docker / docker compose。
- `04-verification.md` 明确记录 docker 镜像构建、sidecar curl、浏览器端到端验证移交 Claude。
