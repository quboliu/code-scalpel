# 验证记录

## 验证计划

- 运行目标单测，覆盖 InfoPanel 和 RelationshipPanel 的分组行为。
- 运行必要 lint/typecheck，确认 TypeScript 和格式规则没有由本切片引入的新失败。
- 检查 `git diff`，确认没有修改 `CardsGraphView`，也没有碰主仓库用户改动。

## 实际结果

- `npm ci`：成功。安装前端依赖时 npm 报出既有 deprecated package 提示与 31 个 audit vulnerability（1 low、12 moderate、18 high），本任务未处理依赖升级。
- `npm test -- ua-cards-selection-info-panel.test.tsx`：成功。1 个测试文件通过，4 个测试通过。
- `npm run lint`：成功退出。输出多处仓库既有 `react-hooks/exhaustive-deps`、`@next/next/no-img-element`、`jsx-a11y/role-has-required-aria-props` 警告，未出现本次改动文件的错误。
- `npx tsc --noEmit`：成功，无输出。
- `git diff --check`：成功，无空白错误。
- 主线接收前复核：rebase 到最新 `main` 成功；审查时发现新增组头样式含非零 `letter-spacing`，已改为 `0` 以符合本项目 UI 约束。
- 修正后复验：`npm test -- ua-cards-selection-info-panel.test.tsx` 通过，4 个测试通过；`npm run lint` 成功退出，仅有仓库既有 warning；`npx tsc --noEmit` 成功；`git diff --check` 成功。
- 合并主线后复验：`npm test -- ua-cards-selection-info-panel.test.tsx` 通过，4 个测试通过；`npm run lint` 成功退出，仅有仓库既有 warning；`npm run build` 成功；`npx tsc --noEmit` 串行重跑成功。
- 说明：主线验证中曾将 `npx tsc --noEmit` 与 `npm run build` 并行执行，`tsc` 读到 `.next/types` 的半生成状态并报缺失文件；等待 build 完成后串行重跑通过，因此不判定为本切片代码错误。
- 部署验证：`scripts/deploy-frontend-cached.sh` 成功，前端容器 `codescalpel-frontend` 已重新创建并启动，部署到 `http://192.168.67.3:3000`。
- 症状级验证：使用 `frontend-verify` harness 打真实 3000 页面，打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`，搜索 `Analyze` 并选中结果后，Cards shell 尺寸为 `1500x920`，关系面板可见，关系分组数为 1，关系行数为 3，console error 为 0。截图保存到 `/tmp/ua-cards-nodeinfo-relationship-group.png`。
- 验证失误说明：第一次 frontend-verify 使用了不带 `/api/v1` 的 `CS_API_URL`，登录接口返回 404；修正为 `http://localhost:8080/api/v1` 后通过。

## 范围复核

- 未修改 `CardsGraphView`。
- 主仓库曾因 `apply_patch` 默认 cwd 误落本任务补丁，涉及 `CardsRelationshipPanel.tsx`、`cards.module.css`、`ua-cards-selection-info-panel.test.tsx` 和本任务文档目录。发现后已用同一临时 patch 反向撤回本任务三处代码改动，并删除误落的本任务文档目录；补充约束到达后不再写主工作区。
- 当前本任务改动只保留在独立 worktree。
- 本切片只触及 Cards relationship panel、样式、目标测试和任务文档。
- 主线接收时发现其他子任务曾误落未跟踪文件到主工作区。已先比较/备份并移动到 `/tmp/code-scalpel-main-spillover-202606190142`，避免污染本切片验证；两个历史无关脏文件保持未触碰。
