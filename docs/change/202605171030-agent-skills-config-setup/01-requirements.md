# 需求分析：Agent Skills 仓库级配置（S 级一段式）

- Task ID: 202605171030-agent-skills-config-setup
- 日期: 2026-05-17
- 级别: S 级（配置型微任务，仅出 01 + 05）

通过 `/setup-matt-pocock-skills` skill 为本仓库写入 Matt Pocock 系列工程 skills 所需的三份配置档（issue tracker / triage labels / domain docs），并在 `CLAUDE.md` 末尾补一段 `## Agent skills` 索引，让后续技能能正确读到本仓库的约定。

变更范围：

- 新增 `docs/agents/{issue-tracker,triage-labels,domain}.md`
- 修改 `CLAUDE.md` 末尾追加 "## Agent skills" 段落

无代码改动，无配置破坏，无回滚预案需要——`git revert` 即可。
