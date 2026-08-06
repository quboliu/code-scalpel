# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 输出 `202606180947` |
| 2 | `sed -n '180,230p' .../MobileLayout.tsx` | 阅读 UA 移动端源码查看器逻辑 | 成功 |
| 3 | `sed -n '1,220p' .../CardsCodeViewer.tsx` | 阅读本地 CardsCodeViewer | 成功 |
| 4 | `rg -n "codeViewerDock|codeViewerBackdrop|codeViewerModal|presentation=|openCodeViewer|codeViewerSelection" .../cards` | 搜索本地源码查看器接入点 | 成功 |
| 5 | `sed -n '2768,2820p' .../cards.module.css` | 阅读源码查看器 dock/modal 样式 | 成功 |
| 6 | `apply_patch` | 修改移动端源码查看器显示分支并补移动端 modal CSS | 成功 |
| 7 | `npx tsc --noEmit` | TypeScript 检查 | 通过 |
| 8 | `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx` | Cards dashboard shell 回归测试 | 通过，2 个用例通过 |
| 9 | `npm run build` | 前端 production build | 通过 |
| 10 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 部署 frontend 到 3000 | 通过 |
| 11 | `docker compose -f deployments/docker-compose.yml ps frontend` | 检查 frontend 容器状态 | 运行中 |
| 12 | `curl -fsS -o /dev/null -w '%{http_code}\n' .../graph?view=cards` | 检查 Cards 路由 HTTP 状态 | 返回 `200` |
| 13 | `sed -n '1,180p' .../CardsFilesPanel.tsx` | 阅读文件面板双击打开源码逻辑 | 成功 |
| 14 | `frontend-verify` | 移动端 viewport 从 Files tab 双击文件并验证源码 viewer | 通过，modal/backdrop 存在，dock 不存在，console error 为 0 |
| 15 | `view_image /tmp/ua-cards-mobile-code-viewer-modal.png` | 查看移动端源码 modal 截图 | 视觉确认通过 |
