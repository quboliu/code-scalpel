# 命令记录

| 命令/工具 | 用途 | 结果 |
| --- | --- | --- |
| rg / cat 项目指令、Makefile、Compose 与路径脚本 | 环境与实现分析 | 发现硬编码 BUILD 根、Docker 缺失 |
| tart exec worker systemctl poweroff; tart set worker --disk-size 80; tart run worker ... | 扩容持久 VM | 成功，guest 根分区 74 GiB |
| Docker 官方 Debian 安装文档 | 确认官方 apt 入口 | Debian 13 arm64 支持 |

## 安装与诊断（均在 worker）
- `make hooks`；`git config core.quotepath false`：安装 pre-push 门禁，后者解决中文文件名被 Git 转义导致命名冻结误报。
- `make setup`：Go 模块成功，首次 npm ci 因 ECONNRESET 失败；设置 npm fetch 重试后重跑成功（1402 packages）。
- 官方 Docker apt 源安装 docker-ce/docker-ce-cli/containerd.io/docker-buildx-plugin/docker-compose-plugin；安装 rsync；admin 加 docker 组。后续使用 `sudo -iu admin` 获取新组。
- 官方 golangci-lint v2.12.2 linux-arm64 release 下载并校验 SHA256 后安装。
- `GOMAXPROCS=2 make backend-build`：三个二进制成功写入默认外置 BUILD。
- `make deployment-path-test`：通过；`CS_BUILD_ROOT=/home/admin/.local/state/code-scalpel-custom-check make deployment-path-test`（先 unset 继承的项目/temp 路径）：通过。
- `CS_JOERN_CACHE_DIR=<BUILD/tmp 的静态测试夹具> make deployment-path-check`：全部 15 组 Compose 校验通过。此项不代表安装或运行 Joern。
- `make frontend-workspace-test`：通过。首次失败因缺 rsync，安装后复验。
- `make backend-gate`：初次命名检查因 Git 路径转义失败，本地配置修正；再次 lint 因构建工具 Go 1.26 与系统 Go 1.27 不兼容 panic；改用 `GOTOOLCHAIN=go1.25.11`。
- `make frontend-gate`：lint/typecheck、223 个测试文件/1536 条测试及 API 契约阶段通过；生产 build 下载 Google Fonts 出现 TLS 中断，另记录最终结果。
- `scripts/compose.sh -f <BUILD/config/local-deps.yml> up -d --wait postgres redis neo4j`：依赖栈仅绑定 BUILD 数据。
- `scripts/compose.sh -f backend/deployments/reverse-proxy/dev/docker-compose.edge.yml up -d`：同源入口启动。
- `GOBIN=<BUILD/bin> go install github.com/minio/minio@RELEASE.2025-10-15T17-29-55Z`：官方源码入口；Docker Hub latest 拉取不可用，Quay 固定 tag 返回 401，不使用非官方镜像。
- 后端 gate 使用 Go 1.25.11 后，go vet 通过；lint 检出未修改代码 4 项：`pkg/diagramvisibility/visible.go:85` rangeValCopy、`pkg/agent/session_lifecycle_test.go` 三处 cancelled 拼写。保留门禁，不跳过或修改业务代码绕过。
- `GOTOOLCHAIN=go1.25.11 GOMAXPROCS=2 go test -count=1 ./...`：除 rustanalyzer mock 三项外通过；三项原因是测试写死 `/usr/local/go/bin/go` 而 VM 官方工具链在用户目录。添加标准路径 symlink 后 `go test -count=1 ./pkg/analyzer/rustanalyzer` 全通过。
- 首次 MinIO 下载中 lz4/google API 压缩包长时间无增长，中断重试后继续；已下载模块缓存复用。
- `NODE_OPTIONS=--require=<BUILD/config/node-network.cjs> make frontend-build`：限制下载并发后生产构建成功。
- systemd 启动 API/web，`curl http://127.0.0.1:8000` 返回 289204 字节 HTML，包含 Code Scalpel。`/health` 返回 healthy。
- 经同源 8000 入口执行注册201、登录200、建项目201、读取200、删除204。凭据只保留本机 BUILD/config/smoke-user.json（0600），不记录 token。
- 修改源码默认边界后重跑 `make deployment-path-test`、自定义 BUILD 的同目标、`make frontend-workspace-test` 和全部 15 组 `make deployment-path-check`，全部通过；`git diff --check` 通过。
- MinIO 源码安装成功，systemd enable/start MinIO 与 worker；四个应用服务 active，数据库容器 healthy。
- 首次分析发现 /app/analyze-runner 不存在；编译本机 runner 并配置路径，重试成功。随后为默认 make build 添加 build-runner 目标，实际构建与 BUILD 回归通过。
- 首次临时烟测脚本误将终态写成 completed；实际 API 终态是 success。修正验收脚本后新建独立测试项目重新执行，未修改业务状态机。
- 图谱布局预计算日志提示 /opt/layout-forcemap/index.js 不存在。将仓库工具镜像至 BUILD/tools 并 npm ci（5 packages），配置 GRAPH_LAYOUT_FORCEMAP_SCRIPT 后复验。
- 最终 `uv run --no-project python <BUILD/config/smoke-analysis.py>` exit 0：S3 upload passed、analysis success、项目统计4个实体、测试项目删除。worker 日志显示图谱布局预计算完成、生成2个 tile。

## lint 收尾验证
- 两处文件的四条告警按用户要求修复；gofmt 与 git diff --check 通过。
- `GOTOOLCHAIN=go1.25.11 GOMAXPROCS=2 NODE_OPTIONS=--require=<BUILD/config/node-network.cjs> make gate`：后端 lint 0 issues，所有测试通过，覆盖率47.3% ≥ 45%门槛。
- 运行完整门禁前停止持有镜像锁的 web 服务，退出 trap 自动恢复。
- 完整 `make gate` 最终 exit 0：前端223文件1536测试、契约检查及生产构建通过；web 服务已恢复。
