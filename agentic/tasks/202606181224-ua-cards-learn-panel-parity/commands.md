# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606181224` |
| 2 | `sed -n ...LearnPanel.tsx` / `sed -n ...CardsLearnPanel.tsx` / `sed -n ...useCardsTour.ts` / `rg ...tour...` | 对比 UA 原生 LearnPanel 与本地实现 | 成功 |
| 3 | `rg -n "learnPanel|tour..." ...` / `sed -n ...locales.ts` / `sed -n ...cards.module.css` / `sed -n ...ua-cards-tour-highlight.test.tsx` | 阅读 locale、CSS 和现有 tour 测试 | 成功 |
| 4 | `sed -n ...CardsSidebar.tsx` / `sed -n ...ua-cards-model.test.ts` / `rg ...CardsLearnPanel...` | 确认侧边栏 reveal 通道和测试模式 | 成功 |
| 5 | `node -e "..."` | 检查 `react-markdown` 是否已是前端依赖 | 成功，已存在 |
| 6 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 7 | `apply_patch` | 新增 tour step 派生工具和 LearnPanel parity 测试 | 成功 |
| 8 | `apply_patch` | 补充 locale 字段，升级 `useCardsTour` 最后一步结束语义，更新旧测试 | 成功 |
| 9 | `apply_patch` | 重写 LearnPanel 为 UA 三态结构并接入 Sidebar / GraphView | 成功 |
| 10 | `apply_patch` | 补充 LearnPanel active step、lesson、references、dots CSS | 成功 |
| 11 | `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx src/__tests__/codesets/ua-cards-tour-highlight.test.tsx` | 运行 LearnPanel 与 tour 测试 | 失败，测试使用了当前环境未加载的 jest-dom matcher |
| 12 | `apply_patch` | 将测试断言改为普通 `textContent` / truthy，不依赖 jest-dom matcher | 成功 |
| 13 | `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx src/__tests__/codesets/ua-cards-tour-highlight.test.tsx` | 重跑 LearnPanel 与 tour 测试 | 失败，测试点击同名文本命中多个元素 |
| 14 | `npx tsc --noEmit` | TypeScript 类型检查 | 成功 |
| 15 | `apply_patch` | 将测试点击目标改为明确的 reference pill | 成功 |
| 16 | `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx src/__tests__/codesets/ua-cards-tour-highlight.test.tsx` | 重跑 LearnPanel 与 tour 测试 | 成功，2 个测试文件、3 个用例通过 |
| 17 | `npx tsc --noEmit` | TypeScript 类型检查 | 成功 |
| 18 | `npm run build` | 前端生产构建 | 成功，存在仓库既有 ESLint warning |
| 19 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 重建并部署 3000 frontend | 成功，容器已启动 |
| 20 | `docker compose -f deployments/docker-compose.yml ps frontend` | 检查 frontend 容器状态 | 成功，服务 `Up` 且监听 3000 |
| 21 | `curl -I --max-time 10 .../graph?view=cards` | 检查 Cards 路由 HTTP 状态 | 成功，`HTTP/1.1 200 OK` |
| 22 | `node - <<'NODE' ...` | Puppeteer 症状级验证 LearnPanel | 成功，未开始 8 步、active 8 dots/4 refs、最后一步 Finish、引用组件 reveal，console error 为 0 |
| 23 | `view_image /tmp/ua-cards-learn-panel-parity.png` | 查看验证截图 | 成功，截图显示最后一步导览、引用组件和完成按钮 |
