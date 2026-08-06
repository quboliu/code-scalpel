# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree add -b feat/ua-cards-search-command-sources ../code-scalpel-ua-cards-search-command-sources HEAD` | 创建独立 worktree 与分支 | 成功 |
| 2 | `git status --short --branch` | 检查 worktree 状态 | 成功，分支干净 |
| 3 | `rg --files ...` / `sed -n ...` | 定位并阅读 search、domain、command、GraphView、测试现状 | 成功 |
| 4 | `sed -n agentic/tasks/202606192246-ua-cards-search-command-sources/...` | 中断恢复后检查早前 task 文档是否存在 | 失败，文件不存在，需重新创建 |
| 5 | `date +%Y%m%d%H%M` | 重新生成 task-id 时间前缀 | 成功，输出 `202606192254` |
| 6 | `rg --files agentic/tasks | rg '202606192246|20260619.*search|_template'` | 检查是否已有同类 task 文档 | 成功，未发现本 worker task 目录 |
| 7 | `mkdir -p agentic/tasks/202606192254-ua-cards-search-command-sources` | 创建本 worker task 文档目录 | 成功 |
| 8 | `apply_patch` | 新增 01/02/03/commands 文档 | 成功 |
| 9 | `git status --short --branch` | 检查 worktree patch 是否落盘 | 失败暴露：`apply_patch` 默认落到主仓库 cwd，worktree 仍干净 |
| 10 | `git status --short --branch`（主仓库） | 确认误落主仓库的 patch 与并行改动 | 成功，识别到误落文件和其他 worker 改动混在主仓库 |
| 11 | `apply_patch`（显式 `../code-scalpel-ua-cards-search-command-sources/...` 路径） | 将文档改动应用到独立 worktree | 成功 |
| 12 | `git status --short --branch` / `git diff --stat` / `git diff --name-only` | 主线接管后审查本 worker 未提交改动范围 | 成功；确认只涉及 Search / Command / GraphView wiring / 测试 / 本 task 文档，另有未跟踪 `node_modules` 软链接不纳入提交 |
| 13 | `sed -n ...` / `git diff ...` | 审查 task 文档、command registry、GraphView、domain search 与测试 diff | 成功 |
| 14 | `npm test -- ua-cards-domain-search.test.ts ua-cards-knowledge-search.test.ts ua-cards-search-mode.test.ts ua-cards-command-registry.test.tsx` | 验证 Search / Command focused suite | 成功；4 个测试文件、13 个用例通过 |
| 15 | `apply_patch` | 补充 04 验证、05 交付与 commands 记录 | 成功 |
