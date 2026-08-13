# 需求分析

task-id：`202608130851-source-runtime-boundary`

## 背景与目标

用户明确规定：Aranya 是唯一权威开发源码与文档位置；BUILD 是唯一构建、依赖、缓存、测试、
部署和运行时状态位置。两边不得用兼容软链接，也不得把开发源码副本或 Git worktree 放进 BUILD。

用户随后进一步澄清：Code Scalpel 的 seed 代码仓库属于**测试仓库/测试语料**，不是权威开发
源码，因此必须留在 BUILD。本任务据此固定用途优先的分类，并撤销一次短暂的误迁移。

## 用户故事与验收

- 备份 Aranya 时不包含约 15 GiB 的可重建测试仓库语料。
- 部署 Code Scalpel 时，seed 测试语料从 BUILD 只读挂载，可变状态也不回写 Aranya。
- BUILD 中的仓库型 fixture 明确不承担开发源码权威，不得在其中开发或创建 worktree。
- 路径硬门拒绝 seed 路径越出 Code Scalpel BUILD 边界，也拒绝任何 Aranya 可写 bind。

## 非目标

- 不启动 Code Scalpel 服务，不改数据库内容，不清理 Docker volume。
- 不把 node_modules、镜像层或编译产物迁回 Aranya。

## 风险与约束

这是部署路径变更（P 级）。移动前必须确认 Code Scalpel 容器为 0、目标不存在、源目录完整；
使用同盘精确移动，不复制后删除。最终 BUILD 路径是唯一测试语料位置。
