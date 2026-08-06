# 验证记录

## 静态验证

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts`
  - 结果：通过。
  - 覆盖：domain overview/detail 派生保持不回归。
- `npx tsc --noEmit`
  - 结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：仍有仓库既有 ESLint warning，本任务未新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：成功重建并启动 `codescalpel-frontend`。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`codescalpel-frontend` 为 `Up`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：HTTP 200。

## 症状级验证

最终使用 `frontend-verify` 对真实 3000 前端验证：

- 打开 Cards 路由。
- 关闭 onboarding 干扰。
- 切换到 `领域`。
- 验证领域总览渲染：8 个领域节点。
- 单击领域节点：
  - 仍停留领域总览。
  - 未出现 flow/step 详情节点。
  - 出现 1 个领域选中态。
- 双击领域节点：
  - 进入领域详情。
  - 渲染 12 个流程节点和 45 个步骤节点。
  - 出现 `领域详情` 和 `返回领域`。
- 点击 `返回领域`：
  - 返回领域总览。
- Console error：0。
- 截图：`/tmp/ua-cards-domain-interaction-parity.png`。

## 过程中发现并修复的问题

第一次实现把交互迁到节点组件后，单击已正确选中且不进入详情，但自动化双击仍未进入详情。

进一步用真实浏览器事件观测确认：

- 浏览器发出了 `dblclick`。
- 事件目标命中了内部 `cards_domainClusterCard__...`。
- 但详情状态没有变化。

判断根因：React Flow 的节点事件委托/拦截层使组件级 `onDoubleClick` 不稳定，不能把进入详情只押在 `dblclick` 上。

最终修法：

- 领域节点单击使用 180ms 延迟确认，避免第一次 click 立即刷新选中态影响双击。
- 在 `onClick` 中读取 `event.detail`，当第二击 `detail >= 2` 时直接取消单击定时器并进入详情。
- `onDoubleClick` 保留兜底。

修正后重新通过单测、类型检查、构建、部署和真实浏览器症状级验证。
