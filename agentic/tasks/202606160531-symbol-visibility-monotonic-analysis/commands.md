| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "symbolSafetyFilter|symbol-sort-key|icon-allow-overlap|text-allow-overlap|minSymbolZoom|district-label|building-label" web/app src pkg -S` | 核对符号层、标签层、LOD 与碰撞相关配置 | 失败；`src` 目录不存在，但输出了 `pkg` 与 `web/app` 中相关匹配 |
| 2 | `git status --short --branch` | 确认当前 feature worktree 状态 | 成功；当前在 `feat/graph-file-region-geometry` |
| 3 | `nl -ba 'web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts' | sed -n '150,180p'` | 查看 `symbolSafetyFilter` 实现 | 成功 |
| 4 | `nl -ba 'web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts' | sed -n '610,680p'` | 查看 `symbol` 与 `district-label` 层配置 | 成功 |
| 5 | `nl -ba 'web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts' | sed -n '570,606p'` | 查看 `building-label` 层配置 | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成任务目录时间戳 | 成功；`202606160531` |
| 7 | `mkdir -p agentic/tasks/202606160531-symbol-visibility-monotonic-analysis` | 创建轻量分析任务目录 | 成功 |
| 8 | `apply_patch` | 创建 Claude 审核 prompt，明确上下文、方案、风险与输出路径 | 成功 |
| 9 | `sed -n '1,260p' agentic/tasks/202606160531-symbol-visibility-monotonic-analysis/claude-review.md` | 读取 Claude 审核意见 | 成功 |
| 10 | `git status --short --branch` | 确认审核文件与任务目录状态 | 成功；任务目录尚未提交 |
| 11 | `git status --short --branch` | 提交前确认当前 worktree 仅有审核任务目录未提交 | 成功 |
| 12 | `find agentic/tasks/202606160531-symbol-visibility-monotonic-analysis -maxdepth 1 -type f -printf '%f\n' | sort` | 确认审核任务目录文件列表 | 成功 |
| 13 | `apply_patch` | 补记提交前检查命令 | 成功 |
