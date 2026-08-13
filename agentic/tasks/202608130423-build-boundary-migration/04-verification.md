# 验证记录

task-id：`202608130423-build-boundary-migration`

## 数据与路径

- `runtime/main/` 已迁至 `BUILD/projs/code-scalpel/`，约 16 GiB、2,798 个文件；原
  `projs/00-代码手术刀/data/code-scalpel/` 不再存在。
- `fixtures/seed-assets/` 已迁至 BUILD，约 15 GiB、505,610 个文件；原 seed assets 目录不再存在。
- `.next`、两个 `node_modules`、备份、生成素材、测试结果、TypeScript cache 和 scratchpad 的
  真实目标均位于 `BUILD/projs/code-scalpel/`。后续审计已移除 Aranya→BUILD 兼容链接；前端
  `npm run typecheck` 与镜像 once/watch 回归证明 BUILD-only 执行路径可用。
- 前端 `node_modules/` 与 `.next/` 最终都是 `build/frontend-workspace/` 内的实体目录；连续两次
  standalone production build 后，依赖顶层项数仍为 880，避免了外部依赖链接在第二次 build 被清空的路径别名问题。
- Joern 的仓库路径保留其已跟踪 `.gitignore` 占位；可变 cache 默认值指向 BUILD，不把跟踪文件
  误迁成生成物。

## 配置与负向检查

- `scripts/test-deployment-paths.sh` 通过：非标准 BUILD 根、其他项目根、Aranya 可写 bind、第三方
  宿主机路径、软链接逃逸和缺失 seed 均被拒绝；受控 BUILD 目录可按设计创建。
- 相关 Shell 脚本通过 `bash -n`，仓库差异通过 `git diff --check`。
- 主 Compose 全 profiles，以及 HA、drawv3、csui、test overlay、perf、doctmpl、studio、cody、
  frontend、edge、prod、cache 和 spike 变体均完成 `docker compose config` 路径审计。
- 所有可变 bind 解析到项目 BUILD 根；Aranya 中的源码/配置 bind 均为只读。

## Docker 最终状态

- Code Scalpel 容器：0；专属网络：0；已确认过时的镜像 tag：0。
- Docker daemon 当前 dangling image 总数为 0，也不存在带 Code Scalpel label 的 dangling image。
- 停止并删除了 24 个目标容器，精确删除 5 个过时镜像 tag 和 2 个遗留专属网络。
- 保留 12 个当前 Compose 仍引用或用于现行构建的 Code Scalpel 镜像。
- 未删除 Docker volume，未执行 `docker system/image/volume prune`，未清理无法安全归属到本项目的
  全局 Docker cache。
- CodeJym 的 5 个容器继续运行，健康检查通过；当前所有容器均无可写 bind 指向 Aranya。

## 工作台检查

`workspace-doctor.sh` 的 BUILD 路由和受管映射在原迁移时通过；后续审计将 Code Scalpel 收紧为
Aranya→BUILD 兼容链接为零，并以项目内 BUILD 工作区回归取代该验收项。
脚本整体仍返回一个与本任务无关的既有失败：根治理仓库要求
`handson-coding-practice/AGENTS.md`，而工作区当前实际目录已改名为 `codingpractice/`。本任务没有替用户
决定该改名是否定稿，因此未顺手修改该治理记录。
