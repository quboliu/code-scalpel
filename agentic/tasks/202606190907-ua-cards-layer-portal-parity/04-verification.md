# 04 验证记录

## 文档信息

- Task ID: 202606190907-ua-cards-layer-portal-parity
- 需求标题: Cards 视图补齐 UA layer portal 跨层入口语义
- 日期: 2026-06-19
- 负责人: Codex

## 验证计划

- targeted unit tests: `ua-cards-model.test.ts`、`ua-cards-navigation-history.test.ts`
- 相邻 Cards 回归测试: search / knowledge / smoke
- 前端构建: `npm run build`
- 部署: 3000 frontend
- 症状级验证: 真实页面 console error 和基本渲染

## 实际验证

### 1. 单元与回归测试

- `cd web/app && npm test -- ua-cards-model.test.ts ua-cards-navigation-history.test.ts`
  - 首次失败：`onNodeClick` 对缺少 `data` 的测试节点读取 `node.data.kind` 崩溃。
  - 修复：将 portal 判断改为 `node.data?.kind` 兼容保护。
  - 复跑结果：2 files / 12 tests passed。

- `cd web/app && npm test -- ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-search-mode.test.ts ua-cards-selection-info-panel.test.tsx ua-cards-parity-smoke.test.tsx`
  - 结果：5 files / 23 tests passed。

### 2. 构建验证

- `cd web/app && npm run build`
  - 首次失败：`locale.filters.portal` 缺失导致 TypeScript 报错。
  - 修复：补齐 `filters.portal` 中英文文案。
  - 复跑结果：build passed，仅有既有 lint warning。

- 最终复核命令：
  - `cd web/app && npm test -- ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-search-mode.test.ts ua-cards-selection-info-panel.test.tsx ua-cards-parity-smoke.test.tsx && npm run build`
  - 结果：5 files / 23 tests passed，build passed。

### 3. 部署验证

- `scripts/deploy-frontend-cached.sh`
  - 结果：`code-scalpel:latest` 重建完成，`codescalpel-frontend` 容器已启动。

- `docker compose -f deployments/docker-compose.yml ps server frontend`
  - 结果：frontend Up on 3000，server Up healthy on 8080。

### 4. 症状级验证

- 页面：`http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 工具：`frontend-verify` / Puppeteer。
- 首次页面冒烟：
  - React Flow 存在。
  - nodeCount: 8。
  - edgeCount: 6。
  - console error: 0。
  - 截图：`/tmp/ua-cards-layer-portal-live.png`。
- 交互冒烟：
  - 关闭 onboarding 后点击第一个 layer。
  - nodeCount: 29。
  - edgeCount: 39。
  - portal-like nodes: 7。
  - connection-like nodes: 7。
  - console error: 0。
  - 截图：`/tmp/ua-cards-layer-portal-layer-live.png`。

## 结论

本轮 layer portal 对标已通过单测、相邻回归、生产构建、3000 部署和真实浏览器症状级验证。
