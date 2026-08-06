# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认当前分支和工作区状态 | 成功，位于 `main`，初始工作区干净 |
| 2 | `date +%Y%m%d%H%M` | 获取 task-id 时间前缀 | 成功，得到 `202606182305` |
| 3 | `rg -n "diff|changedFiles|changed files|artifact|patch|commit|compare|pull request|pr " internal pkg web/app/src server cmd` | 初步排查是否已有真实 diff 数据来源 | 失败，`server` 目录不存在；其余输出显示暂无 Cards 专用真实 diff endpoint |
| 4 | `rg -n "projects/.*/graph|graph/map/geojson|files/content|content" web/app/src/lib web/app/src/app internal pkg` | 继续排查图谱和文件内容 API | 成功，确认当前 diff overlay 主要在前端 Cards 模型上计算 |
| 5 | `mkdir -p agentic/tasks/202606182305-ua-cards-diff-input-source` | 创建任务目录 | 成功 |
| 6 | `npm run test -- ua-cards-diff-overlay.test.ts ua-cards-diff-source-toggle.test.tsx` | 跑 diff parser 与输入控件测试 | 成功，2 个测试文件、8 个用例通过 |
| 7 | `npx tsc --noEmit` | 前端类型检查 | 成功 |
| 8 | `npm run lint` | 前端 lint | 成功，仅有仓库既有 warning |
| 9 | `npm run build` | 前端生产构建 | 成功 |
| 10 | `scripts/deploy-frontend-cached.sh` | 构建并部署最新前端到 3000 | 成功，`codescalpel-frontend` 已重建并启动 |
| 11 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 按规则读取前端验证 skill | 成功 |
| 12 | `node <<'NODE' ...` | 真实页面验证输入、应用、图例、清空和 console error | 成功，console error 为 0 |
| 13 | `node <<'NODE' ...` | 真实页面截取应用态截图 | 成功，截图写入 `/tmp/ua-cards-diff-source-applied.png`，console error 为 0 |
