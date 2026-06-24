# 交付总结

## 变更说明

- 新增 `pkg/analyzer/joern`：
  - 支持 `rust` / `c` / `cpp` / `python` 四语言。
  - 通过 Joern frontend 生成 `cpg.bin`，再调用 Step 4 `cpg-to-ir.sc` 生成 IR proto。
  - 默认路径符合 worker-joern 镜像布局：`/opt/joern/joern-cli` 与 `/opt/cpg-to-ir.sc`。
  - 默认超时 60 分钟，默认 analyzer version 为 `joern-v4-cpg-to-ir-v0.1`。
- 新增 Joern analyzer 单元测试和 integration build-tag 测试入口。
- `EngineFlags` 新增 `JoernEngine`，`CS_JOERN_ENGINE=true` 时 rust/c/cpp/python 优先路由到 `joern-<lang>`。
- `cmd/worker/main.go` 注册四个 Joern analyzer，并传递 Joern engine flag。
- `deployments/docker/worker-joern/Dockerfile` 新增 production worker image：
  - `golang:1.25.5-bookworm` 编译 worker binary。
  - `eclipse-temurin:21-jre` 运行 Joern v4.0.548 和 Go worker。
  - 拷贝 Step 4 `cpg-to-ir.sc` 到 `/opt/cpg-to-ir.sc`。
- `deployments/docker-compose.yml` 将 `worker-rust-runtime` 切到 `code-scalpel-worker-joern:latest`，并设置 `CS_RUST_ENGINE=false`、`CS_JOERN_ENGINE=true`。

## 验证结果

- 通过：`/usr/local/go/bin/go test ./pkg/analyzer/joern/...`
- 通过：`/usr/local/go/bin/go test ./pkg/analyzer ./internal/config ./pkg/worker`
- 通过：`/usr/local/go/bin/go test ./cmd/worker`
- 通过：`docker compose -f deployments/docker-compose.yml config --quiet`
- 未闭环：`docker build -f deployments/docker/worker-joern/Dockerfile -t code-scalpel-worker-joern:latest .`
  - 原因：Joern release zip 约 `1.97G`，本机下载速度约 `160 KB/s`，预计超过 3 小时；已手动中止。
- 未闭环：`docker run --rm code-scalpel-worker-joern:latest bash -c 'joern --version'`
  - 原因：镜像未构建完成，本地镜像不存在。

## 闭环结论

代码实现和 Go 侧验证已完成，严格沿用 Go shim + Joern subprocess + Step 4 `cpg-to-ir.sc` 架构，未修改 Scala 脚本。Docker 镜像验证受外部下载速度阻塞，当前任务标记为“实现完成、Docker 验证未闭环”。后续在网络条件可接受的环境重跑 Docker build 与 `joern --version` 后即可补齐闭环。

