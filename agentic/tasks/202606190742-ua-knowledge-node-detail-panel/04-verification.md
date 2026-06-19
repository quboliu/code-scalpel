# 验证说明

## 自动化验证

- `cd web/app && npm test -- ua-cards-knowledge-native-adapter.test.ts ua-cards-knowledge-info-panel.test.tsx`
  - 结果：通过。
  - 覆盖范围：原生 Knowledge adapter 保留 `knowledgeMeta` 与 `tags`；`CardsKnowledgeInfoPanel` 能展示标题、路径、摘录与资产类型。

- `cd web/app && npm run build`
  - 结果：通过。
  - 说明：构建过程中仍有既有 `react-hooks/exhaustive-deps` 等 warning，本任务未新增阻断性错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --build frontend`
  - 结果：通过。
  - 说明：前端镜像重新构建，`codescalpel-frontend` 容器已重启并服务在 3000。

## 症状级验证

使用 `frontend-verify` Puppeteer harness 打真实页面：

- 入口：`http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 步骤：
  1. 设置 `ua-cards-onboarding-dismissed=1`，避免首次引导层遮挡画布。
  2. 切到 Cards 的 Knowledge 模式。
  3. 点击 `source:profile-card:*` 原生 Knowledge 节点。
  4. 断言右侧出现 `ua-cards-knowledge-info-panel`。

实际结果：

- 节点选中态：`data-selected=true`
- 详情面板：已出现
- 路径字段：包含 `artifacts/01d1c0cd-15f4-478f-bf5f-0ec38aff3abb/profile/project-profile.md`
- 摘录字段：包含 `项目画像`
- Console error：0

## 调试结论

验证过程中出现过一次点击无效。根因不是详情面板实现，而是验证脚本把 onboarding 关闭值写成 `true`，实际代码要求值为 `1`，导致引导层遮挡画布并拦截点击。修正验证脚本后，真实页面点击路径通过。

此外，本任务修复了一个真实状态问题：Knowledge 原生节点不是结构图 `visibleNodeIds` 的成员，原逻辑会在 Knowledge 模式下清理不可见结构节点选中态。现在当 `graphViewMode === 'knowledge'` 且 `knowledgeGraph.nodeById` 存在当前节点时，不再触发结构图清理。
