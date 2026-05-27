# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg --files -g ...` / `sed -n ... brief.md HANDOFF.md analyzer.go analysis.proto 0004-vocabulary-domain-range.yaml` | 读取必读 spec、路线、Go shim 模板、IR proto 和 ADR 词表 | 成功 |
| 2 | `sed -n ... pkg/analyzer/analyzer.go pkg/analyzer/router.go internal/config/config.go cmd/worker/main.go` | 分析现有 analyzer/router/config/worker 注册入口 | 成功 |
| 3 | `sed -n ... pkg/analyzer/javasoot/analyzer_test.go deployments/docker-compose.yml pkg/worker/worker.go ...` | 查找 subprocess 单测、worker resolver 和 compose worker 模式 | 成功 |
| 4 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、初始化 `commands.md` | 成功 |
| 5 | `mkdir -p pkg/analyzer/typescript deployments/docker/worker-ts/testdata/calls` | 创建 Go shim 与 Node worker 目录 | 成功 |
| 6 | `apply_patch` | 新增 `pkg/analyzer/typescript`，修改语言常量、router、config、worker 注册和相关测试 | 成功 |
| 7 | `apply_patch` | 新增 `deployments/docker/worker-ts` Node 工程、Compiler API worker、测试 fixture、Dockerfile 和 `.dockerignore` | 成功 |
| 8 | `apply_patch` | 在 `deployments/docker-compose.yml` 新增 `worker-ts-runtime` service | 成功 |
| 9 | `/usr/local/go/bin/gofmt -w ...` | 格式化 Go 代码 | 成功 |
| 10 | `npm install --package-lock-only` | 生成 `deployments/docker/worker-ts/package-lock.json` 供 Docker `npm ci` 使用 | 成功 |
| 11 | `/usr/local/go/bin/go test ./pkg/analyzer/typescript/...` | 运行 TypeScript Go shim 单测 | 成功 |
| 12 | `/usr/local/go/bin/go test ./pkg/analyzer ./pkg/worker ./internal/config` | 运行 router、worker resolver 和 config 单测 | 成功 |
| 13 | `npm test` | 首次运行 Node build/smoke | 失败：仅生成 lockfile，未安装 `node_modules`，`tsc: not found` |
| 14 | `npm ci` | 安装 Node worker 本地依赖用于测试 | 成功 |
| 15 | `npm test` | 第二次运行 Node build/smoke | 失败：TypeScript strict 编译报 `props.site` 类型缺失 |
| 16 | `apply_patch` | 将 Node worker edge properties 显式声明为 `Record<string,string>` | 成功 |
| 17 | `npm test` | 第三次运行 Node build/smoke | 失败：fixture 解码只有 1 个节点；原因是 worker 从 fixture 祖先目录误用了本工程 `tsconfig.json` |
| 18 | `node - <<'NODE' ... ts.createProgram ...` | 诊断 fixture program sourceFiles 与 tsconfig 查找行为 | 成功，确认祖先 tsconfig 误命中 |
| 19 | `apply_patch` | 改为只使用 source root 直属 `tsconfig.json`，无配置时扫描 source files | 成功 |
| 20 | `npm test` | Node build + protobuf decode smoke | 成功 |
| 21 | `/usr/local/go/bin/go test ./pkg/analyzer/typescript/... ./pkg/analyzer ./pkg/worker ./internal/config ./cmd/worker` | 收口运行 Go 相关测试 | 成功 |
| 22 | `docker compose -f deployments/docker-compose.yml config --quiet` | 验证 compose 配置合法 | 成功 |
| 23 | `docker build -f deployments/docker/worker-ts/Dockerfile -t code-scalpel-worker-ts:latest .` | 首次构建 worker-ts 镜像 | 失败：`CGO_ENABLED=0` 构建 worker 时 tree-sitter cgo bindings 被 build constraints 排除 |
| 24 | `CGO_ENABLED=1 GOOS=linux /usr/local/go/bin/go build -ldflags '-linkmode external -extldflags "-static"' -o /tmp/worker-static-test ./cmd/worker/main.go && file /tmp/worker-static-test` | 验证 cgo 静态链接 worker binary 可行 | 成功 |
| 25 | `apply_patch` | Dockerfile 改为 cgo 静态链接：`CGO_ENABLED=1 ... -tags netgo,osusergo ... -static` | 成功 |
| 26 | `docker build -f deployments/docker/worker-ts/Dockerfile -t code-scalpel-worker-ts:latest .` | 重新构建 worker-ts 镜像 | 成功 |
| 27 | `docker run --rm -v ... code-scalpel-worker-ts:latest node /opt/worker-ts/index.js --source /fixture --emit proto > /tmp/code-scalpel-ts-worker-smoke.pb && node - <<'NODE' ... decode ...` | 镜像内小 TS fixture e2e，并用 proto 解码确认 CALLS | 成功：`nodes=4 edges=4 calls=1` |
| 28 | `/usr/local/go/bin/go test ./pkg/analyzer/typescript/... ./pkg/analyzer ./pkg/worker ./internal/config ./cmd/worker` | 最终 Go 相关测试收口 | 成功 |
| 29 | `npm test` | 最终 Node 测试收口 | 成功 |
| 30 | `docker compose -f deployments/docker-compose.yml config --quiet` | 最终 compose 配置收口 | 成功 |
| 31 | `/usr/local/go/bin/go test ./...` | Go 全量测试 | 成功 |
| 32 | `rm -rf deployments/docker/worker-ts/node_modules deployments/docker/worker-ts/dist` | 移除本地测试生成依赖与编译产物，避免污染 working tree | 成功 |
| 33 | `git status --short` / `git diff --stat` | 检查 working tree 变更范围 | 成功，未执行 commit |
| 34 | `apply_patch` | 写入 `04-verification.md`、`05-delivery.md`，补充设计中 cgo 静态链接修正 | 成功 |
