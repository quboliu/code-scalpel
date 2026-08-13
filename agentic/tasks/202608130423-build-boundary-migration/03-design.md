# 迁移设计、风险与回滚

task-id：`202608130423-build-boundary-migration`

## 目标布局

```text
/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/
├── runtime/main/             # 正式栈 bind mount
├── runtime/<verify-stack>/   # 持久化隔离栈
├── fixtures/seed-assets/     # bootstrap 与测试素材
├── build/frontend-workspace/ # 前端镜像源码、node_modules 与 Next.js 输出
├── deps/...                  # 其它本机依赖树
├── cache/joern/              # Joern CLI 构建缓存
├── generated/...             # 本机生成的公开素材副本
├── test-results/frontend/    # Playwright 等结果
├── backups/                  # PG/MinIO 本地备份
└── tmp/                      # Compose 审计和运维临时目录
```

## 路径硬门

- 源码类路径继续限定在 `CS_WORKSPACE_ROOT`。
- 数据、fixtures、cache、backup 和临时产物限定在 `CS_PROJECT_BUILD_ROOT`。
- `CS_BUILD_ROOT` 默认 `/home/muxunting/WorkSpace/BUILD`，项目根默认
  `$CS_BUILD_ROOT/projs/code-scalpel`；两者均先 `realpath -m`，项目根不得逃出 BUILD 根。
- Compose 审计允许源码路径位于 workspace、可变状态路径位于项目 BUILD 根，并拒绝第三处
  宿主机路径与软链接逃逸。

## 执行顺序

1. 落地 BUILD 规则和 Code Scalpel 新路径配置。
2. 用精确 Compose project/file 停止 `code-scalpel`、`frontend`、`dev`，不带 `-v`。
3. 在同一文件系统内移动数据与生成物；迁移后核对大小、文件数、权限及真实路径。
4. 只删除已确认不再由当前 Compose 引用的 Code Scalpel 镜像 tag/ID 和闲置专属网络。
5. 运行 Shell 语法、路径负向测试、Compose config 审计、Git diff 与空间边界检查；服务保持停止，
   不为验证而重新部署。

## 后续收紧：前端本地执行

容器路径审计后，Aranya→BUILD 兼容软链接被明确禁止。为保留 `npm run ...` 和根 Make 的稳定
Interface，本地执行改为：

1. 将 `frontend/` 权威源码增量镜像到 `build/frontend-workspace/`，排除 secret 和生成物。
2. `node_modules/` 和 Next 输出 `.next/` 都是镜像工作区内的实体目录；不用依赖链接，
   避免 standalone 复制/清理生命周期与外部依赖树发生路径别名。
3. 一次性命令先同步再执行；dev/watch 用文件系统事件驱动增量同步，不定时轮询。
4. OpenAPI 漂移和 Studio 改动仍以原 Git 工作树判断；`gen:api` 是显式回写权威源码的例外。

## 风险

- root-owned 数据移动后权限或目录层级错误，导致下次启动数据库失败。
- Compose 的变量默认值漏改，直接调用 Compose 时又在 Aranya 生成旧数据目录。
- 镜像归属判断错误，误删其他项目可复用镜像。
- 备份工具若解引用软链接，仍可能把 BUILD 数据重新打进 Aranya 备份。

## 控制措施

- 停栈前记录容器、镜像和 bind mount；停栈后确认无目标容器再移动。
- 使用原子目录移动，不复制后删除；保留数据内容和 owner/mode。
- 以当前 Compose 解析出的 image 列表为保留集合，清理使用精确 tag/ID，不运行 prune。
- 迁移后运行负向路径测试，明确验证所有持久化 mount 都在 BUILD。
- 工作台规则明确禁止备份时使用 `-L`/`--copy-links`。

## 回滚

在尚未重启新栈前，回滚可通过停止所有 Code Scalpel 容器后，把
`BUILD/projs/code-scalpel/runtime/main` 与 `fixtures/seed-assets` 原子移动回原路径，并恢复本任务
的 Git diff。镜像删除不会影响持久数据；需要时可由 Dockerfile/Compose 重新构建。由于本轮不删
volume、不重置数据库、不修改数据内容，数据层回滚不依赖逻辑恢复。
