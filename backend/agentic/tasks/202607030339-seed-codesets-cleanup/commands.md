# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `du -sh seed-assets/codesets/<8 dirs>` | 统计新增候选目录体积 | 已执行 |
| 2 | `find ... node_modules/target/build/...` | 查找大容量运行产物候选 | 已执行 |
| 3 | `multi_agent_v1.spawn_agent` | 并行派 subagent 审查 8 个目录 | 已派出 2 个 |
| 4 | `multi_agent_v1.wait_agent` | 收集两个 subagent 的只读审查结果 | 已完成 |
| 5 | `rm -rf -- <explicit safe generated paths>` | 删除明确安全的构建产物、缓存、运行数据、coverage、打包输出 | 成功；删除约 14G |
| 6 | `find ... -delete` | 初次尝试删除小生成文件 | 失败；`-delete` 与 `-prune` 冲突，未执行小文件删除 |
| 7 | `find ... -exec rm -f -- {} +` | 删除 `.DS_Store`、`.swp` 等小生成文件，避开 `.git` | 成功 |
| 8 | `find ... -exec rm -rf -- {} +` | 删除 `__pycache__` | 成功 |
| 9 | `du -sch seed-assets/codesets/<8 dirs>` | 验证清理后总体积 | `4.7G total` |
| 10 | `git status --short --branch` | 验证 Git 状态 | 仅任务文档未提交；seed 项目内容仍被忽略 |
