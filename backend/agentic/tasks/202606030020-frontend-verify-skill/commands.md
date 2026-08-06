# commands

task: 202606030020-frontend-verify-skill

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 查 .claude / .agents / sync-agentic 约定 | 确认 dev skill canonical 路径 | .agents/skills + symlink 投射 |
| 2 | 写 .agents/skills/frontend-verify/{verify.cjs,SKILL.md} | 新建 skill | done |
| 3 | chmod +x verify.cjs | 可执行 | done |
| 4 | dogfood CLI: verify.cjs shot /workbench/draw | 自测 | SHOT_SAVED 0 error exit 0 |
| 5 | dogfood 库: withPage+measure+clickText | 自测 | aside{260,847,8,65} 命中 0 error |
| 6 | sync.py --dry-run / apply | 投射 symlink | 2 skill 0 冲突 |
| 7 | git add/commit/push | 落库 | 见下 |
