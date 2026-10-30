# 实现
- 统一路径源使用 `${XDG_STATE_HOME:-$HOME/.local/state}/code-scalpel-build`，支持 shell 显式设置 `CS_BUILD_ROOT`；项目根必须位于 BUILD 根内。
- 保留源码/状态隔离及 realpath 校验，拒绝相对路径、目录重叠和软链接逃逸。不会迁移、覆盖或删除既有 BUILD 数据。
- Compose 文件不再携带个人主目录 fallback，要求 wrapper 注入；前端镜像与后端默认二进制使用统一路径。后端输出路径补齐 shell 引用，支持空格。
- 路径测试自建 seed/Joern 静态校验夹具，不依赖开发者既有缓存；前端镜像测试先创建临时根。
- README、运维和部署样例同步；路径配置需要 export 到 shell，systemd EnvironmentFile 使用绝对路径，不插值 HOME。

# VM 环境
仅在 worker 执行安装与验证。虚拟磁盘正常关机后扩至 80 GB，保留原盘及 workspace。官方 Docker Debian 仓库安装 Engine/Compose/Buildx，启用 20 GB builder GC 与 local 日志驱动；安装 rsync 和仓库固定 golangci-lint 2.12.2。Go/npm 缓存仍使用共享 workspace，应用 BUILD 使用 VM ext4 用户状态目录。

`make setup` 安装 Go 模块与 lockfile 固定的 npm 依赖，源码无 node_modules。Git 本地配置 core.quotepath=false 解决命名检查对中文路径的匹配。VM 自带 Go 1.27.3 与预编译 lint 的 Go 1.26 不兼容，因此完整后端质量门使用项目声明的 GOTOOLCHAIN=go1.25.11。

本机持久依赖配置与凭据保留 BUILD/config，不入库。Postgres/Redis/Neo4j 由统一 Compose wrapper 管理；官方 MinIO 镜像返回不可用后，按官方源码入口安装固定发布 tag。默认运行栈为本地开发，非完整生产部署。

源码边界默认取当前仓库本身（可通过 CS_WORKSPACE_ROOT 显式包含多个相邻 worktree），避免仓库位于 HOME 下时误将整个 HOME 视作源码，从而拒绝默认状态目录。新增该目录布局回归。

VM 本地 Next 构建通过 NODE_OPTIONS 加载 BUILD/config/node-network.cjs，将 HTTP(S) globalAgent maxSockets 限为 6 后成功；项目字体与业务代码未修改。Rust mock 测试硬编码 `/usr/local/go/bin/go`，VM 给既有官方工具链添加该标准入口兼容 symlink，失败的三个测试复验通过。

完整分析烟测发现 native worker 默认寻找 Docker 路径 /app/analyze-runner。补充 backend Makefile 的 build-runner，并纳入 build；本机通过 ANALYZE_RUNNER_PATH 指向 BUILD/bin/analyze-runner，worker 使用项目声明的 Go 工具链。图谱布局工具按现有 package-lock 安装到 BUILD/tools/layout-forcemap，通过 GRAPH_LAYOUT_FORCEMAP_SCRIPT 配置，源码无 node_modules。

用户随后要求修复剩余 lint：图谱版本装载改索引循环，避免额外复制608字节结构体；会话生命周期测试三处 cancelled 文本改为 canceled。业务状态常量、map 值类型与断言逻辑均保留。gofmt 和 git diff --check 通过，完整质量门中的 golangci-lint 已通过。
