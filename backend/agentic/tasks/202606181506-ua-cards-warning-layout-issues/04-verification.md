# 验证记录

## 静态与单元验证

- `npm run test -- src/__tests__/codesets/ua-cards-runtime-issues.test.ts src/__tests__/codesets/ua-cards-warning-banner.test.tsx src/__tests__/codesets/ua-cards-domain-mode.test.ts`
  - 结果：通过，3 个测试文件、7 个测试用例通过。
  - 覆盖：运行时 issue 去重合并、既有 WarningBanner 行为、领域模式模型行为。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：存在仓库既有 ESLint warning，本任务未新增处理范围。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：通过，`codescalpel-frontend` 重新构建并启动。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`codescalpel-frontend` 处于 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 在真实 3000 前端执行 Cards 页面冒烟：

- 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 关闭 onboarding 干扰后进入结构视图，确认 React Flow 节点渲染。
- 点击领域模式按钮，等待领域视图渲染。
- 采集 DOM 指标与 console error。

结果：

- 结构视图：8 个节点、6 条边、0 个 WarningBanner。
- 领域视图：8 个节点、28 条边、0 个 WarningBanner。
- console error：0。
- 截图：`/tmp/ua-cards-warning-layout-issues.png`。

结论：正常领域布局不会误触发运行时告警；如果后续 ELK 运行时失败，问题会通过同一个 WarningBanner 入口暴露，而不是只停留在 console warning。
