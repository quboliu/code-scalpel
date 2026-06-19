# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' AGENTS.md` / `sed -n '261,520p' AGENTS.md` | 读取仓库工程纪律 | 成功，确认需完整任务流程与中文交付 |
| 2 | `git status --short --branch` | 检查主工作区状态 | 成功，发现主工作区有无关改动，本任务不触碰 |
| 3 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print \| sort` | 查看任务模板 | 成功 |
| 4 | `sed -n ... agentic/tasks/202603100322-_template/*.md` | 阅读任务文档模板 | 成功 |
| 5 | `git worktree list` / `git branch --list 'feat/ua-cards-knowledge-native-adapter'` | 检查 worktree 与目标分支占用 | 成功，分支未占用 |
| 6 | `git worktree add -b feat/ua-cards-knowledge-native-adapter ../code-scalpel-feat-ua-cards-knowledge-native-adapter HEAD` | 创建独立工作区 | 成功，worktree 位于仓库父目录 |
| 7 | `rg --files \| rg 'cards(Ua\|Knowledge\|Graph)\|Cards.*Graph\|vitest\|package.json\|tsconfig\|testing.md\|tests/README'` | 定位 Cards lib、测试与配置 | 成功 |
| 8 | `sed -n ... cardsUaGraphTypes.ts/cardsUaGraphGuards.ts/cardsKnowledgeGraph.ts` | 阅读 UA 类型、guard 与现有 knowledge graph 实现 | 成功 |
| 9 | `sed -n '1,240p' docs/engineering/testing.md` | 阅读测试体系入口 | 成功 |
| 10 | `rg -n "CardsKnowledge\|cardsKnowledge\|applyCardsKnowledgeSelection\|buildCardsKnowledgeGraph\|cardsUa" web/app/src ...` | 搜索已有相关测试和调用 | 成功 |
| 11 | `sed -n ... ua-cards-graph-contracts.test.ts / ua-cards-knowledge-graph-prototype.test.tsx / cardsViewTypes.ts` | 阅读相关测试和 edge category 现状 | 成功 |
| 12 | `mkdir -p agentic/tasks/202606190330-ua-cards-knowledge-native-adapter` | 创建任务目录 | 成功 |
| 13 | `apply_patch` | 创建 01-05 与 commands.md 初稿，新增/修改 adapter 相关代码和测试 | 成功；首次误落到主工作区，随后用绝对路径补到独立 worktree |
| 14 | `npx vitest run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-edge-category-filters.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts` | 首次运行目标 Vitest | 失败：独立 worktree 未安装 `web/app/node_modules`，无法解析 `vitest/config` 与 `@vitejs/plugin-react` |
| 15 | `git status --short` / `git diff --name-status` | 检查主工作区误落改动与并发改动 | 成功，确认只撤回本任务误落文件，不碰其它 UI/CSS 改动 |
| 16 | `apply_patch` | 将本任务改动用绝对路径补到独立 worktree，并撤回主工作区误落的同一组改动 | 成功，主工作区恢复到原先两处无关改动 |
| 17 | `find . -maxdepth 3 \( -name package-lock.json -o -name pnpm-lock.yaml -o -name yarn.lock -o -name bun.lockb \) -print \| sort` | 确认前端包管理器和锁文件 | 成功，使用 `web/app/package-lock.json` |
| 18 | `npm ci` | 安装独立 worktree 的前端依赖 | 成功，安装 1349 个 packages；npm audit 报 31 个既有漏洞 |
| 19 | `npx vitest run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-edge-category-filters.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts` | 运行目标 Vitest | 成功，3 个测试文件、17 个测试通过 |
| 20 | `npx tsc --noEmit` | TypeScript 编译检查 | 成功，退出码 0 |
| 21 | `npx vitest run src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx` | 运行既有 Knowledge prototype 回归 | 成功，1 个测试文件、4 个测试通过 |
| 22 | `git status --short` / `git diff --name-only` / `git ls-files --others --exclude-standard` | 检查提交范围 | 成功，确认只包含任务文档、Cards lib adapter 与对应测试 |
| 23 | `git diff --check` | 检查空白错误 | 成功，无输出 |
| 24 | `git status --short` / `git diff --check` / `git diff --name-only && git ls-files --others --exclude-standard` | 提交前最终范围和空白检查 | 成功，无 UI 热点文件、CSS 或部署脚本；空白检查无输出 |
| 25 | `git commit -m "feat(cards): 支持 UA 原生 knowledge adapter"` | 在独立 worktree 提交 adapter 切片 | 成功，commit `7a2c62a5` |
| 26 | `multi_agent_v1.wait_agent/send_input/close_agent` | 主线接收子代理最终结果并关闭 agent | 成功；确认成果在独立 worktree commit `7a2c62a5` |
| 27 | `git -C ../code-scalpel-feat-ua-cards-knowledge-native-adapter status/show` | 主线审查 worktree commit 状态与文件范围 | 成功，worktree 干净，commit 范围符合 adapter 切片 |
| 28 | `git cherry-pick 7a2c62a5c96fb37e8c80f5e7c149581035af7fa1` | 将 adapter commit 接收到 main | 成功，生成主线 commit `b4b486d1` |
| 29 | `npx vitest run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-edge-category-filters.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts src/__tests__/codesets/ua-cards-knowledge-graph-prototype.test.tsx` | 主线接收后复跑 adapter 与 Knowledge 回归 | 成功；4 个文件 / 21 个测试通过 |
| 30 | `npx tsc --noEmit` | 主线接收后 TypeScript 检查 | 成功 |
| 31 | `npm run lint` | 主线接收后 lint | 成功；仅仓库既有 warning |
