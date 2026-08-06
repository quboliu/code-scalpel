# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认当前分支与工作区 | 成功，位于 `main`，工作区干净 |
| 2 | `sed -n ... UA App.tsx / GraphView.tsx / store.ts / locales` | 阅读 UA detail level 参考实现 | 成功 |
| 3 | `rg -n "detailLevel|Detail|detail|medium|onFitView|fitCurrentView|nodeKinds" ...` | 排查 Cards 当前 detail 与 filter 逻辑 | 成功，确认 `Detail: Medium` 只是 fit view |
| 4 | `sed -n ... useCardsFilters.ts / cardsVisibleGraph.ts` | 阅读过滤状态与可见性路径 | 成功 |
| 5 | `mkdir -p agentic/tasks/202606182339-ua-cards-detail-level-parity` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 新增 detail level 纯函数、Header / Mobile 控件、locale、测试 | 成功 |
| 7 | `npm run test -- ua-cards-detail-level.test.tsx ua-cards-mobile-controls.test.tsx` | 跑细节层级与移动控件单测 | 成功，2 个测试文件，4 个测试 |
| 8 | `npx tsc --noEmit` | TypeScript 类型检查 | 成功 |
| 9 | `npm run lint` | 前端 lint | 成功，仅有既有 warning |
| 10 | `npm run build` | 前端生产构建 | 成功 |
| 11 | `scripts/deploy-frontend-cached.sh` | 部署前端到 3000 | 成功，前端容器已重建启动 |
| 12 | `node <<'NODE' ... frontend-verify ...` | 桌面真实页面验证三档 detail 初版 | 失败：按钮 active 能切换，但 overview DOM 节点数不变；进入 package 后发现 package 档为空图、symbol 档未展开符号 |
| 13 | `sed -n ... frontend-verify/SKILL.md / verify.cjs` | 阅读前端真实验证 skill 与 harness | 成功 |
| 14 | `node <<'NODE' ... frontend-verify ...` | 定位 Cards 切片层级行为 | 成功，确认第一次点击为 layer，第二次点击才进入 package 详情 |
| 15 | `rg -n ... reference/项目参考/Understand-Anything ...` | 对照 UA detail level 原生实现 | 成功，确认 UA 是 `file / class` 两档并在拓扑构建处切换可见节点 |
| 16 | `apply_patch` | 将 Cards detail 改为 File / Symbol 两档，并让 Symbol 层级使用 package 详情有效展开文件集合 | 成功 |
| 17 | `npm run test -- ua-cards-detail-level.test.tsx ua-cards-mobile-controls.test.tsx` | 跑修正后的细节层级与移动控件单测 | 成功，2 个测试文件，5 个测试 |
| 18 | `npx tsc --noEmit` | 修正后 TypeScript 类型检查 | 成功 |
| 19 | `npm run lint` | 修正后前端 lint | 成功，仅有既有 warning |
| 20 | `npm run build` | 修正后前端生产构建 | 成功 |
| 21 | `scripts/deploy-frontend-cached.sh` | 修正后部署前端到 3000 | 成功，前端容器已重建启动 |
| 22 | `node <<'NODE' ... frontend-verify ...` | 桌面真实页面验证 File / Symbol 层级 | 成功，File 13 节点 / 12 边，Symbol 21 节点 / 26 边，console error 0 |
| 23 | `CS_VIEWPORT=390x844 node <<'NODE' ... frontend-verify ...` | 移动端真实页面验证 Drawer 细节层级 | 成功，默认 File，两档可见，console error 0 |
| 24 | `apply_patch` | 更新任务需求、现状、设计、验证、交付与命令记录 | 成功 |
| 25 | `rg -n ... agentic/tasks/202606182339-ua-cards-detail-level-parity ...` | 检查任务文档和源码中是否残留旧三档文案 | 成功，发现并修正旧验收文案和 UA 参考路径 |
| 26 | `apply_patch` | 删除未使用的 package detail locale 字段 | 成功 |
| 27 | `npm run test -- ua-cards-detail-level.test.tsx ua-cards-mobile-controls.test.tsx` | locale 清理后重跑目标单测 | 成功，2 个测试文件，5 个测试 |
| 28 | `npx tsc --noEmit` | locale 清理后重跑类型检查 | 成功 |
| 29 | `npm run build` | locale 清理后重跑生产构建 | 成功 |
| 30 | `scripts/deploy-frontend-cached.sh` | locale 清理后重新部署前端到 3000 | 成功，前端容器已重建启动 |
| 31 | `node <<'NODE' ... frontend-verify ...` | 最终部署后桌面轻量 live 验证 | 成功，File 13 节点，Symbol 21 节点，package 按钮不存在，console error 0 |
| 32 | `git status --short --branch` / `git diff --check` / `git diff --stat` | 提交前检查工作区、空白和变更范围 | 成功，工作区只包含本任务改动，空白检查通过 |
| 33 | `git add ...` / `git diff --cached --check` / `git diff --cached --stat` | stage 本任务文件并检查缓存区 | 成功，缓存区空白检查通过 |
