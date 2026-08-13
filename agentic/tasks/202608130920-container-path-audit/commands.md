# 命令记录

task-id：`202608130920-container-path-audit`

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `pwd`、`realpath`、读取各级 `AGENTS.md`、`git status` | 确认边界、规则与脏工作树 | Code Scalpel 为独立仓库；保留已有未提交改动 |
| 2 | `rg --files` 与定向 `rg` | 盘点 Compose、Dockerfile、env、运维/测试脚本和路径变量 | 覆盖 15 组有效 Compose 组合及直接 Docker 入口 |
| 3 | `docker compose ... config --format json | jq` | 展开每组 Compose 的全部 mount | 数据 bind 默认均在项目 BUILD；Aranya bind 均只读 |
| 4 | `CS_COMPOSE_AUDIT_ONLY=1 scripts/compose.sh ... config` | 逐组运行受控路径硬门 | 15/15 通过 |
| 5 | `docker inspect`、`docker volume inspect` | 检查现有 Code Scalpel 容器、mount 与 named volume | 未发现项目容器或项目 named volume |
| 6 | 使用 Aranya 内探针值执行直接 `docker compose config`，再执行 wrapper config | 验证是否存在路径门禁绕过 | 直接调用接受越界并展开 PG/Prometheus/Grafana bind；wrapper 正确拒绝，未创建探针目录 |
| 7 | `scripts/check-deployment-paths.sh` | 运行统一静态路径矩阵 | 失败：错误拦截正确的绝对 BUILD 默认路径 |
| 8 | `scripts/test-deployment-paths.sh` | 验证错误根路径、越界、软链接逃逸和受控创建 | 通过，测试临时项由脚本清理 |
| 9 | 定向 `find`、`stat`、`git check-ignore` | 检查 Aranya 残留、BUILD 主数据目录与 `.api_key` | Aranya 无运行数据/BUILD 链接；`.api_key` 当前不存在；主栈数据目录位于 BUILD |
| 10 | 一次包含单双引号的 `rg` 命令 | 搜索旧 `.data` 与路径变量 | shell 引号未闭合，退出码 2；改用无单引号表达式后重跑成功 |
| 11 | `apply_patch`（secret、wrapper、入口、检查与测试首批修改） | 实施整改 | 两次因目标 `backend/AGENTS.md` 上下文与预期不一致而原子失败；拆分并按实际上下文重跑成功，没有产生半写入 |
| 12 | `gofmt backend/internal/config/... && go test ...` | 格式化并验证 secret 配置 | 首次从 `backend/` 工作目录误写 `backend/internal/...`，`lstat` 失败；改为 `internal/...` 后成功 |
| 13 | `bash -n ...`、`git diff --check` | 验证 Shell 语法与 patch 格式 | 通过 |
| 14 | `GOCACHE=... GOMODCACHE=... GOTMPDIR=... go test ./internal/config` | 验证不再隐式读取仓库 `.api_key`，并把测试 cache/deps/tmp 外置 | 通过；所有本机状态写入项目 BUILD |
| 15 | `make -n docker-up docker-up-all docker-down docker-logs docker-build` | dry-run 检查 Makefile 正式入口 | 五个目标全部调用仓库根 `scripts/compose.sh` |
| 16 | `scripts/test-deployment-paths.sh` | 运行越界、secret、allowlist、named volume、软链接与受控创建回归 | 通过；探针仅在 BUILD 创建并由脚本清理 |
| 17 | `scripts/check-deployment-paths.sh` | 运行 15 组 Compose 静态矩阵 | 修复后 15/15 通过，每组 `volumes=0` |
| 18 | 定向 `rg '\bdocker compose\b'` 与 secret/volume 扫描 | 复核活跃操作入口 | 发现中文 README、frontend README、HA 与 production 文档仍教人绕过 wrapper；历史/研究文档不作为活跃入口 |
| 19 | `apply_patch`（README、HA、production、iron-rules 与检查脚本） | 关闭操作文档绕过入口，并把该规则焊入静态检查 | 成功 |
| 20 | 再次运行正式文档入口扫描、静态矩阵与 `git diff --check` | 验证文档入口收口 | 通过 |
| 21 | `docker inspect`、`docker volume inspect`、`stat`、定向 `find` | 核验真实容器/volume、secret 目录权限和 Aranya 残留 | 项目容器与 named volume 均为零；`secrets/` 为 0700；仓库 `.api_key`、数据目录及 BUILD 软链接均不存在 |
| 22 | `docker image ls`、`docker image inspect`、逐 ID `docker ps -a --filter ancestor=...` | 精确识别过时 Code Scalpel 镜像及引用关系 | 确认 10 个 `code-scalpel-*` 镜像均无容器引用 |
| 23 | `docker image rm 85b3ed801370 ... 889b0f494407` | 按明确 image ID 清理 10 个过时项目镜像 | 成功；未使用 `prune`，未触碰其它项目镜像或 volume；可由源码重建 |
| 24 | 再次定向检查 Docker 容器、镜像与 volume | 验证清理结果 | Code Scalpel 容器、`code-scalpel-*` 镜像 tag 与项目 named volume 均为零 |
| 25 | `apply_patch`（`01`、`03`、新增 `04`、重写 `05`、补 `commands.md`） | 完成 P 级任务审计链 | 成功 |
| 26 | Shell、路径测试、15 组矩阵、Go 单测、Docker 零资源检查与 `workspace-doctor.sh` | 最终全量回归 | 项目检查全部通过；doctor 仅因任务外 mindcache `interview-rust/target/` 返回 1 |
| 27 | 读取 `mindcache/AGENTS.md`，对 doctor 唯一失败路径执行 `stat`、`du`、`git status`、`git ls-files` 与浅层 `find` | 区分 Code Scalpel 缺口与全局遗留 | 确认为约 1.6 GiB 的实体 Cargo target，含 10,125 个当前跟踪条目；只读取证，未修改 mindcache |
| 28 | 精确计数 Docker 项目资源、`git diff --check`、`git status` 与任务文档完整性检查 | 最终交付前确认 | `containers=0 images=0 volumes=0`；diff 格式通过；六份 P 级文档齐全；工作树仍含前序迁移和用户既有改动，未提交或推送 |
