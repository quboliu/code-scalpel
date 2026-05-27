# 04 验证记录

## 文档信息

- Task ID: 202605271217-v1.3-step6-ts-worker
- 需求标题: Step 6：TypeScript Compiler API worker（Node.js）
- 日期: 2026-05-27
- 负责人: Codex

## 1. 验证范围

本次验证覆盖 Go shim、router/config、Node Compiler API worker、Docker 镜像构建、镜像内小 fixture e2e 和 docker-compose 配置。按 brief 要求，不跑大型 TS fixture。

## 2. 验证结果汇总

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 全量测试 | `/usr/local/go/bin/go test ./...` | 通过 |
| TS shim 窄测 | `/usr/local/go/bin/go test ./pkg/analyzer/typescript/...` | 通过 |
| Router/config/worker 窄测 | `/usr/local/go/bin/go test ./pkg/analyzer ./pkg/worker ./internal/config ./cmd/worker` | 通过 |
| Node unit/smoke | `cd deployments/docker/worker-ts && npm test` | 通过 |
| Docker build | `docker build -f deployments/docker/worker-ts/Dockerfile -t code-scalpel-worker-ts:latest .` | 通过 |
| 镜像 self-test | `docker run --rm -v ... code-scalpel-worker-ts:latest node /opt/worker-ts/index.js --source /fixture --emit proto` 后本地解码 | 通过，`nodes=4 edges=4 calls=1` |
| compose 配置 | `docker compose -f deployments/docker-compose.yml config --quiet` | 通过 |

## 3. 关键验证细节

### 3.1 小 TS fixture e2e

fixture 内容:

```ts
function foo() {
  bar();
}

function bar() {
  return 1;
}

foo();
```

镜像内 Node worker 输出 protobuf bytes 到 `/tmp/code-scalpel-ts-worker-smoke.pb`，本地用同一份 `analysis.proto` 反序列化，结果为：

- nodes: 4
- edges: 4
- CALLS edges: 1

这证明 stdout 是可解码 proto binary，并且 `checker.getResolvedSignature()` 已能把 `foo -> bar` 的调用解析为 `EDGE_TYPE_CALLS`。

### 3.2 Docker 构建修正

首次 Docker build 按 brief 的 `CGO_ENABLED=0` 尝试构建 worker binary，失败原因是 `cmd/worker` blank-import `pkg/analyzer/treesitter`，而 tree-sitter Go bindings 依赖 cgo：

```text
github.com/tree-sitter/tree-sitter-*/bindings/go: build constraints exclude all Go files
```

最终方案改为在 Go builder 中使用 cgo 静态链接：

```sh
CGO_ENABLED=1 GOOS=linux go build -tags netgo,osusergo \
  -ldflags '-linkmode external -extldflags "-static"' \
  -o /app/worker ./cmd/worker/main.go
```

该方式可保留 `node:22-alpine` runtime，同时避免 glibc runtime 依赖。

## 4. 未验证项

- 未跑 vscode-mini 或大型 TS/JS fixture；brief 明确该类验证留到 Step 7。
- 未启动完整 PG/S3/Neo4j worker runtime 处理真实 queue job；本 Step 验证到 analyzer subprocess 与镜像级 smoke。

## 5. 验证结论

Step 6 的必跑验证已完成。Go shim、Node worker、Docker 镜像、compose 配置和小 fixture CALLS e2e 均通过；未发现阻塞交付的问题。
