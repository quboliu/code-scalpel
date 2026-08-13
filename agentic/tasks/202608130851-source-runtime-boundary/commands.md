# 命令与工具记录

task-id：`202608130851-source-runtime-boundary`

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `find`、`du`、Git 根扫描 | 识别 BUILD 中的源码副本 | 发现约 15 GiB、37 个 Git 根 |
| 2 | `git status`、`rg`、规则读取 | 确认已有改动、调用点与任务纪律 | 五份 Compose 和路径门需修改 |
| 3 | Docker/进程只读查询 | 确认迁移前使用状态 | Code Scalpel 容器为 0 |
| 4 | `mv`（BUILD→Aranya） | 按最初“所有 Git 仓库均为源码”的理解原子迁移 | 完成；随后被用户明确纠正 |
| 5 | `mv`（Aranya→BUILD） | 按“测试仓库属于测试数据”澄清立即原子移回 | 通过；inode 不变，505,610 个文件、37 个 Git 根 |
| 6 | `apply_patch` | 恢复 BUILD 默认路径并补充仓库型测试 fixture 例外 | 已应用 |
| 7 | `bash -n`、`scripts/test-deployment-paths.sh`、路径/数量核验 | 验证配置、边界和数据完整性 | 通过 |
| 8 | `docker stop`（五个精确 CodeJym 容器 ID） | 按用户要求关闭 CodeJym | 运行中数量为 0；未删 volume/数据/镜像 |
| 9 | `unlink` + 同盘 `mv`（fixture 内精确 `pg_wal`） | 消除指向旧 Aranya 的失效链接并保留 WAL 数据 | 2 个文件、33 MiB 原样进入实体 `pgdata/pg_wal/` |
