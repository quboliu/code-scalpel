# 验证记录

## 静态验证

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts`
  - 结果：通过。
  - 覆盖：从 Cards graph model 派生领域总览节点、跨领域聚合边、领域详情里的流程节点、步骤节点、流程到步骤边。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：输出中仍有仓库既有 ESLint warning，本任务未新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：成功重建并启动 `codescalpel-frontend`。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`codescalpel-frontend` 为 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：HTTP 200。

## 症状级验证

使用 `frontend-verify` 对真实部署的 3000 前端做浏览器验证：

- 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
- 关闭 Cards onboarding 干扰。
- 点击 `领域` mode toggle。
- 验证领域总览渲染：8 个领域节点，出现 `领域总览`。
- 点击领域节点进入详情。
- 验证领域详情渲染：12 个流程节点、45 个步骤节点，出现 `领域详情` 和 `返回领域`。
- 点击 `返回领域` 回到总览。
- Console error：0。
- 截图：`/tmp/ua-cards-domain-mode-foundation.png`。

## 验证中发现并修复的问题

第一次浏览器验证时，领域总览正常渲染，但双击领域节点没有进入详情。根因是原方案把进入详情绑定在 React Flow 的 `onNodeDoubleClick` 上，真实 DOM 命中和节点点击组合不够稳定。已调整为点击领域节点即进入详情，同时保留双击入口兼容；修正后重新跑单测、类型检查、构建、部署和浏览器验证，均通过。
