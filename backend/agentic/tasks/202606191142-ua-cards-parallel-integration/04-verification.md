# 验证记录

## 分支级验证

- Louvain 分支 rebase 最新 main 后，`npm run test -- src/__tests__/codesets/ua-cards-containers.test.ts src/__tests__/codesets/ua-cards-layer-containers.test.ts src/__tests__/codesets/ua-cards-container-search.test.ts src/__tests__/codesets/ua-cards-container-viewport.test.ts` 通过，4 文件 / 20 测试。
- Files 分支 rebase 最新 main 后，`npm run test -- src/__tests__/codesets/ua-cards-files-panel.test.tsx src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx` 通过，3 文件 / 10 测试。
- Knowledge 分支 rebase 最新 main 后，`npm run test -- src/__tests__/codesets/ua-cards-knowledge-info-panel.test.tsx src/__tests__/codesets/ua-cards-files-panel.test.tsx src/__tests__/codesets/ua-cards-knowledge-view.test.tsx src/__tests__/codesets/ua-cards-knowledge-graph.test.ts src/__tests__/codesets/ua-cards-knowledge-search.test.ts` 通过，实际匹配 3 文件 / 10 测试。

## 主分支集成验证

- 聚焦集成测试：8 文件 / 37 测试通过。
- 完整前端测试：73 文件 / 330 测试通过。
- `npm run build`：通过；仅有既有 lint warning。
- `scripts/deploy-frontend-cached.sh`：通过，3000 frontend 容器已重建并启动。

## Live 冒烟

页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`

- Filter：面板右边界 `1484 <= 1500`，不裁切；摘要显示 `当前范围节点 4/5`。
- Files：点击 `ua-cards-sidebar-tab-files` 后，文件面板出现；搜索框 placeholder 为 `搜索文件名或路径...`；搜索 `api` 返回 `102 个匹配文件`。
- Knowledge：切到 Knowledge 模式后，画布存在 `2148` 个知识节点；点击首个知识节点后，`ua-cards-knowledge-info-panel` 和 `ua-cards-knowledge-relations` 出现。
- Console error：0。

截图：`/tmp/ua-cards-files-knowledge-smoke.png`

