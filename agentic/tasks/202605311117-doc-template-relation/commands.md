# 命令与工具记录

Task ID: 202605311117-doc-template-relation

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree add -b feat/doc-template-relation ../feat/doc-template-relation main` | 在仓库父目录建 feature worktree | 成功 |
| 2 | Explore 子代理 | 摸清文章↔模板关系实现（模型/API/seed/前端） | 成功，产出现状报告 |
| 3 | 读码：document.go / doc_creation.go / skill.go / seed_skills.go / DocSideModules.tsx / 各 page.tsx | 现状勘察 | 成功 |
| 4 | `which codex && codex --version` | 确认 codex CLI | codex-cli 0.135.0 |
| 5 | `codex exec -c approval_policy=never -c sandbox_mode=read-only "<brief>" < /dev/null`（后台） | 派 codex（gpt-5.5 xhigh）讨论议题 A schema + 议题 B 蒸馏 UX | 成功，exit 0，结论已 review 并并入设计 |
| 6 | `grep service_tier ~/.codex/config.toml` | 确认 codex fast 模式 | service_tier=fast（已全局） |
| 7 | 写 CONTEXT.md / ADR 0009 / 01 / 02 / 03 / 本文件 | 落盘设计交付 | 完成 |

> 实施阶段（S-1..S-9）的构建/测试/部署命令在 04-verification.md 与后续 commit 中续记。
