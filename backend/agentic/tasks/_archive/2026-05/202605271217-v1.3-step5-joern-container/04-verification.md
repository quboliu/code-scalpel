# 验证记录

## 已执行

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Joern analyzer 单测 | `/usr/local/go/bin/go test ./pkg/analyzer/joern/...` | 通过 |
| 相关 Go 路由与配置测试 | `/usr/local/go/bin/go test ./pkg/analyzer ./internal/config ./pkg/worker` | 通过 |
| worker main 编译测试 | `/usr/local/go/bin/go test ./cmd/worker` | 通过，无测试文件 |
| compose 配置检查 | `docker compose -f deployments/docker-compose.yml config --quiet` | 通过 |

## Docker build

执行命令：

```bash
docker build -f deployments/docker/worker-joern/Dockerfile -t code-scalpel-worker-joern:latest .
```

结果：未完成。Go builder stage 已成功，runtime stage 完成 apt 依赖安装后进入 Joern release 下载：

- URL：`https://github.com/joernio/joern/releases/download/v4.0.548/joern-cli.zip`
- curl 显示总大小约 `1.97G`
- 本机下载速度约 `160 KB/s`
- 预计剩余时间超过 3 小时

为避免长时间占用本地 Docker build 进程，本次构建在下载约 `30 MB` 后手动中止，Docker 返回 code 130。该项尚未闭环。

## 镜像内 Joern self-test

执行命令：

```bash
docker run --rm code-scalpel-worker-joern:latest bash -c 'joern --version'
```

结果：未通过。因为 Docker build 未完成，本地没有 `code-scalpel-worker-joern:latest` 镜像，Docker 返回 pull access denied / image not found。

## 未执行

- tokio fixture e2e：按 brief 要求留到 Step 7 统一执行。
- spring-core fixture：Java 走 SootUp，不属于 Step 5。

## 结论

Go 侧实现、路由和 compose 静态配置已验证通过。worker-joern 镜像构建和镜像内 `joern --version` 因外部 release 下载过慢未闭环，需要在网络条件较好或已有 Joern artifact cache 的环境重跑。

