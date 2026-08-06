# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认当前分支与工作区状态 | 成功，位于 `main`，工作区干净 |
| 2 | `find . -maxdepth 4 -type l -ls` | 确认 UA 参考软链接 | 成功，定位 `agentic/references/understand-anything -> /home/quboliu/WorkSpace/Test/Understand-Anything`；遇到 `deployments/.data/postgres` 权限拒绝但不影响结论 |
| 3 | `sed -n ... 06-ua-parity-matrix.md` | 阅读 UA 对标矩阵 | 成功，确认 mobile shell 仍是未完全对齐项 |
| 4 | `sed -n ... MobileLayout.tsx / MobileDrawer.tsx / MobileBottomNav.tsx` | 阅读 UA 移动端源码 | 成功 |
| 5 | `sed -n ... CardsMobileDashboardShell.tsx` | 阅读当前 Cards 移动端 shell | 成功 |
| 6 | `mkdir -p agentic/tasks/202606182317-ua-cards-mobile-drawer-parity` | 创建任务目录 | 成功 |
| 7 | `npm run test -- ua-cards-mobile-controls.test.tsx` | 跑移动 controls 组件测试 | 成功 |
| 8 | `npx tsc --noEmit` | 前端类型检查 | 成功 |
| 9 | `npm run lint` | 前端 lint | 成功，仅有仓库既有 warning |
| 10 | `npm run build` | 前端生产构建 | 成功 |
| 11 | `scripts/deploy-frontend-cached.sh` | 部署最新前端到 3000 | 成功，`codescalpel-frontend` 已重建并启动 |
| 12 | `CS_VIEWPORT=390x844 node <<'NODE' ...` | 移动端真实页面初次验证 drawer 分区、差异来源和路径入口 | 成功执行但验证逻辑不严谨，路径 modal 判断被 drawer 文本误导 |
| 13 | `apply_patch` | 将路径/帮助入口的 drawer 关闭责任上移到 `CardsGraphView` | 成功 |
| 14 | `npm run test -- ua-cards-mobile-controls.test.tsx` | 回归移动 controls 测试 | 成功 |
| 15 | `npx tsc --noEmit` | 回归类型检查 | 成功 |
| 16 | `npm run lint` | 回归 lint | 成功，仅有仓库既有 warning |
| 17 | `npm run build` | 回归生产构建 | 成功 |
| 18 | `scripts/deploy-frontend-cached.sh` | 重新部署父层关闭 drawer 修复 | 成功 |
| 19 | `CS_VIEWPORT=390x844 node <<'NODE' ...` | 严格移动端验证，先关差异来源弹层再点路径 | 失败，Esc 关闭了整个 drawer，导致路径按钮不可点击 |
| 20 | `CS_VIEWPORT=390x844 node <<'NODE' ...` | 严格移动端验证，关闭后重新打开 drawer 再点路径 | 成功，drawer 关闭、Path modal 出现、console error 为 0 |
