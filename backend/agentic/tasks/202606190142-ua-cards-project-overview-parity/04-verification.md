# 04 验证记录 —— UA Cards ProjectOverview 文件类别对齐

## 待执行验证

- 目标测试：`npx vitest run src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx`
- 前端 lint：`npm run lint`
- TypeScript：`npx tsc --noEmit`

## 实际结果

有效验证均在独立 worktree `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-ua-cards-project-overview-parity/web/app` 内执行。

| 验证项 | 结果 |
| --- | --- |
| `npx vitest run src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx` | 通过，1 个测试文件、5 个测试通过 |
| `npm run lint` | 通过；输出仓库既有 React hooks / a11y / img warning，本次未扩大修复 |
| `npx tsc --noEmit` | 通过，无输出 |
| `npm run build` | 通过；输出仓库既有 lint warning，本次未扩大修复 |

## 主线接收前复核

- 已 rebase 到最新 `main`，无冲突。
- 目标测试、lint、TypeScript 与生产构建均在 rebase 后重跑通过。
- 改动范围仍限定在 ProjectOverview panel、目标测试与本任务文档，未修改 `CardsGraphView` / `CardsSidebar` / 数据模型。
- 合并主线后复验：`npx vitest run src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx` 通过，5 个测试通过；`npm run lint` 成功退出，仅有仓库既有 warning；`npx tsc --noEmit` 成功；`npm run build` 成功。
- 部署验证：`scripts/deploy-frontend-cached.sh` 成功，前端容器 `codescalpel-frontend` 已重新创建并启动，部署到 `http://192.168.67.3:3000`。
- 症状级验证：使用 `frontend-verify` harness 打真实 3000 页面，打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` 后，`ua-cards-dashboard-shell` 尺寸为 `1500x920`，`ua-cards-file-category-breakdown` 可见，文件类别文本顺序为“代码、配置、文档、基础设施”，对应节点色变量为 `--color-node-function`、`--color-node-config`、`--color-node-document`、`--color-node-endpoint`，console error 为 0。截图保存到 `/tmp/ua-cards-project-overview-parity.png`。
- 验证过程说明：第一次真实页面验证误等 `ua-cards-info-panel`，但概览态实际渲染 ProjectOverview 面板，不使用该 test id；诊断脚本确认页面与 `ua-cards-file-category-breakdown` 正常后，使用正确选择器复验通过。

## 过程说明

新 worktree 初始没有 `web/app/node_modules`，首次执行目标测试、lint、typecheck 分别因缺少 `vitest/config`、`next`、TypeScript 编译器失败。随后执行 `npm ci` 按锁文件安装依赖，再重跑验证。

曾出现一次无效验证：由于 `apply_patch` 不支持指定 workdir，早期补丁误落主工作区，worktree 当时仍是 baseline，目标测试只显示 3 个测试通过。发现测试数不符合新增用例后，重新只在 worktree 内应用 patch，并以最终 5 个测试通过为准。
