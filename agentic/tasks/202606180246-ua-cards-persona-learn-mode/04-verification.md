# 04 验证记录

## 静态检查

- `git diff --check`
  - 结果：通过。

## 前端单测

- `npm run test -- ua-cards-model geojson-api`
  - 工作目录：`web/app`
  - 结果：通过，2 个测试文件、2 个测试通过。

## 前端构建

- `NEXT_TELEMETRY_DISABLED=1 npm run build`
  - 工作目录：`web/app`
  - 结果：通过。
  - 备注：仅有仓库既有 lint warning，未出现本任务新增阻塞错误。

## Docker 部署

- `docker compose -f deployments/docker-compose.yml build frontend`
  - 结果：通过，生成 `code-scalpel:latest`。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
  - 结果：通过，`codescalpel-frontend` 已重建并启动。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：HTTP 200。

## 真实浏览器验证

使用 `frontend-verify` Puppeteer harness 访问真实部署的 `http://192.168.67.3:3000`。

验证路径：

1. 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
2. 设置中文、dark theme，并关闭首次 onboarding。
3. 点击顶部 `学习`，断言 `ua-cards-learn-panel` 出现，并且学习按钮 active。
4. 点击 `开始导览`，断言 `ua-cards-learn-active-step` 出现。
5. 断言导览过程中 Info + LearnPanel 同时存在，符合 UA 的“NodeInfo 优先但 LearnPanel 仍保留”行为。
6. 点击 `下一步`，断言 active step 文本变化。
7. 点击 `结束导览`，断言 active step 消失。
8. 点击顶部 `深入`，断言 `ua-cards-deep-dive-panel` 出现。
9. 点击顶部 `概览`，断言回到 ProjectOverviewPanel。
10. 截图保存到 `/tmp/ua-cards-persona-learn-mode.png`。
11. 切回 `view=map`，断言页面正常加载。

结果：

- 通过。
- Console error：0。

## 过程中发现并修正的问题

- 初次浏览器验证中，点击 `开始导览` 后没有出现 Learn active step。根因是 `goTourStep` 会选中 layer，旧 Sidebar 逻辑在有 selection 时只显示 InfoPanel，导致 LearnPanel 被完全替换。
- 修正方式：对齐 UA 侧栏优先级。有 selection 时 InfoPanel 仍优先；若当前 persona 为 Learn，则在 InfoPanel 下方继续展示 LearnPanel。
